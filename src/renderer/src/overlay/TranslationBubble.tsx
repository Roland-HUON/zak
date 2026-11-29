import { useEffect, useState } from 'react'
import type { OverlayRequest } from '@shared/types'
import { getLang, t } from '@shared/i18n'
import { languageMenu, languageName } from '@shared/tools'
import { ToolIcon } from '../tools/icons'
import { PanelHead, panelClass, ToolButton } from '../tools/ui'
import { useFitHeight } from '../tools/useFitHeight'

const api = window.zak

type State = { status: 'loading' } | { status: 'done'; text: string; source: string; target: string } | { status: 'error' }

/** A selection's translation, under it (CLAUDE.md §6.8). The language can be changed here. */
export function TranslationBubble({ request }: { request: Extract<OverlayRequest, { kind: 'translation' }> }): JSX.Element {
  const lang = getLang()
  const [target, setTarget] = useState(request.target)
  /** Picked in the bubble: kept as is (and remembered); else Zak may switch to English. */
  const [chosen, setChosen] = useState(false)
  const [state, setState] = useState<State>(request.error ? { status: 'error' } : { status: 'loading' })
  const [copied, setCopied] = useState(false)
  const [attempt, setAttempt] = useState(request.error ? -1 : 0)
  // The view is exactly the bubble's size: it follows the text's height.
  const card = useFitHeight<HTMLDivElement>('translation')

  useEffect(() => {
    if (attempt < 0) return
    let live = true
    setState({ status: 'loading' })
    api
      .invoke('tools:translate', request.text, target, chosen)
      .then((result) => live && setState({ status: 'done', ...result }))
      .catch(() => live && setState({ status: 'error' }))
    return () => {
      live = false
    }
  }, [request.text, target, chosen, attempt])

  const close = (): void => void api.invoke('overlay:close')
  const copy = (): void => {
    if (state.status !== 'done') return
    void navigator.clipboard.writeText(state.text).then(() => setCopied(true))
  }
  const { recent, others } = languageMenu([], lang)
  const source = state.status === 'done' && state.source ? languageName(state.source, lang) : null

  return (
    <div
      ref={card}
      role="dialog"
      aria-label={t('Traduction')}
      data-testid="translation-bubble"
      onKeyDown={(e) => e.key === 'Escape' && close()}
      className={`${panelClass} fixed inset-x-0 top-0`}
    >
      <div className="p-5">
        <PanelHead icon="languages" title={t('Traduction')} onClose={close} className="mb-3.5" />
        <div className="flex items-center gap-2.5 border-b border-cream-edge pb-4 text-[12px]">
          <span className="truncate text-cream-sub">{source ? t('{language} détecté', { language: source }) : t('Traduire en')}</span>
          {source && <ToolIcon name="arrow-right" size={15} className="text-cream-sub" />}
          <select
            aria-label={t('Langue de la traduction')}
            value={state.status === 'done' ? state.target : target}
            onChange={(e) => {
              setCopied(false)
              setChosen(true)
              setTarget(e.target.value)
            }}
            className="min-w-0 cursor-pointer rounded-[7px] border-0 bg-raised px-[9px] py-[7px] text-[12px] text-iris-text"
          >
            {[...recent, ...others].map((code) => (
              <option key={code} value={code}>
                {languageName(code, lang)}
              </option>
            ))}
          </select>
        </div>

        {state.status === 'loading' && (
          <p className="m-0 mt-[18px] text-[15px] leading-[1.75] text-cream-sub" aria-live="polite">
            {t('Traduction…')}
          </p>
        )}
        {state.status === 'error' && (
          <div className="mt-[18px] flex items-center gap-2.5" role="alert">
            <p className="m-0 flex-1 text-[13px] text-pink-button dark:text-pink-soft">{t('La traduction n’a pas abouti. Vérifie ta connexion.')}</p>
            <ToolButton onClick={() => setAttempt((n) => Math.max(n, 0) + 1)}>{t('Réessayer')}</ToolButton>
          </div>
        )}
        {state.status === 'done' && (
          <>
            <p data-testid="translation-text" className="m-0 my-[18px] max-h-[260px] overflow-y-auto text-[15px] leading-[1.75] whitespace-pre-wrap select-text">
              {state.text}
            </p>
            <details>
              <summary className="flex items-center gap-[7px] text-[11px] text-cream-sub">
                <ToolIcon name="chevron-right" size={13} className="tool-chevron" />
                {t('Voir le texte original')}
              </summary>
              <p className="m-0 mt-2.5 max-h-[140px] overflow-y-auto text-[12px] leading-[1.6] whitespace-pre-wrap text-cream-sub select-text">{request.text}</p>
            </details>
          </>
        )}
      </div>
      {state.status === 'done' && (
        <div className="flex items-center justify-between gap-3 border-t border-cream-edge px-5 py-[13px] text-[10px] text-cream-sub">
          <span>{t('Google Traduction')}</span>
          <ToolButton kind="primary" icon={copied ? 'check' : 'copy'} autoFocus onClick={copy}>
            {copied ? t('Copié') : t('Copier')}
          </ToolButton>
        </div>
      )}
    </div>
  )
}
