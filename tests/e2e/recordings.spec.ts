import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launch } from './helpers'

const overlayOf = (app: ElectronApplication): Page | undefined => app.windows().find((p) => p.url().includes('#overlay'))
const windowAt = (app: ElectronApplication, hash: string): Page | undefined => app.windows().find((p) => p.url().includes(hash))

test('a recording goes to the library of zak://recordings, and can be taken off the list', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'zak-e2e-recordings-'))
  const downloads = mkdtempSync(join(tmpdir(), 'zak-e2e-recordings-downloads-'))
  writeFileSync(join(profile, 'config.json'), JSON.stringify({ general: { downloadDir: downloads } }))
  const { app, chrome } = await launch('recordings', profile, { ZAK_RECORD_FAKE: '1' })
  try {
    // A recording without the camera.
    await chrome.getByTestId('tool-action-record').click()
    await expect.poll(() => overlayOf(app)?.getByTestId('record-setup').isVisible() ?? false).toBe(true)
    await overlayOf(app)!.getByRole('checkbox', { name: 'Caméra' }).uncheck()
    await overlayOf(app)!.getByRole('button', { name: 'Enregistrer' }).click()
    await expect.poll(() => !!windowAt(app, '#recorder-controls')).toBe(true)
    const controls = windowAt(app, '#recorder-controls')!
    await expect(controls.getByTestId('recorder-time')).toHaveText('0:02', { timeout: 10_000 })
    await controls.getByRole('button', { name: 'Arrêter et enregistrer' }).click()

    // Its thumbnail leads to the library: « Mes vidéos » opens zak://recordings in a tab.
    await expect.poll(() => overlayOf(app)?.getByTestId('screenshot-toast').isVisible() ?? false, { timeout: 10_000 }).toBe(true)
    await overlayOf(app)!.getByRole('button', { name: 'Mes vidéos' }).click()
    await expect.poll(() => app.windows().some((p) => p.url() === 'zak://recordings/')).toBe(true)
    const library = app.windows().find((p) => p.url() === 'zak://recordings/')!

    // The library shows it, with its length; nothing offers to send it anywhere.
    const card = library.getByTestId('recording')
    await expect(card).toHaveCount(1)
    await expect(card).toContainText('0:0')
    await expect(library.getByRole('button', { name: /Partager|Drive/ })).toHaveCount(0)

    // Off the list: the file stays in the downloads folder.
    await card.getByRole('button', { name: 'Retirer la vidéo' }).click()
    await card.getByRole('button', { name: 'Retirer de la liste' }).click()
    await expect(library.getByTestId('recording')).toHaveCount(0)
    expect(readdirSync(downloads).some((f) => /\.(mp4|webm)$/.test(f))).toBe(true)
  } finally {
    await app.close()
  }
})
