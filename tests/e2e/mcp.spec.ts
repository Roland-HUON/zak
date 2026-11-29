import { expect, test } from '@playwright/test'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { activeTabTitle, launch, pageAt, serve, visit } from './helpers'

test('Claude Code or Codex can drive Zak through its MCP server, once allowed', async () => {
  const { server, origin } = await serve((req, res) => {
    res.setHeader('content-type', 'text/html')
    res.end(`<title>Page ${req.url}</title>`)
  })
  const { app, chrome, profile } = await launch('mcp')
  await visit(chrome, 'zak://settings')
  const settings = await pageAt(app, 'zak://settings')
  await settings.getByRole('switch', { name: 'Laisser Claude Code ou Codex piloter Zak' }).click()
  await expect(settings.getByTestId('mcp-setup')).toContainText('claude mcp add --transport http zak')

  const { port, token } = JSON.parse(readFileSync(join(profile, 'config.json'), 'utf8')).mcp as { port: number; token: string }
  const url = `http://127.0.0.1:${port}/mcp`

  // Without the token, or from a web page (Origin), nothing.
  expect((await fetch(url, { method: 'POST', body: '{}' })).status).toBe(401)
  expect((await fetch(url, { method: 'POST', body: '{}', headers: { authorization: `Bearer ${token}`, origin: 'https://evil.example' } })).status).toBe(403)

  // What an agent does.
  const client = new Client({ name: 'test', version: '1.0.0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }))
  const tools = (await client.listTools()).tools.map((t) => t.name)
  expect(tools).toEqual(expect.arrayContaining(['list_tabs', 'open_tab', 'group_tabs', 'add_favorite', 'update_settings', 'use_mod']))
  expect(tools.some((t) => /history|password|cookie|content/.test(t))).toBe(false)
  // Réglages → MCP lists the same tools, explained.
  const listed0 = settings.getByTestId('mcp-tools').getByRole('listitem')
  await expect(listed0).toHaveCount(tools.length)
  await expect(listed0.filter({ hasText: 'list_tabs' })).toContainText('Lister les fenêtres et leurs onglets')
  await expect(listed0.filter({ hasText: 'list_tabs' })).toContainText('Lecture seule')
  await expect(listed0.filter({ hasText: 'close_tabs' })).toContainText('Modifie Zak')

  const text = (r: unknown): string => ((r as { content: { text: string }[] }).content[0]!.text)
  const opened = JSON.parse(text(await client.callTool({ name: 'open_tab', arguments: { url: `${origin}/agent` } }))) as { tabId: number }
  await expect.poll(() => activeTabTitle(chrome)).toBe('Page /agent')
  const listed = JSON.parse(text(await client.callTool({ name: 'list_tabs', arguments: {} })))
  expect(JSON.stringify(listed)).toContain('Page /agent')

  await client.callTool({ name: 'group_tabs', arguments: { tabIds: [opened.tabId], name: 'Agent', color: 'green' } })
  await expect(chrome.getByTestId('tab-group')).toHaveText('Agent')

  await client.callTool({ name: 'add_favorite', arguments: { url: 'example.com', title: 'Exemple', emoji: '🧪', folder: 'Tests' } })
  await expect(chrome.getByText('Tests')).toBeVisible()

  await client.callTool({ name: 'update_settings', arguments: { theme: 'dark', searchEngine: 'duckduckgo' } })
  await expect.poll(() => app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)).toBe('dark')

  // The layout too: sidebar on the left, tabs in it, in every window at once.
  await client.callTool({ name: 'update_settings', arguments: { sidebarSide: 'left', tabsPosition: 'sidebar' } })
  await expect(chrome.getByTestId('sidebar-tabs')).toBeVisible()
  await expect.poll(() => chrome.getByTestId('sidebar').evaluate((el) => el.getBoundingClientRect().left)).toBe(0)
  expect(JSON.parse(text(await client.callTool({ name: 'get_settings', arguments: {} })))).toMatchObject({ sidebarSide: 'left', tabsPosition: 'sidebar' })

  // Colors and fonts: the window follows at once (Playwright keeps pages in light mode: the light colors show).
  await client.callTool({ name: 'update_appearance', arguments: { light: { frame: '#14213d' }, fonts: { ui: 'Verdana' } } })
  await expect.poll(() => chrome.getByTestId('sidebar').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(20, 33, 61)')
  await expect.poll(() => chrome.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain('Verdana')
  expect(JSON.parse(text(await client.callTool({ name: 'get_appearance', arguments: {} })))).toMatchObject({
    colors: { light: { frame: '#14213d' }, dark: {} },
    fonts: { ui: 'Verdana' },
    theme: 'dark'
  })

  await client.close()
  // Switched off: the server stops.
  await settings.getByRole('switch', { name: 'Laisser Claude Code ou Codex piloter Zak' }).click()
  await expect.poll(() => fetch(url, { method: 'POST' }).then(() => 'up', () => 'down')).toBe('down')
  await app.close()
  server.close()
})

test('an agent writes an extension through the MCP server; it only runs once allowed in Zak', async () => {
  const { server, origin } = await serve((_req, res) => {
    res.setHeader('content-type', 'text/html')
    res.end('<title>Page</title>')
  })
  const { app, chrome, profile } = await launch('mcp-extension')
  await visit(chrome, 'zak://settings')
  const settings = await pageAt(app, 'zak://settings')
  await settings.getByRole('switch', { name: 'Laisser Claude Code ou Codex piloter Zak' }).click()
  await expect(settings.getByTestId('mcp-tools').getByRole('listitem').filter({ hasText: 'load_extension' })).toContainText('tu l’autorises dans Zak')

  const { port, token } = JSON.parse(readFileSync(join(profile, 'config.json'), 'utf8')).mcp as { port: number; token: string }
  const client = new Client({ name: 'test', version: '1.0.0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }))
  const text = (r: unknown): string => ((r as { content: { text: string }[] }).content[0]!.text)
  const call = async (name: string, args: Record<string, unknown> = {}): Promise<any> => JSON.parse(text(await client.callTool({ name, arguments: args })))
  const state = async (): Promise<string> => (await call('list_extensions')).extensions[0].state

  // The guide says where the files go and what Zak can't do.
  const guide = text(await client.callTool({ name: 'get_extension_guide', arguments: {} }))
  expect(guide).toContain(join(profile, 'my-extensions'))
  expect(guide).toContain('declarativeNetRequest')

  // A folder with a working start, which asks for nothing and doesn't run yet.
  const created = await call('create_extension', { name: 'Titre vérifié', description: 'Coche le titre des pages' })
  expect(created).toMatchObject({ folder: 'titre-verifie', path: join(profile, 'my-extensions', 'titre-verifie') })
  expect(existsSync(join(created.path, 'popup.html'))).toBe(true)
  expect(await state()).toBe('new')
  expect((await client.callTool({ name: 'create_extension', arguments: { name: 'Titre vérifié' } })).isError).toBe(true)
  expect((await client.callTool({ name: 'load_extension', arguments: { folder: '../Extensions' } })).isError).toBe(true)

  // What the agent writes.
  const manifest = (extra: Record<string, unknown> = {}): string =>
    JSON.stringify({
      manifest_version: 3,
      name: 'Titre vérifié',
      version: '0.1.0',
      description: 'Coche le titre des pages',
      background: { service_worker: 'background.js' },
      content_scripts: [{ matches: ['http://127.0.0.1/*'], js: ['title.js'] }],
      ...extra
    })
  writeFileSync(join(created.path, 'title.js'), "document.title += ' ✓'\nconsole.error('boom from the page script')")
  writeFileSync(join(created.path, 'background.js'), "console.log('apis: ' + Object.keys(chrome).sort().join(','))")
  writeFileSync(join(created.path, 'manifest.json'), manifest())

  // Loading asks the user, on zak://extensions, with what the extension can reach.
  const loading = call('load_extension', { folder: 'titre-verifie' })
  await expect.poll(() => app.windows().some((p) => p.url().startsWith('zak://extensions'))).toBe(true)
  const page = await pageAt(app, 'zak://extensions')
  const request = page.getByTestId('extension-request')
  await expect(request).toContainText('Installer « Titre vérifié » ?')
  await expect(request).toContainText('Peut lire et modifier les pages de : http://127.0.0.1/*')
  expect(await state()).toBe('waiting')
  await request.getByRole('button', { name: 'Autoriser' }).click()
  expect(await loading).toMatchObject({ state: 'loaded' })
  await expect(request).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Titre vérifié' })).toBeVisible()

  // It runs, and the agent reads its console.
  await visit(chrome, `${origin}/a`)
  await expect.poll(() => activeTabTitle(chrome)).toBe('Page ✓')
  await expect.poll(async () => JSON.stringify((await call('get_extension_logs', { folder: 'titre-verifie' })).logs)).toContain('boom from the page script')
  const logs = (await call('get_extension_logs', { folder: 'titre-verifie' })).logs as { level: string; message: string; source: string }[]
  expect(logs.find((l) => l.message.includes('boom'))).toMatchObject({ level: 'error', source: expect.stringContaining('title.js') })
  await expect.poll(async () => JSON.stringify((await call('get_extension_logs', { folder: 'titre-verifie' })).logs)).toContain('apis: ')

  // A change within what was allowed reloads by itself.
  writeFileSync(join(created.path, 'title.js'), "document.title += ' ✓✓'")
  await expect
    .poll(async () => {
      await visit(chrome, `${origin}/b?${Date.now()}`)
      return activeTabTitle(chrome)
    })
    .toBe('Page ✓✓')

  // Asking for more unloads it until the user answers; refused, it stays out.
  writeFileSync(join(created.path, 'manifest.json'), manifest({ permissions: ['cookies'], host_permissions: ['<all_urls>'] }))
  await expect.poll(state).toBe('waiting')
  await visit(chrome, `${origin}/c`)
  await expect.poll(() => activeTabTitle(chrome)).toBe('Page')
  const again = call('load_extension', { folder: 'titre-verifie' })
  const page2 = await pageAt(app, 'zak://extensions')
  const request2 = page2.getByTestId('extension-request')
  await expect(request2).toContainText('« Titre vérifié » demande de nouveaux accès')
  await expect(request2).toContainText('toutes les pages que tu visites')
  await expect(request2).toContainText('cookies')
  await request2.getByRole('button', { name: 'Refuser' }).click()
  expect(await again).toMatchObject({ state: 'refused' })
  await visit(chrome, `${origin}/d`)
  await expect.poll(() => activeTabTitle(chrome)).toBe('Page')

  // A manifest that doesn't parse: the agent is told why.
  writeFileSync(join(created.path, 'manifest.json'), '{ "name": ')
  const broken = await client.callTool({ name: 'load_extension', arguments: { folder: 'titre-verifie' } })
  expect(broken.isError).toBe(true)
  expect(text(broken)).toContain('not valid JSON')

  await client.close()
  await app.close()
  server.close()
})
