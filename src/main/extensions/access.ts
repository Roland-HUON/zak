/**
 * What a home-made extension asks for (its manifest), and whether a change asks for more than the
 * user allowed: an agent writes these extensions, the user approves what they may reach.
 */

/** The bits of manifest.json that decide what an extension can reach. */
export interface AccessManifest {
  permissions?: unknown
  optional_permissions?: unknown
  host_permissions?: unknown
  optional_host_permissions?: unknown
  content_scripts?: unknown
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v.trim() !== '') : [])

/** Patterns that mean every site. */
const EVERYWHERE = new Set(['<all_urls>', '*://*/*', 'http://*/*', 'https://*/*', 'file:///*'])

/**
 * Everything the extension may use: API permissions (`api:tabs`) and site patterns (`site:…`, from
 * permissions, host permissions and content scripts; the optional ones count: nothing asks again
 * when they are requested). Sorted, without duplicates.
 */
export function extensionAccess(manifest: AccessManifest): string[] {
  const access = new Set<string>()
  const add = (entry: string): void => {
    const text = entry.trim()
    access.add(text.includes('://') || text === '<all_urls>' ? `site:${text}` : `api:${text}`)
  }
  for (const key of ['permissions', 'optional_permissions', 'host_permissions', 'optional_host_permissions'] as const) strings(manifest[key]).forEach(add)
  if (Array.isArray(manifest.content_scripts)) {
    for (const script of manifest.content_scripts as { matches?: unknown }[]) strings(script?.matches).forEach((match) => access.add(`site:${match.trim()}`))
  }
  return [...access].sort()
}

/** What `wanted` has that `approved` doesn't cover (a site pattern is covered by « every site »). */
export function newAccess(approved: string[], wanted: string[]): string[] {
  const allowed = new Set(approved)
  const everywhere = approved.some((a) => a.startsWith('site:') && EVERYWHERE.has(a.slice(5)) && a !== 'site:file:///*')
  return wanted.filter((entry) => {
    if (allowed.has(entry)) return false
    if (entry.startsWith('site:http') || entry.startsWith('site:*://')) return !everywhere
    return true
  })
}

/** The sites of an access list, for people: `null` = every site. */
export function accessSites(access: string[]): string[] | null {
  const sites = access.filter((a) => a.startsWith('site:')).map((a) => a.slice(5))
  return sites.some((s) => EVERYWHERE.has(s) && s !== 'file:///*') ? null : sites
}

/** The API permissions of an access list. */
export function accessApis(access: string[]): string[] {
  return access.filter((a) => a.startsWith('api:')).map((a) => a.slice(4))
}

/** A folder name from what the user called the extension: `Mode lecture !` → `mode-lecture`. */
export function extensionSlug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

/** A working start: a Manifest V3 extension with a toolbar button and its popup, asking for nothing. */
export function scaffold(name: string, description: string): Record<string, string> {
  const manifest = {
    manifest_version: 3,
    name,
    version: '0.1.0',
    description,
    action: { default_title: name, default_popup: 'popup.html' }
  }
  const escaped = name.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)
  return {
    'manifest.json': `${JSON.stringify(manifest, null, 2)}\n`,
    'popup.html': `<!doctype html>
<meta charset="utf-8">
<style>
  body { margin: 0; padding: 14px 16px; min-width: 220px; font: 13px/1.5 system-ui, sans-serif; color: #2a1a26; background: #f3edea; }
  h1 { margin: 0 0 6px; font-size: 14px; }
</style>
<h1>${escaped}</h1>
<p id="status">…</p>
<script src="popup.js"></script>
`,
    'popup.js': `document.getElementById('status').textContent = 'It works.'\n`
  }
}
