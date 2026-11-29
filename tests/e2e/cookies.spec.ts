import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication } from '@playwright/test'
import { launch, pageAt, serve, visit } from './helpers'

/** A banner no rule knows, found by its text: each button writes its name in the page's title. */
const BANNER = `<!doctype html><html lang="fr"><head><title>Site</title></head><body>
<h1>Le journal</h1><p>${'Un article à lire tranquillement. '.repeat(20)}</p>
<div id="banner" role="dialog" aria-label="Cookies" style="position:fixed;left:0;right:0;bottom:0;padding:24px;background:#fff;border-top:1px solid #999;z-index:9999">
  <p>Nous utilisons des cookies pour mesurer l’audience et personnaliser les publicités. Vous pouvez accepter ou refuser ces cookies.</p>
  <button id="yes">Tout accepter</button> <button id="no">Tout refuser</button>
</div>
<script>
  for (const b of document.querySelectorAll('button')) b.addEventListener('click', () => { document.title = b.id === 'no' ? 'refused' : 'accepted'; document.getElementById('banner').remove() })
</script></body></html>`

/** A banner answered through its own API in the page's world (Cookiebot's), as its rule does. */
const COOKIEBOT = `<!doctype html><html lang="en"><head><title>Shop</title></head><body>
<h1>Shop</h1>
<div id="CybotCookiebotDialog" style="position:fixed;inset:auto 0 0 0;padding:24px;background:#fff">This website uses cookies.</div>
<script>
  window.Cookiebot = {
    hasResponse: false, declined: false, dialog: { visible: true },
    withdraw() { this.declined = true; this.hasResponse = true; document.title = 'refused' },
    hide() { this.dialog.visible = false; document.getElementById('CybotCookiebotDialog').remove() }
  }
</script></body></html>`

/** A banner in a frame of another site (Sourcepoint's, the one of many newspapers). */
const FRAMED_BANNER = `<!doctype html><html lang="en"><head><title>Notice</title></head><body>
<p>We value your privacy.</p>
<button class="sp_choice_type_11" onclick="document.title = 'accepted'">Accept all</button>
<button class="sp_choice_type_13" onclick="document.title = 'refused'">Reject all</button>
</body></html>`

const answered = (app: ElectronApplication): Promise<number> =>
  app.evaluate(() => (globalThis as unknown as { zakCookiesAnswered: () => number }).zakCookiesAnswered())

test('cookie banners are refused (or accepted) before one sees them, except on the sites left alone', async () => {
  const { server, origin } = await serve((req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8')
    if (req.url?.startsWith('/cookiebot')) res.end(COOKIEBOT)
    else if (req.url?.startsWith('/index.html')) res.end(FRAMED_BANNER)
    else if (req.url?.startsWith('/framed')) res.end(`<title>Framed</title><h1>Page</h1><iframe src="${origin.replace('127.0.0.1', 'localhost')}/index.html?message_id=1" style="width:100%;height:400px"></iframe>`)
    else res.end(BANNER)
  })
  const profile = mkdtempSync(join(tmpdir(), 'zak-e2e-cookies-'))
  const settings = (): { tools: { cookies: { enabled: boolean; action: string; exclude: string[] } } } =>
    JSON.parse(readFileSync(join(profile, 'config.json'), 'utf8'))
  const { app, chrome } = await launch('cookies', profile)
  try {
    // A banner known by its text: « Tout refuser » is clicked, the banner is gone.
    await visit(chrome, `${origin}/banner`)
    const page = await pageAt(app, origin)
    await expect(page).toHaveTitle('refused', { timeout: 20_000 })
    await expect(page.locator('#banner')).toHaveCount(0)
    await expect.poll(() => answered(app)).toBeGreaterThan(0)

    // A banner answered through its own API, in the page's world.
    await page.goto(`${origin}/cookiebot`)
    await expect(page).toHaveTitle('refused', { timeout: 20_000 })
    await expect(page.locator('#CybotCookiebotDialog')).toHaveCount(0)

    // A banner in a frame of another site (another process): answered there.
    await page.goto(`${origin}/framed`)
    await expect.poll(() => page.frames()[1]?.title() ?? '', { timeout: 20_000 }).toBe('refused')

    // « Tout accepter », on zak://extensions: for the pages loaded from then on.
    await chrome.getByTestId('new-tab').click()
    await visit(chrome, 'zak://extensions')
    const extensions = await pageAt(app, 'zak://extensions')
    const tool = extensions.locator('[data-tool-id="cookies"]')
    await tool.getByRole('button', { name: 'Réglages de Cookies' }).click()
    await tool.getByRole('radio', { name: 'Tout accepter' }).click()
    await expect.poll(() => settings().tools.cookies.action).toBe('accept')
    await page.goto(`${origin}/banner?accept`)
    await expect(page).toHaveTitle('accepted', { timeout: 20_000 })

    // A site left alone keeps its banner (typed as an address: kept as a host name)…
    await tool.getByRole('radio', { name: 'Tout refuser' }).click()
    await tool.getByRole('textbox', { name: 'Sites à laisser tranquilles' }).fill('http://127.0.0.1/page')
    await tool.getByRole('textbox', { name: 'Sites à laisser tranquilles' }).press('Enter')
    await expect(tool.getByRole('textbox', { name: 'Sites à laisser tranquilles' })).toHaveValue('127.0.0.1')
    await expect.poll(() => settings().tools.cookies.exclude).toEqual(['127.0.0.1'])
    await page.goto(`${origin}/banner?excluded`)
    await page.waitForTimeout(3000)
    await expect(page).toHaveTitle('Site')
    await expect(page.locator('#banner')).toBeVisible()

    // …and so does every site once the tool is off.
    await tool.getByRole('textbox', { name: 'Sites à laisser tranquilles' }).fill('')
    await tool.getByRole('textbox', { name: 'Sites à laisser tranquilles' }).press('Enter')
    await expect.poll(() => settings().tools.cookies.exclude).toEqual([])
    await tool.getByRole('switch', { name: 'Désactiver Cookies' }).click()
    await expect.poll(() => settings().tools.cookies.enabled).toBe(false)
    await page.goto(`${origin}/banner?off`)
    await page.waitForTimeout(3000)
    await expect(page).toHaveTitle('Site')
    await expect(page.locator('#banner')).toBeVisible()

    // Back on: refused again.
    await tool.getByRole('switch', { name: 'Activer Cookies' }).click()
    await expect.poll(() => settings().tools.cookies.enabled).toBe(true)
    await page.goto(`${origin}/banner?on`)
    await expect(page).toHaveTitle('refused', { timeout: 20_000 })
  } finally {
    await app.close()
    server.close()
  }
})
