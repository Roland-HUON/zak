import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { OverlayRequest } from '@shared/types'

/**
 * A framed panel of the overlay view whose height follows its content (a text's length, a line
 * that comes or goes): the view is resized to the element. `kind` is the panel's own: a panel
 * replaced meanwhile must not resize the next one.
 */
export function useFitHeight<T extends HTMLElement>(kind: OverlayRequest['kind']): RefObject<T> {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = (): void => void window.zak.invoke('overlay:resize', el.offsetHeight, kind)
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    return () => observer.disconnect()
  }, [kind])
  return ref
}
