import type { ReactNode } from 'react'
import { t } from '@shared/i18n'
import { ToolIcon, type ToolIconName } from './icons'

/**
 * What the panels and pages of Zak's tools are made of (CLAUDE.md §6.8, §7): flat surfaces on the
 * cream (no shadow: a border, another background or space tells things apart), violet for the main
 * action and what is selected, DM Sans for controls and JetBrains Mono for technical values. Their
 * root has the class `tool-surface` (focus ring; over the page, the theme's colors).
 */

/** A floating panel: over the page (overlay view), it fills its frame. */
export const panelClass = 'tool-surface flex flex-col overflow-hidden rounded-2xl border border-cream-edge bg-cream'

/** The square with a tool's icon, in a panel's head or a row. */
export function ToolMark(props: { icon?: ToolIconName; size?: number; quiet?: boolean; children?: ReactNode }): JSX.Element {
  const size = props.size ?? 34
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className={`grid shrink-0 place-items-center rounded-[10px] ${props.quiet ? 'bg-raised text-cream-sub' : 'bg-iris-bg text-iris-text'}`}
    >
      {props.icon ? <ToolIcon name={props.icon} /> : props.children}
    </span>
  )
}

/** A panel's head: its icon, its title, and the button that closes it. */
export function PanelHead(props: { icon: ToolIconName; title: string; onClose?: () => void; className?: string }): JSX.Element {
  return (
    <div className={`flex items-center gap-2.5 ${props.className ?? 'mb-[19px]'}`}>
      <ToolMark icon={props.icon} />
      <h2 className="m-0 min-w-0 flex-1 truncate text-[16px] leading-[1.3] font-medium tracking-[-0.02em]">{props.title}</h2>
      {props.onClose && <IconButton icon="x" label={t('Fermer')} onClick={props.onClose} small />}
    </div>
  )
}

export function ToolButton(props: {
  onClick?: () => void
  kind?: 'primary' | 'ghost' | 'danger'
  icon?: ToolIconName
  submit?: boolean
  disabled?: boolean
  full?: boolean
  autoFocus?: boolean
  title?: string
  className?: string
  testId?: string
  children: ReactNode
}): JSX.Element {
  const look =
    props.kind === 'primary'
      ? 'border-iris bg-iris text-iris-ink hover:brightness-[1.06]'
      : props.kind === 'ghost'
        ? 'border-transparent bg-transparent text-cream-sub hover:bg-raised'
        : props.kind === 'danger'
          ? 'border-cream-edge bg-transparent text-pink-button hover:bg-raised dark:text-pink-soft'
          : 'border-cream-edge bg-transparent text-cream-ink hover:bg-raised'
  return (
    <button
      type={props.submit ? 'submit' : 'button'}
      onClick={props.onClick}
      disabled={props.disabled}
      autoFocus={props.autoFocus}
      title={props.title}
      data-testid={props.testId}
      className={`inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-[7px] rounded-lg border px-3 py-2 text-[12px] leading-tight font-medium whitespace-nowrap disabled:cursor-default disabled:opacity-40 ${look} ${
        props.full ? 'w-full' : ''
      } ${props.className ?? ''}`}
    >
      {props.icon && <ToolIcon name={props.icon} size={15} />}
      {props.children}
    </button>
  )
}

export function IconButton(props: {
  icon: ToolIconName
  label: string
  onClick?: () => void
  /** A toggle (a favorite's star…): pressed or not. */
  pressed?: boolean
  disabled?: boolean
  small?: boolean
  filled?: boolean
  className?: string
  testId?: string
}): JSX.Element {
  return (
    <button
      type="button"
      title={props.label}
      aria-label={props.label}
      aria-pressed={props.pressed}
      disabled={props.disabled}
      onClick={props.onClick}
      data-testid={props.testId}
      className={`no-drag inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border-0 disabled:cursor-default disabled:opacity-40 ${
        props.small ? 'size-[26px]' : 'size-8'
      } ${props.pressed ? 'bg-iris-bg text-iris-text' : 'bg-transparent text-cream-sub hover:bg-raised hover:text-cream-ink'} ${props.className ?? ''}`}
    >
      <ToolIcon name={props.icon} size={props.small ? 15 : 18} filled={props.filled} />
    </button>
  )
}

