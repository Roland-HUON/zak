import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launch, pageAt, serve, visit } from './helpers'

const overlayOf = (app: ElectronApplication): Page => app.windows().find((p) => p.url().includes('#overlay'))!

test("Zak's tools have an icon in the sidebar, which can be hidden while the tool keeps working", async () => {
  const { server, origin } = await serve((_req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.end('<title>Page</title><p>Bonjour</p>')
  })
  const { app, chrome, profile } = await launch('tool-icons')
  try {
    await visit(chrome, `${origin}/page`)
    const screenshot = chrome.getByTestId('tool-action-screenshot')
    const translate = chrome.getByTestId('tool-action-translate')
    await expect(screenshot).toBeVisible()
    await expect(translate).toBeVisible()

    // The camera opens the screenshot picker over the page.
    await screenshot.click()
    await expect.poll(() => overlayOf(app)?.getByTestId('screenshot-picker').isVisible() ?? false).toBe(true)
    await overlayOf(app).keyboard.press('Escape')
    await expect(overlayOf(app).getByTestId('screenshot-picker')).toHaveCount(0)

    // The translation icon opens the page through Google Traduction, in a new tab beside it.
    await expect(chrome.getByTestId('tab')).toHaveCount(1)
    await translate.click()
    await expect(chrome.getByTestId('tab')).toHaveCount(2)

    // zak://extensions: the icon unticked, the tool still on.
    await visit(chrome, 'zak://extensions')
    const extensions = await pageAt(app, 'zak://extensions')
    const card = extensions.locator('[data-tool-id="translate"]')
    // A tool's settings are behind its gear.
    await card.getByRole('button', { name: 'Réglages de Traduction' }).click()
    await card.getByRole('checkbox', { name: 'Icône de Traduction dans la barre latérale' }).uncheck()
    await expect(translate).toHaveCount(0)
    await expect(screenshot).toBeVisible()
    await expect(card.getByRole('switch', { name: 'Désactiver Traduction' })).toBeVisible()
    const config = (): { extensionBar: { hidden: string[] }; tools: { translate: { enabled?: boolean } } } =>
      JSON.parse(readFileSync(join(profile, 'config.json'), 'utf8'))
    expect(config().extensionBar.hidden).toContain('zak:translate')
    expect(config().tools?.translate?.enabled ?? true).toBe(true)

    // The tool switched off: no icon either, whatever was chosen; switched back on, the camera returns.
    await extensions.locator('[data-tool-id="screenshot"]').getByRole('button', { name: 'Réglages de Capture d’écran' }).click()
    await expect(extensions.locator('[data-tool-id="screenshot"]').getByRole('checkbox')).toHaveCount(1)
    await extensions.locator('[data-tool-id="screenshot"]').getByRole('switch', { name: 'Désactiver Capture d’écran' }).click()
    await expect(screenshot).toHaveCount(0)
    await expect(extensions.locator('[data-tool-id="screenshot"]').getByRole('checkbox')).toHaveCount(0)
    await extensions.locator('[data-tool-id="screenshot"]').getByRole('switch', { name: 'Activer Capture d’écran' }).click()
    await expect(screenshot).toBeVisible()

    // zak://settings lists the tools among the extensions, in the bar's order.
    await visit(chrome, 'zak://settings')
    const settings = await pageAt(app, 'zak://settings')
    const items = settings.getByTestId('extension-bar-item')
    await expect(items).toHaveCount(5)
    await expect(items.nth(0)).toHaveAttribute('data-extension-id', 'zak:screenshot')
    await expect(items.nth(1)).toHaveAttribute('data-extension-id', 'zak:record')
    await expect(items.nth(2)).toHaveAttribute('data-extension-id', 'zak:translate')
    await expect(items.nth(3)).toHaveAttribute('data-extension-id', 'zak:colors')
    await expect(items.nth(4)).toHaveAttribute('data-extension-id', 'zak:brand')
    await settings.getByRole('button', { name: 'Descendre Capture d’écran' }).click()
    await settings.getByRole('switch', { name: 'Afficher Traduction dans la barre latérale' }).click()
    await expect(chrome.getByTestId('extension-actions').locator('button')).toHaveCount(5)
    const order = await chrome.getByTestId('extension-actions').locator('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('data-testid')))
    expect(order).toEqual(['tool-action-record', 'tool-action-screenshot', 'tool-action-translate', 'tool-action-colors', 'tool-action-brand'])
  } finally {
    await app.close()
    server.close()
  }
})

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

test('an extension icon can be an emoji or an image of one’s own, as for favorites', async () => {
  const { app, chrome, profile } = await launch('tool-icons-custom')
  try {
    const record = chrome.getByTestId('tool-action-record')
    const screenshot = chrome.getByTestId('tool-action-screenshot')
    // By default, the same emojis as in the settings.
    await expect(record.locator('.emoji')).toHaveText('🎥')
    await expect(screenshot.locator('.emoji')).toHaveText('📸')

    await visit(chrome, 'zak://extensions')
    const extensions = await pageAt(app, 'zak://extensions')
    const card = extensions.locator('[data-tool-id="screenshot"]')
    const picker = card.getByTestId('extension-icon-picker')
    await card.getByRole('button', { name: 'Réglages de Capture d’écran' }).click()
    await extensions.locator('[data-tool-id="record"]').getByRole('button', { name: 'Réglages de Enregistrement de l’écran' }).click()

    // An emoji in place of the camera.
    await picker.getByRole('button', { name: 'Emoji', exact: true }).click()
    await card.locator('.epr-emoji-category-content button').first().click()
    const config = (): { extensionBar: { icons: Record<string, string> } } => JSON.parse(readFileSync(join(profile, 'config.json'), 'utf8'))
    const emoji = config().extensionBar.icons['zak:screenshot']
    expect(emoji).toBeTruthy()
    expect(emoji).not.toBe('📸')
    await expect(screenshot.locator('.emoji')).toHaveText(emoji!)

    // An image of one's own for the recorder.
    const file = join(profile, 'mine.png')
    writeFileSync(file, PNG)
    await extensions.locator('[data-tool-id="record"]').getByTestId('extension-icon-image-input').setInputFiles(file)
    await expect(record.locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/)
    await expect(extensions.locator('[data-tool-id="record"]').getByTestId('extension-icon-preview').locator('img')).toHaveCount(1)

    // Not an image: refused, with a word why.
    const text = join(profile, 'notes.txt')
    writeFileSync(text, 'hello')
    await card.getByTestId('extension-icon-image-input').setInputFiles(text)
    await expect(card.getByRole('status')).toHaveText('Ce fichier n’est pas une image.')

    // Back to its own icon.
    await picker.getByRole('button', { name: 'Icône d’origine' }).click()
    await expect(screenshot.locator('.emoji')).toHaveText('📸')
    expect(config().extensionBar.icons['zak:screenshot']).toBeUndefined()
    expect(config().extensionBar.icons['zak:record']).toMatch(/^data:image\/png;base64,/)

    // Also from zak://settings: a click on a row's icon opens the same choice.
    await visit(chrome, 'zak://settings')
    const settings = await pageAt(app, 'zak://settings')
    const row = settings.locator('[data-testid="extension-bar-item"][data-extension-id="zak:translate"]')
    await row.getByRole('button', { name: 'Changer l’icône de Traduction' }).click()
    await row.getByRole('button', { name: 'Emoji', exact: true }).click()
    await row.locator('.epr-emoji-category-content button').first().click()
    const translate = chrome.getByTestId('tool-action-translate')
    await expect.poll(() => config().extensionBar.icons['zak:translate']).toBeTruthy()
    const chosen = config().extensionBar.icons['zak:translate']!
    await expect(translate.locator('.emoji')).toHaveText(chosen)
    await expect(row.getByTestId('extension-bar-icon').locator('.emoji')).toHaveText(chosen)
    // Showing or hiding an icon keeps the chosen ones.
    await settings.getByRole('switch', { name: 'Afficher Enregistrement de l’écran dans la barre latérale' }).click()
    await expect(record).toHaveCount(0)
    expect(config().extensionBar.icons['zak:translate']).toBeTruthy()
  } finally {
    await app.close()
  }
})
