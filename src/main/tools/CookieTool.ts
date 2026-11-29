import { randomBytes } from 'node:crypto'
import type { WebContents, WebFrameMain } from 'electron'
import compactRules from '@duckduckgo/autoconsent/rules/compact-rules.json'
import content from 'virtual:cookies-content'
import type { CookiesSettings } from '@shared/tools'
import { trackIdentitySetup } from '../userAgent'

/**
 * « Cookies » (CLAUDE.md §6.8): Zak answers the cookie banners itself, so they are never seen.
 *
 * The work is done in the pages by DuckDuckGo's autoconsent (cookies/content.ts), installed through
 * the DevTools protocol in an isolated world of every frame, before the page's own scripts: a
 * banner often lives in a frame of its own, which `executeJavaScriptInIsolatedWorld` doesn't reach.
 *
 * Some banners are answered through their own API, in the page's world. The script asks for it
 * with a console message signed by a nonce (same scheme as the passwords script; the message
 * comes with its frame), the code runs in that frame, and the answer goes back as an event on the
 * document. No CDP binding: one for a named world needs `Runtime.enable`, which sites can detect.
 *
 * A frame of another site lives in another process, a CDP target of its own: they are attached as
 * they come (`Target.setAutoAttach`, without pausing them) and get the same script.
 */
const WORLD = 'zak-cookies'
const CONSOLE_PREFIX = 'zakcookies:'

type Told = { type: 'done' } | { type: 'eval'; id: string; code: string }

/** The tab's own CDP target; the others are its frames of other sites, by session id. */
const ROOT = ''

interface Installed {
  /** What the installed script was built from; '' when none is installed. */
  from: string
  scriptId: string | null
  /** A frame's id (its target's): its document has already started when Zak hears of it. */
  frameId: string | null
  /** Its own frames of other sites are attached as they come. */
  watching: boolean
}

interface TabState {
  nonce: string
  /** The page, and each of its frames that lives in another process (a frame of another site). */
  targets: Map<string, Installed>
  /** Serializes installs: a setting changed twice in a row. */
  queue: Promise<void>
}

/** The rules as text, once: each page parses them only where they are used. */
let rulesText: string | null = null
const rules = (): string => (rulesText ??= JSON.stringify(JSON.stringify(compactRules)))

/** The script installed in the pages: nothing outside http(s), the settings, then autoconsent. */
export function cookiesScript(settings: Pick<CookiesSettings, 'action' | 'exclude'>, nonce: string): string {
  const config = `{ action: ${JSON.stringify(settings.action === 'accept' ? 'optIn' : 'optOut')}, exclude: ${JSON.stringify(settings.exclude)}, nonce: ${JSON.stringify(nonce)}, rules: () => JSON.parse(${rules()}) }`
  return `(() => {
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return
  const __zakCookies = ${config};
  ${content}
})()`
}

export class CookieTool {
  private readonly tabs = new Map<WebContents, TabState>()
  /** Banners answered since Zak started (shown nowhere yet; read by the e2e tests). */
  answered = 0

  constructor(private readonly settings: () => CookiesSettings) {}

  /** A tab whose debugger is attached (TabManager, once its identity is set). */
  attach(wc: WebContents): Promise<void> {
    if (wc.isDestroyed() || this.tabs.has(wc)) return Promise.resolve()
    const state: TabState = { nonce: randomBytes(12).toString('hex'), targets: new Map([[ROOT, { from: '', scriptId: null, frameId: null, watching: false }]]), queue: Promise.resolve() }
    this.tabs.set(wc, state)
    wc.on('console-message', (event) => {
      const prefix = `${CONSOLE_PREFIX}${state.nonce}:`
      if (!event.message.startsWith(prefix) || !event.frame) return
      try {
        this.onTold(event.frame, JSON.parse(event.message.slice(prefix.length)) as Told)
      } catch {
        /* malformed */
      }
    })
    // A frame of another site is a target of its own, which the page's script doesn't reach.
    wc.debugger.on('message', (_e, method, params: { sessionId?: string; targetInfo?: { type?: string; targetId?: string } }) => {
      if (method === 'Target.attachedToTarget' && params.sessionId && params.targetInfo?.type === 'iframe') {
        state.targets.set(params.sessionId, { from: '', scriptId: null, frameId: params.targetInfo.targetId ?? null, watching: false })
        void this.sync(wc, state, params.sessionId)
      } else if (method === 'Target.detachedFromTarget' && params.sessionId) {
        state.targets.delete(params.sessionId)
      }
    })
    wc.once('destroyed', () => this.tabs.delete(wc))
    return this.sync(wc, state, ROOT)
  }

  /**
   * The settings changed: every tab gets the new script, for the pages it loads from now on.
   * Frames already there keep theirs: they go with their page.
   */
  refresh(): void {
    for (const [wc, state] of this.tabs) void this.sync(wc, state, ROOT)
  }

  private sync(wc: WebContents, state: TabState, session: string): Promise<void> {
    state.queue = trackIdentitySetup(state.queue.then(() => this.install(wc, state, session)))
    return state.queue
  }

  private async install(wc: WebContents, state: TabState, session: string): Promise<void> {
    const target = state.targets.get(session)
    const settings = this.settings()
    const wanted = settings.enabled ? `${settings.action}/${settings.exclude.join(',')}` : ''
    if (!target || wanted === target.from || wc.isDestroyed() || !wc.debugger.isAttached()) return
    const send = (method: string, params: object): Promise<unknown> => wc.debugger.sendCommand(method, params, session || undefined)
    try {
      if (target.scriptId) {
        await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: target.scriptId })
        target.scriptId = null
        target.from = ''
      }
      if (wanted === '') return
      const source = cookiesScript(settings, state.nonce)
      const { identifier } = (await send('Page.addScriptToEvaluateOnNewDocument', { source, worldName: WORLD })) as { identifier: string }
      target.scriptId = identifier
      target.from = wanted
      if (target.frameId) {
        // The frame's document is already there: the script, now, in the same world (it runs once).
        const frameId = target.frameId
        target.frameId = null
        const { executionContextId } = (await send('Page.createIsolatedWorld', { frameId, worldName: WORLD })) as { executionContextId: number }
        await send('Runtime.evaluate', { contextId: executionContextId, expression: source })
      }
      // Frames of other sites, as they come (never paused: a page must not wait for Zak), and theirs.
      if (!target.watching) {
        target.watching = true
        await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true })
      }
    } catch (err) {
      // A frame gone meanwhile is nothing to report.
      if (session === ROOT && !wc.isDestroyed()) console.warn('[cookies] could not install', err)
    }
  }

  private onTold(frame: WebFrameMain, told: Told): void {
    if (told?.type === 'done') {
      this.answered++
      return
    }
    if (told?.type !== 'eval' || typeof told.code !== 'string' || !/^[\w-]{1,64}$/.test(told.id)) return
    // What the banner's rule asks, in the page's own world of that frame; yes or no goes back.
    const answer = (result: unknown): void => {
      if (frame.isDestroyed()) return
      frame.executeJavaScript(`document.dispatchEvent(new CustomEvent('zak-cookies-${told.id}', { detail: ${result === true} }))`).catch(() => {})
    }
    if (frame.isDestroyed()) return
    frame.executeJavaScript(told.code).then(answer, () => answer(false))
  }
}
