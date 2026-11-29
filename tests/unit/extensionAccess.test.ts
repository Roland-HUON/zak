import { describe, expect, it } from 'vitest'
import { accessApis, accessSites, extensionAccess, extensionSlug, newAccess, scaffold } from '../../src/main/extensions/access'

describe('what a home-made extension asks for', () => {
  it('reads permissions, hosts and content scripts, optional ones included', () => {
    const access = extensionAccess({
      permissions: ['storage', 'tabs', 'https://old.example/*'],
      optional_permissions: ['cookies'],
      host_permissions: ['https://a.example/*'],
      optional_host_permissions: ['https://b.example/*'],
      content_scripts: [{ matches: ['https://c.example/*', 'https://a.example/*'] }, { matches: 'nope' }, null]
    })
    expect(accessApis(access)).toEqual(['cookies', 'storage', 'tabs'])
    expect(accessSites(access)).toEqual(['https://a.example/*', 'https://b.example/*', 'https://c.example/*', 'https://old.example/*'])
  })

  it('asks for nothing with a bare manifest, or one that is not what it should be', () => {
    expect(extensionAccess({})).toEqual([])
    expect(extensionAccess({ permissions: 'tabs', content_scripts: 'x', host_permissions: [3, '', ' '] })).toEqual([])
  })

  it('says « every site » as such', () => {
    expect(accessSites(extensionAccess({ host_permissions: ['<all_urls>'] }))).toBeNull()
    expect(accessSites(extensionAccess({ content_scripts: [{ matches: ['*://*/*'] }] }))).toBeNull()
    expect(accessSites(extensionAccess({ host_permissions: ['https://a.example/*'] }))).toEqual(['https://a.example/*'])
  })

  it('finds what a change adds to what was allowed', () => {
    const allowed = extensionAccess({ permissions: ['storage'], host_permissions: ['https://a.example/*'] })
    expect(newAccess(allowed, allowed)).toEqual([])
    // Less is fine.
    expect(newAccess(allowed, extensionAccess({ permissions: ['storage'] }))).toEqual([])
    expect(newAccess(allowed, extensionAccess({ permissions: ['storage', 'cookies'], host_permissions: ['https://a.example/*'] }))).toEqual(['api:cookies'])
    expect(newAccess(allowed, extensionAccess({ content_scripts: [{ matches: ['https://bank.example/*'] }] }))).toEqual(['site:https://bank.example/*'])
    expect(newAccess(allowed, extensionAccess({ host_permissions: ['<all_urls>'] }))).toEqual(['site:<all_urls>'])
    // Nothing allowed yet: everything is new.
    expect(newAccess([], allowed)).toEqual(allowed)
  })

  it('covers a site with « every site », but not a new permission or local files', () => {
    const everywhere = extensionAccess({ host_permissions: ['<all_urls>'] })
    expect(newAccess(everywhere, extensionAccess({ host_permissions: ['https://a.example/*'], content_scripts: [{ matches: ['*://b.example/*'] }] }))).toEqual([])
    expect(newAccess(everywhere, extensionAccess({ permissions: ['cookies'] }))).toEqual(['api:cookies'])
    expect(newAccess(everywhere, extensionAccess({ host_permissions: ['file:///*'] }))).toEqual(['site:file:///*'])
    expect(newAccess(extensionAccess({ host_permissions: ['file:///*'] }), extensionAccess({ host_permissions: ['https://a.example/*'] }))).toEqual(['site:https://a.example/*'])
  })

  it('names the folder after the extension', () => {
    expect(extensionSlug('Mode lecture !')).toBe('mode-lecture')
    expect(extensionSlug('  Été à Zürich  ')).toBe('ete-a-zurich')
    expect(extensionSlug('../../etc')).toBe('etc')
    expect(extensionSlug('🙂')).toBe('')
    expect(extensionSlug('x'.repeat(80))).toHaveLength(48)
  })

  it('starts from a manifest that asks for nothing', () => {
    const files = scaffold('Résumé <b>', 'Résume la page')
    const manifest = JSON.parse(files['manifest.json']!)
    expect(manifest).toMatchObject({ manifest_version: 3, name: 'Résumé <b>', description: 'Résume la page', action: { default_popup: 'popup.html' } })
    expect(extensionAccess(manifest)).toEqual([])
    expect(files['popup.html']).toContain('Résumé &lt;b&gt;')
    expect(Object.keys(files).sort()).toEqual(['manifest.json', 'popup.html', 'popup.js'])
  })
})
