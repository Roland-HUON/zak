/// <reference lib="dom" />
/**
 * The page side of the « Cookies » tool (CLAUDE.md §6.8): DuckDuckGo's autoconsent, which knows the
 * cookie banners of the web and answers them (refuse or accept).
 *
 * Not a part of the main process: bundled on its own into one script (`cookiesContent` in
 * electron.vite.config.ts) that CookieTool installs in an isolated world of every frame, before
 * the page's scripts. Around it, CookieTool defines `__zakCookies` (the answer to give, the rules).
 */
import AutoConsent, { filterCompactRules } from '@duckduckgo/autoconsent'
import { isCookieHostExcluded } from '../../../shared/tools'

type IndexedRules = Parameters<typeof filterCompactRules>[0]
type Received = Parameters<AutoConsent['receiveMessageCallback']>[0]

declare const __zakCookies: {
  /** What to answer. */
  action: 'optOut' | 'optIn'
  /** Sites left alone: host names, subdomains included. */
  exclude: string[]
  /** Signs the messages to the main process: the page can't forge them. */
  nonce: string
  /** The rules, parsed only where they are used. */
  rules: () => IndexedRules
}

/** autoconsent's banner found by its text (its `AutoConsentHeuristicCMP`), as far as accepting needs it. */
interface FoundByText {
  popups: { buttons: { regexClassification?: string; element: HTMLElement }[] }[]
  optIn: () => Promise<boolean>
  clickElement(element: HTMLElement): Promise<boolean>
}

const scope = globalThis as unknown as { zakCookiesReceive?: (message: Received) => void }

function start(): void {
  if (scope.zakCookiesReceive) return
  const isTop = window.top === window
  // The site is the top page's, also from inside a banner's own frame.
  const origins = location.ancestorOrigins
  let site = location.hostname
  if (!isTop && origins && origins.length > 0) {
    try {
      site = new URL(origins[origins.length - 1]!).hostname
    } catch {
      /* an opaque origin: the frame's own host */
    }
  }
  if (isCookieHostExcluded(site, __zakCookies.exclude)) return

  // To the main process: a console message (it comes with its frame), signed by the nonce.
  const tell = (message: object): void => console.debug(`zakcookies:${__zakCookies.nonce}:${JSON.stringify(message)}`)
  // Created, then started (as autoconsent's own standalone script does): given its settings at once,
  // it would hide the banner before being able to, in a document that is already there.
  const consent = new AutoConsent(async (message) => {
    if (message.type === 'autoconsentDone') tell({ type: 'done' })
    if (message.type !== 'eval') return
    // A banner's own API lives in the page's world: the main process runs the code there, and
    // the answer (yes or no) comes back as an event on the document, named after the request.
    const { id } = message
    document.addEventListener(`zak-cookies-${id}`, (event) => scope.zakCookiesReceive?.({ type: 'evalResp', id, result: (event as CustomEvent).detail === true }), {
      once: true
    })
    tell({ type: 'eval', id, code: message.code })
  })
  scope.zakCookiesReceive = (message) => void consent.receiveMessageCallback(message)
  if (__zakCookies.action === 'optIn') {
    // A banner no rule knows, found by its text: autoconsent only knows how to refuse those.
    // Accepting is clicking the button it has classified as « accept ».
    const optIn = consent.doOptIn.bind(consent)
    consent.doOptIn = () => {
      const found = consent.foundCmp as unknown as FoundByText | undefined
      if (found && Array.isArray(found.popups)) {
        found.optIn = async () => {
          const button = found.popups[0]?.buttons.find((b) => b.regexClassification === 'accept')
          return button ? found.clickElement(button.element) : false
        }
      }
      return optIn()
    }
  }
  consent.initialize(
    {
      enabled: true,
      autoAction: __zakCookies.action,
      disabledCmps: [],
      enablePrehide: true,
      enableCosmeticRules: true,
      enableGeneratedRules: true,
      detectRetries: 20,
      isMainWorld: false,
      prehideTimeout: 2000,
      // Banners no rule knows: found by their text. Refusing never falls back on « accept ».
      enableHeuristicDetection: true,
      heuristicMode: __zakCookies.action === 'optOut' ? 'tier1' : 'tier2',
      logs: { lifecycle: false, rulesteps: false, detectionsteps: false, evals: false, errors: false, messages: false, waits: false }
    },
    { autoconsent: [], compact: filterCompactRules(__zakCookies.rules(), { url: location.href, mainFrame: isTop }) }
  )
}

start()
