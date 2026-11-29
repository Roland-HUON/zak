/** Vite `?raw` imports: the file's text. */
declare module '*?raw' {
  const content: string
  export default content
}

/** autoconsent's rules: handed to the pages as they are, never read here. */
declare module '@duckduckgo/autoconsent/rules/compact-rules.json' {
  const rules: unknown
  export default rules
}

/** The page side of the « Cookies » tool, bundled into one script (electron.vite.config.ts). */
declare module 'virtual:cookies-content' {
  const content: string
  export default content
}
