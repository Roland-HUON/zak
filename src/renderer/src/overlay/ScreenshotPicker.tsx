import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { Rect } from '@shared/types'
import type { ScreenshotMode } from '@shared/tools'
import { t } from '@shared/i18n'
import { ToolIcon, type ToolIconName } from '../tools/icons'
import { Kbd, Note, PanelHead, panelClass, ToolButton } from '../tools/ui'

const api = window.zak

type Point = { x: number; y: number }

const rectOf = (a: Point, b: Point): Rect => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y)
})

/** How close to a corner of the region the pointer takes it (to resize). */
const GRIP = 10

const isMac = navigator.platform.startsWith('Mac')

/**
 * The capture mode (CLAUDE.md §6.8): the view covers the page exactly, which dims. A panel gives
 * the three ways (a region, the visible part, the whole page); a region is drawn with the mouse,
 * resized by its corners, then taken with « Capturer » (or Enter). Esc goes back, then cancels.
 */
export function ScreenshotPicker(): JSX.Element {
  const [start, setStart] = useState<Point | null>(null)
  const [end, setEnd] = useState<Point | null>(null)
  const [dragging, setDragging] = useState(false)
  /** « Zone libre » was picked: the panel leaves the page to draw on. */
  const [drawing, setDrawing] = useState(false)
  const taking = useRef(false)

  const region = start && end ? rectOf(start, end) : null
  const drawn = region !== null && region.width >= 4 && region.height >= 4

  const take = (mode: ScreenshotMode, rect?: Rect): void => {
    if (taking.current) return
    taking.current = true
    void api.invoke('tools:screenshot', mode, rect)
  }
  const cancel = (): void => void api.invoke('overlay:close')
  const reset = (): void => {
    setStart(null)
    setEnd(null)
    setDrawing(false)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        // A region drawn (or about to be): back to the choice first.
        if (drawn || drawing) reset()
        else cancel()
      } else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        if (drawn && !dragging) take('region', region)
        else if (!drawn) take('visible')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const point = (e: ReactPointerEvent): Point => ({ x: e.clientX, y: e.clientY })

  /** The corner opposite to the one under the pointer, when it is on one of the region's corners. */
  const anchorAt = (p: Point): Point | null => {
    if (!drawn) return null
    const xs = [region.x, region.x + region.width]
    const ys = [region.y, region.y + region.height]
    for (const [i, x] of xs.entries()) {
      for (const [j, y] of ys.entries()) {
        if (Math.abs(p.x - x) <= GRIP && Math.abs(p.y - y) <= GRIP) return { x: xs[1 - i]!, y: ys[1 - j]! }
      }
    }
    return null
  }

  const idle = !start && !drawing
  const actionsBelow = drawn && region.y + region.height + 64 <= window.innerHeight
  const labelAbove = drawn && region.y >= 34

  return (
    <div
      data-testid="screenshot-picker"
      className="tool-surface fixed inset-0 cursor-crosshair touch-none select-none"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        const p = point(e)
        // A corner taken: the opposite one stays where it is.
        setStart(anchorAt(p) ?? p)
        setEnd(p)
        setDragging(true)
      }}
      onPointerMove={(e) => dragging && setEnd(point(e))}
      onPointerUp={() => {
        setDragging(false)
        if (!drawn) {
          setStart(null)
          setEnd(null)
        }
      }}
    >
      {drawn ? (
        // The region stays clear; the rest of the page dims around it (a mask, not a relief).
        <div
          className="pointer-events-none absolute border border-iris bg-iris/5 shadow-[0_0_0_100vmax_rgb(25_15_27/0.55)]"
          style={{ left: region.x, top: region.y, width: region.width, height: region.height }}
        >
          {(['-top-1 -left-1', '-top-1 -right-1', '-bottom-1 -left-1', '-right-1 -bottom-1'] as const).map((corner) => (
            <span key={corner} className={`absolute size-[7px] bg-iris ${corner}`} />
          ))}
          <span
            data-testid="screenshot-size"
            className={`absolute left-0 flex items-center gap-2 rounded-md border border-cream-edge bg-cream px-[9px] py-[5px] font-mono text-[10px] whitespace-nowrap text-cream-ink ${
              labelAbove ? '-top-8' : 'top-2 left-2'
            }`}
          >
            <ToolIcon name="scan" size={13} />
            {Math.round(region.width)} × {Math.round(region.height)} px
          </span>
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-[rgb(25_15_27/0.55)]" />
      )}

      {drawn && !dragging && (
        <div
          role="toolbar"
          aria-label={t('Capture d’écran')}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute flex w-max max-w-[calc(100%-32px)] -translate-x-1/2 cursor-default flex-wrap items-center justify-center gap-2 rounded-xl border border-cream-edge bg-cream p-[7px]"
          style={{
            left: Math.min(Math.max(region.x + region.width / 2, 150), window.innerWidth - 150),
            top: actionsBelow ? region.y + region.height + 12 : Math.max(8, region.y + region.height - 60)
          }}
        >
          <Kbd>{t('Échap')}</Kbd>
          <ToolButton kind="ghost" onClick={reset}>
            {t('Annuler')}
          </ToolButton>
          <ToolButton kind="primary" icon="scan-line" autoFocus onClick={() => take('region', region)}>
            {t('Capturer')}
          </ToolButton>
        </div>
      )}

      {drawing && !start && (
        <div className="pointer-events-none absolute top-[22px] left-1/2 flex w-max max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-3 rounded-[10px] border border-cream-edge bg-cream px-[13px] py-[9px] text-[11px]">
          <ToolIcon name="scan" size={15} />
          {t('Trace la zone à capturer')}
          <Kbd>{t('Échap')}</Kbd>
        </div>
      )}

      {idle && (
        <section
          role="dialog"
          aria-label={t('Capture d’écran')}
          onPointerDown={(e) => e.stopPropagation()}
          className={`${panelClass} absolute top-[22px] right-5 w-[344px] max-w-[calc(100%-32px)] cursor-default`}
        >
          <div className="p-5">
            <PanelHead icon="scan-line" title={t('Capturer la page')} onClose={cancel} />
            <p className="m-0 text-[12px] leading-[1.6] text-cream-sub">{t('Garde juste ce qui t’intéresse.')}</p>
            <div className="mt-3.5">
              <Choice icon="scan" title={t('Zone libre')} sub={t('Sélectionne une partie de la page')} onClick={() => setDrawing(true)} />
              <Choice icon="panel-top" title={t('Page visible')} sub={t('Tout ce qui est à l’écran')} onClick={() => take('visible')} />
              <Choice icon="scroll" title={t('Page entière')} sub={t('Même ce qui est plus bas')} onClick={() => take('full')} />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-cream-edge px-5 py-[13px]">
            <Note icon="hard-drive" className="text-[10px]">
              {t('Copiée et enregistrée en local')}
            </Note>
            <Kbd>{isMac ? '⌘ ⇧ 2' : t('Ctrl+Maj+2')}</Kbd>
          </div>
        </section>
      )}
    </div>
  )
}

function Choice(props: { icon: ToolIconName; title: string; sub: string; onClick: () => void }): JSX.Element {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className="my-1 flex w-full cursor-pointer items-center gap-3 rounded-[10px] border border-transparent bg-transparent px-[11px] py-[13px] text-left text-cream-ink hover:border-cream-edge hover:bg-raised"
    >
      <span className="grid size-[30px] shrink-0 place-items-center text-iris-text">
        <ToolIcon name={props.icon} />
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block text-[13px] font-medium">{props.title}</strong>
        <small className="mt-0.5 block text-[11px] text-cream-sub">{props.sub}</small>
      </span>
      <ToolIcon name="chevron-right" size={15} className="text-cream-sub" />
    </button>
  )
}
