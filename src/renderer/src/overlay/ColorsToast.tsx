import { useEffect, useRef, useState } from 'react'
import type { OverlayRequest } from '@shared/types'
import { formatColor, inkOn, type ColorFormat } from '@shared/colors'
import { t } from '@shared/i18n'
import { IconButton, PanelHead, panelClass, Segmented, Success, ToolButton } from '../tools/ui'
import { useFitHeight } from '../tools/useFitHeight'

const api = window.zak

/** How long the thumbnail stays (the pointer over it holds it). */
const SHOWN_MS = 7000

/** The format of a value as it was copied (« #1F3A8A », « rgb(…) », « hsl(…) »). */
const formatOf = (value: string): ColorFormat => (value.startsWith('rgb') ? 'rgb' : value.startsWith('hsl') ? 'hsl' : 'hex')

/**
 * « Couleurs » (CLAUDE.md §6.8), in the page's bottom corner without taking the focus: the color
 * just picked (copied; its other formats, ★, the site's brand kit, every color), a brand kit being
 * read, or why it can't be done.
 */
export function ColorsToast({ request }: { request: Extract<OverlayRequest, { kind: 'colors-toast' }> }): JSX.Element {
  const { toast } = request
  const [hovered, setHovered] = useState(false)
  const [favorite, setFavorite] = useState(toast.mode === 'picked' && toast.color.favorite)
  const [copied, setCopied] = useState(toast.mode === 'picked' ? toast.copied : '')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hide = (): void => void api.invoke('overlay:hide', 'colors-toast')

  useEffect(() => {
    if (hovered || toast.mode === 'scanning') return
    timer.current = setTimeout(hide, SHOWN_MS)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [hovered, toast.mode])

  const card = useFitHeight<HTMLDivElement>('colors-toast')
  const [format, setFormat] = useState<ColorFormat>(toast.mode === 'picked' ? formatOf(toast.copied) : 'hex')
  const frame = `${panelClass} fixed inset-x-0 top-0`

  if (toast.mode === 'scanning') {
    return (
      <div ref={card} role="status" data-testid="colors-toast" data-mode="scanning" className={`${frame} flex-row items-center gap-2.5 p-4`}>
        <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-cream-edge border-t-iris motion-reduce:animate-none" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[12px] font-medium">{t('Analyse de la charte de {host}…', { host: toast.host })}</span>
      </div>
    )
  }

  if (toast.mode === 'error') {
    return (
      <div
        ref={card}
        role="alert"
        data-testid="colors-toast"
        data-mode="error"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={`${frame} gap-3.5 p-4`}
      >
        <div className="flex items-start gap-2.5">
          <p className="m-0 min-w-0 flex-1 text-[12px] leading-[1.6]">{toast.message}</p>
          <IconButton icon="x" label={t('Fermer')} onClick={hide} small />
        </div>
        {toast.privacy && (
          <ToolButton className="self-start" onClick={() => void api.invoke('colors:privacy').then(hide)}>
            {t('Ouvrir les Réglages')}
          </ToolButton>
        )}
      </div>
    )
  }

  const { color } = toast
  const value = formatColor(color.hex, format)
  const copy = (): void => {
    void api.invoke('colors:copy', color.hex, format).then(() => setCopied(value))
  }
  return (
    <div
      ref={card}
      role="status"
      data-testid="colors-toast"
      data-mode="picked"
      data-hex={color.hex}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`${frame} p-5`}
    >
      <PanelHead icon="pipette" title={t('Couleur prélevée')} onClose={hide} className="mb-3.5" />
      <div className="flex items-center justify-between gap-2.5">
        {/* Said for the value in the clipboard only: another format shown is not copied yet. */}
        {copied === value ? <Success>{t('Copiée dans le presse-papiers')}</Success> : <span className="text-[12px] text-cream-sub">{t('Pas encore copiée dans ce format')}</span>}
        <IconButton
          icon="star"
          filled={favorite}
          pressed={favorite}
          label={favorite ? t('Retirer des favoris') : t('Ajouter aux favoris')}
          onClick={() => {
            void api.invoke('colors:setFavorite', color.id, !favorite)
            setFavorite(!favorite)
          }}
        />
      </div>
      <div className="mt-[13px] mb-[15px] flex h-[84px] items-end rounded-[9px] border border-cream-edge p-[13px] text-[10px]" style={{ background: color.hex, color: inkOn(color.hex) }}>
        <span className="truncate">{color.sourceTitle ?? ''}</span>
      </div>
      <Segmented
        label={t('Format de couleur')}
        value={format}
        onChange={setFormat}
        options={(['hex', 'rgb', 'hsl'] as const).map((f) => ({ value: f, label: f.toUpperCase() }))}
      />
      <div className="flex items-center justify-between gap-2.5 py-2.5 font-mono text-[14px]">
        <span className="min-w-0 break-all select-text" data-testid="colors-toast-hex">
          {value}
        </span>
        <IconButton icon="copy" label={t('Copier la valeur')} onClick={copy} />
      </div>
      <ToolButton
        kind="primary"
        icon="pipette"
        full
        onClick={() => {
          hide()
          void api.invoke('tools:run', 'colors')
        }}
      >
        {t('Prélever une autre couleur')}
      </ToolButton>
      <div className="mt-2.5 flex flex-wrap gap-[5px]">
        <ToolButton icon="swatch-book" className="flex-1 !px-2 !text-[11px]" onClick={() => void api.invoke('colors:open').then(hide)}>
          {t('Mes couleurs')}
        </ToolButton>
        {toast.canScan && (
          <ToolButton
            icon="palette"
            className="flex-1 !px-2 !text-[11px]"
            onClick={() => {
              hide()
              void api.invoke('tools:run', 'brand')
            }}
          >
            {t('Charte du site')}
          </ToolButton>
        )}
      </div>
    </div>
  )
}
