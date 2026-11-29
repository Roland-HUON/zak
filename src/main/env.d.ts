/** Build-time values (electron-vite reads MAIN_VITE_* from the environment or a .env file). */
interface ImportMetaEnv {
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
