/**
 * What an agent reads before writing an extension for Zak (MCP tool `get_extension_guide`): the
 * steps, and what Zak's extension support does and doesn't cover (docs/EXTENSIONS.md).
 */
export function extensionGuide(dir: string): string {
  return `# Writing an extension for Zak

Zak is a desktop browser built on Electron. It runs Chrome extensions (Manifest V3) through
electron-chrome-extensions, which covers part of Chrome's extension APIs. Write a small, plain
extension: no build step, no framework, no remote code.

## Steps

1. \`create_extension\` with a name: Zak creates a folder in ${dir} with a working start
   (manifest.json, a toolbar button and its popup) and returns its path.
2. Edit the files of that folder directly.
3. \`load_extension\` with the folder name. The first time, the user sees in Zak what the extension
   asks for (permissions, sites) and clicks Allow or Refuse. The call waits for them for a while; if it
   returns "waiting", tell the user to answer in Zak (the Extensions page is open), then call again.
4. From then on Zak reloads the extension each time a file of its folder changes. Pages already
   open keep the old content scripts: open or reload a tab (\`open_tab\`) to see a change.
5. \`get_extension_logs\` after each change: load errors (manifest), and the console of the service
   worker, popup, options page and content scripts. Fix what it shows before telling the user it works.

Ask for as little as the job needs. If you later add a permission or a site to manifest.json, Zak
unloads the extension and the user must allow it again (\`load_extension\`): say so before doing it.
Prefer the sites the user named over \`<all_urls>\`.

## What works

- Content scripts (\`content_scripts\` in the manifest: js and css on matching sites). The most
  reliable way to change how a site looks or behaves.
- A toolbar button: \`action\` with \`default_popup\`, or \`chrome.action.onClicked\`; title, icon,
  badge. Its icon appears in Zak's sidebar. Not \`chrome.action.enable\` / \`disable\`.
- A service worker (\`background.service_worker\`), \`chrome.runtime\` messaging (sendMessage,
  onMessage, connect), \`chrome.storage.local\` (\`sync\` and \`managed\` are stored locally too).
- \`chrome.tabs\`: get, query, create, update, remove, reload, goBack, goForward, sendMessage,
  connect, zoom, onCreated, onUpdated, onActivated, onRemoved. Not: move, duplicate, highlight,
  discard, captureVisibleTab, detectLanguage, onMoved.
- \`chrome.windows\` (get, getAll, create, update, remove and their events), \`chrome.contextMenus\`
  (create, remove, removeAll, onClicked; not update), \`chrome.cookies\`, \`chrome.notifications\`
  (not onButtonClicked), \`chrome.webNavigation\` (top frame for onDOMContentLoaded), \`chrome.i18n\`,
  an options page.
- Present but not verified in Zak, so test them and read the logs: \`chrome.scripting\`
  (executeScript, insertCSS, with host permissions), \`chrome.alarms\`, \`chrome.offscreen\`,
  \`chrome.downloads\`. When one fails, fall back: a content script declared in the manifest instead
  of scripting, a timer in a page instead of alarms.

## What does not work

- \`chrome.declarativeNetRequest\`: the API is there and rules load, but they are never applied.
  Don't build a blocker on it.
- \`chrome.webRequest\`: Zak's own ad blocker listens first, so onBeforeRequest and
  onHeadersReceived listeners of extensions are not called. Don't depend on it.
- \`chrome.commands\`: the API is there but keyboard shortcuts never fire. Listen for keys in a
  content script instead.
- Absent: \`chrome.sidePanel\`, \`chrome.tabGroups\`, \`chrome.history\`, \`chrome.bookmarks\`,
  \`chrome.identity\`, \`chrome.desktopCapture\`, \`chrome.tabCapture\`, \`chrome.debugger\`, native
  messaging.
- Manifest V2 background pages. Use Manifest V3.
- \`chrome_url_overrides\` (new tab page): Zak has mods for that (\`list_mods\`, \`use_mod\`).
- Private windows: extensions don't run there.

If the job needs one of these, tell the user it can't be done as an extension rather than shipping
something that silently does nothing. Zak's own tools already do: screenshots, screen recording,
translation, a color picker, cookie banners, an ad blocker, a password manager.

## Good habits

- Check an API exists before using it (\`if (chrome.alarms) …\`), and log failures with
  \`console.error\`: they come back in \`get_extension_logs\`.
- Sites change their markup: select by stable attributes, and use a MutationObserver for pages that
  load content as you scroll.
- Icons are optional. Without one, Zak shows the first letter of the name; the user can pick an
  emoji or an image for it in Zak.
- Interface text in the user's language.
`
}