/** One choice among a few, side by side (a source, a color format). */
export function Segmented<T extends string>(props: {
  label: string
  value: T
  options: { value: T; label: string; icon?: ToolIconName }[]
  onChange: (value: T) => void
  className?: string
}): JSX.Element {
  return (
    <div role="radiogroup" aria-label={props.label} className={`flex gap-[3px] rounded-lg bg-field p-[3px] ${props.className ?? ''}`}>
      {props.options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === props.value}
          onClick={() => props.onChange(option.value)}
          className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border-0 px-2.5 py-1.5 text-[11px] whitespace-nowrap ${
            option.value === props.value ? 'bg-raised text-cream-ink' : 'bg-transparent text-cream-sub hover:text-cream-ink'
          }`}
        >
          {option.icon && <ToolIcon name={option.icon} size={15} />}
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** On or off. A checkbox for a form's option, a switch (`role`) for something that takes effect at once. */
export function Switch(props: { on: boolean; label: string; onChange: (on: boolean) => void; role?: 'switch'; disabled?: boolean; testId?: string }): JSX.Element {
  return (
    <input
      type="checkbox"
      role={props.role}
      aria-checked={props.role ? props.on : undefined}
      aria-label={props.label}
      title={props.label}
      checked={props.on}
      disabled={props.disabled}
      data-testid={props.testId}
      onChange={(e) => props.onChange(e.target.checked)}
      className="tool-switch"
    />
  )
}

export function Kbd({ children }: { children: ReactNode }): JSX.Element {
  return <kbd className="rounded border border-cream-edge bg-field px-[5px] py-0.5 font-mono text-[10px] leading-normal text-cream-sub">{children}</kbd>
}

/** Something that went well (copied, saved), said in one line. */
export function Success({ children, className }: { children: ReactNode; className?: string }): JSX.Element {
  return (
    <span className={`flex items-center gap-[5px] text-[12px] font-medium text-iris-text ${className ?? ''}`}>
      <ToolIcon name="check" size={14} />
      {children}
    </span>
  )
}

/** A quiet line with an icon (« Enregistré en local »). */
export function Note(props: { icon: ToolIconName; children: ReactNode; className?: string }): JSX.Element {
  return (
    <span className={`flex items-center gap-1.5 text-[11px] text-cream-sub ${props.className ?? ''}`}>
      <ToolIcon name={props.icon} size={13} />
      {props.children}
    </span>
  )
}

/** A count next to a title. */
export function Pill({ children }: { children: ReactNode }): JSX.Element {
  return <span className="ml-1.5 rounded-[5px] bg-raised px-[7px] py-[3px] text-[10px] font-normal text-cream-sub">{children}</span>
}

/** A small uppercase line above a page's title, or a field's label. */
export function Caption({ children }: { children: ReactNode }): JSX.Element {
  return <span className="text-[10px] tracking-[0.07em] text-cream-sub uppercase">{children}</span>
}

export const selectClass = 'min-w-0 max-w-full cursor-pointer rounded-[7px] border border-cream-edge bg-field px-[9px] py-[7px] text-[12px] text-cream-ink'
export const inputClass = 'w-full min-w-0 rounded-lg border border-cream-edge bg-field px-[11px] py-[9px] text-[12px] text-cream-ink placeholder:text-cream-dim'

/** A page of a tool (zak://recordings, zak://colors, zak://extensions). */
export function ToolPage(props: { children: ReactNode; className?: string }): JSX.Element {
  return <main className={`tool-surface mx-auto flex max-w-[980px] flex-col px-[30px] pt-[30px] pb-[34px] ${props.className ?? ''}`}>{props.children}</main>
}

/** A page's head: a caption, the title in Fraunces, a line under it, and its main action. */
export function PageHead(props: { caption: string; title: string; sub: string; children?: ReactNode }): JSX.Element {
  return (
    <header className="mb-[25px] flex flex-wrap items-start justify-between gap-[18px]">
      <div className="min-w-0">
        <Caption>{props.caption}</Caption>
        <h1 className="m-0 mt-1.5 mb-2 font-serif text-[30px] leading-[1.1] font-medium tracking-[-0.035em]">{props.title}</h1>
        <p className="m-0 text-[12px] leading-[1.6] text-cream-sub">{props.sub}</p>
      </div>
      {props.children && <div className="mt-[5px] flex flex-wrap items-center gap-2.5">{props.children}</div>}
    </header>
  )
}

/** A section's title on a page, with something at the other end. */
export function SectionHead(props: { title: ReactNode; id?: string; children?: ReactNode }): JSX.Element {
  return (
    <div className="mt-[23px] mb-[13px] flex items-center justify-between gap-3">
      <h2 id={props.id} className="m-0 text-[13px] font-medium">
        {props.title}
      </h2>
      {props.children}
    </div>
  )
}

/** Tabs under a page's title (the sections of a kit, history and favorites). */
export function Tabs<T extends string>(props: {
  label: string
  value: T
  options: { value: T; label: string; count?: number }[]
  onChange: (value: T) => void
  className?: string
}): JSX.Element {
  return (
    <nav aria-label={props.label} className={`flex gap-5 border-b border-cream-edge ${props.className ?? ''}`}>
      {props.options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-current={option.value === props.value ? 'page' : undefined}
          onClick={() => props.onChange(option.value)}
          className={`-mb-px cursor-pointer border-0 border-b-2 bg-transparent px-0 pt-0 pb-2.5 text-[12px] ${
            option.value === props.value ? 'border-iris text-cream-ink' : 'border-transparent text-cream-sub hover:text-cream-ink'
          }`}
        >
          {option.label}
          {option.count !== undefined && option.count > 0 && <Pill>{option.count}</Pill>}
        </button>
      ))}
    </nav>
  )
}

/** What happened (or went wrong), in a line that goes away. */
export function Notice({ notice, error }: { notice: string | null; error: string | null }): JSX.Element | null {
  if (!notice && !error) return null
  return (
    <p
      role={error ? 'alert' : 'status'}
      className={`m-0 mb-4 rounded-[9px] border border-cream-edge bg-raised px-3.5 py-[9px] text-[12px] break-words ${error ? 'text-pink-button dark:text-pink-soft' : 'text-cream-ink'}`}
    >
      {error ?? notice}
    </p>
  )
}

export function Empty({ icon, children }: { icon?: ToolIconName; children: ReactNode }): JSX.Element {
  return (
    <div className="flex flex-col items-center gap-2.5 px-[18px] py-[35px] text-center text-[12px] text-cream-sub">
      {icon && <ToolIcon name={icon} />}
      {children}
    </div>
  )
}
