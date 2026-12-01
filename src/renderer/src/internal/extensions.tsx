import '../lib/lang'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles.css'
import { t } from '@shared/i18n'
import { ExtensionsPanel } from './ExtensionsPanel'

/**
 * zak://extensions: the extensions panel alone. Zak's own links lead to Réglages → Extensions,
 * which shows the same panel; this address stays for whoever typed or kept it.
 */
document.title = t('Extensions')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ExtensionsPanel />
  </StrictMode>
)
