import '../lib/lang'
import { StrictMode, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { ColorsPageState } from '@shared/ipc'
import {
  COLOR_FORMATS,
  contrast,
  formatColor,
  kitToCss,
  type BrandColorRole,
  type BrandFolder,
  type BrandKit,
  type BrandKitSummary,
  type ColorFormat,
  type FontRole,
  type SavedColor
} from '@shared/colors'
import { callInternal } from './api'
import '../styles.css'
import { locale, plural, t } from '@shared/i18n'
import { ToolIcon, type ToolIconName } from '../tools/icons'
import { Caption, Empty, IconButton, inputClass, Note, Notice, PageHead, Pill, SectionHead, Segmented, selectClass, Tabs, ToolButton, ToolPage } from '../tools/ui'

type View = { tab: 'colors' } | { tab: 'kits'; folder: string | null } | { tab: 'kit'; id: string }

/** `#kits`, `#kits=<folder>`, `#kit=<id>`; anything else: the eyedropper's colors. */
const viewOf = (hash: string): View => {
  const kit = /^#kit=(.+)$/.exec(hash)?.[1]
  if (kit) return { tab: 'kit', id: decodeURIComponent(kit) }
  const folder = /^#kits(?:=(.*))?$/.exec(hash)
  if (folder) return { tab: 'kits', folder: folder[1] ? decodeURIComponent(folder[1]) : null }
  return { tab: 'colors' }
}

const UNFILED = '-'

const roleName = (role: BrandColorRole): string =>
  ({
    primary: t('Principale'),
    accent: t('Accent'),
    background: t('Fond'),
    surface: t('Surface'),
    text: t('Texte'),
    neutral: t('Neutre')
  })[role]

const fontRoleName = (role: FontRole): string =>
  ({ heading: t('Titres'), body: t('Texte courant'), button: t('Boutons'), link: t('Liens') })[role]

const sourceName = (source: string): string =>
  ({ google: 'Google Fonts', adobe: 'Adobe Fonts', web: t('Police du site'), system: t('Police système') })[source] ?? source

const dateOf = (time: number): string => new Date(time).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })

const isMac = navigator.platform.startsWith('Mac')

const kitsHash = (folderId: string | null): string => (folderId ? `kits=${encodeURIComponent(folderId)}` : 'kits')

/**
 * zak://colors (CLAUDE.md §6.8): the eyedropper's history and favorite colors, and the brand kits
 * read from sites (colors, fonts, text styles, buttons…), in folders, with notes.
 */
function ColorsPage(): JSX.Element {
  const [state, setState] = useState<ColorsPageState | null>(null)
  const [view, setView] = useState<View>(() => viewOf(location.hash))
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fail = (err: unknown): void => setError(String(err instanceof Error ? err.message : err))

  const refresh = useCallback(() => {
    callInternal('colors/state', null).then(setState).catch(fail)
  }, [])

  useEffect(() => {
    refresh()
    const onHash = (): void => setView(viewOf(location.hash))
    // A color picked or a kit read meanwhile (from the sidebar, the menu).
    const onShow = (): void => {
      if (document.visibilityState === 'visible') refresh()
    }
    window.addEventListener('hashchange', onHash)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onShow)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [refresh])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 2500)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    document.title = view.tab === 'colors' ? t('Mes couleurs') : t('Chartes graphiques')
  }, [view.tab])

  const go = (hash: string): void => {
    location.hash = hash
  }
  // Said only once the clipboard has it.
  const copy = (text: string): void => {
    navigator.clipboard
      .writeText(text)
      .then(() => setNotice(t('{value} copié.', { value: text.length > 60 ? `${text.slice(0, 60)}…` : text })))
      .catch(fail)
  }
  const setColors = (colors: SavedColor[]): void => setState((s) => s && { ...s, colors })
  const message = <Notice notice={notice} error={error} />

  return (
    <ToolPage>
      {state && view.tab === 'colors' && (
        <PickedColors
          state={state}
          message={message}
          copy={copy}
          setColors={setColors}
          setFormat={(format) => {
            setState((s) => s && { ...s, format })
            callInternal('colors/setFormat', { format }).catch(fail)
          }}
          go={go}
          fail={fail}
        />
      )}
      {state && view.tab === 'kits' && (
        <KitList
          state={state}
          message={message}
          folder={view.folder}
          go={go}
          setFolders={(folders) => setState((s) => s && { ...s, folders })}
          refresh={refresh}
          fail={fail}
        />
      )}
      {state && view.tab === 'kit' && (
        <KitDetail
          key={view.id}
          id={view.id}
          message={message}
          folders={state.folders}
          favorites={state.colors}
          copy={copy}
          setColors={setColors}
          go={go}
          refresh={refresh}
          fail={fail}
        />
      )}
    </ToolPage>
  )
}

// ─── Eyedropper: history and favorites ─────────────────────────────────────────────────────────

function PickedColors(props: {
  state: ColorsPageState
  message: ReactNode
  copy: (text: string) => void
  setColors: (colors: SavedColor[]) => void
  setFormat: (format: ColorFormat) => void
  go: (hash: string) => void
  fail: (err: unknown) => void
}): JSX.Element {
  const { state, copy, setColors, fail } = props
  const [tab, setTab] = useState<'history' | 'favorites'>('history')
  const favorites = state.colors.filter((c) => c.favorite)
  const history = state.colors.filter((c) => !c.favorite)
  const shown = tab === 'favorites' ? favorites : history
  const act = (promise: Promise<SavedColor[]>): void => void promise.then(setColors).catch(fail)

  return (
    <>
      <PageHead caption={t('Ta collection')} title={t('Mes couleurs')} sub={t('Repérées sur le web. Gardées pour toi.')}>
        <ToolButton kind="primary" icon="pipette" testId="colors-pick" title={isMac ? '⌘⇧K' : t('Ctrl+Maj+K')} onClick={() => callInternal('colors/pick', null).catch(fail)}>
          {t('Prélever')}
        </ToolButton>
      </PageHead>
      {props.message}

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Tabs
          label={t('Sections')}
          value={tab}
          onChange={setTab}
          className="!border-0"
          options={[
            { value: 'history', label: t('Historique'), count: history.length },
            { value: 'favorites', label: t('Favoris'), count: favorites.length }
          ]}
        />
        <Segmented label={t('Format copié')} value={state.format} onChange={props.setFormat} options={COLOR_FORMATS.map((f) => ({ value: f, label: f.toUpperCase() }))} />
      </div>

      <SectionHead title={tab === 'favorites' ? t('Tes favoris') : t('Historique')}>
        {tab === 'history' && history.length > 0 && (
          <ToolButton kind="ghost" icon="trash-2" onClick={() => act(callInternal('colors/clearHistory', null))}>
            {t('Effacer')}
          </ToolButton>
        )}
      </SectionHead>

      {shown.length === 0 ? (
        tab === 'favorites' ? (
          <Empty icon="star">
            <p className="m-0 leading-[1.6]">
              {t('Garde une couleur avec l’étoile.')}
              <br />
              {t('Elle restera ici quand tu effaceras l’historique.')}
            </p>
          </Empty>
        ) : (
          <Empty icon="pipette">
            <p className="m-0 max-w-[420px] leading-[1.6]">
              {t('Aucune couleur dans l’historique. Clique sur « Prélever » ({shortcut}), puis n’importe où sur ton écran, même hors de Zak.', { shortcut: isMac ? '⌘⇧K' : t('Ctrl+Maj+K') })}
            </p>
          </Empty>
        )
      ) : (
        <>
          <ul
            className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-3 p-0"
            aria-label={tab === 'favorites' ? t('Couleurs favorites') : t('Historique des couleurs')}
          >
            {shown.map((color) => (
              <SavedColorCard
                key={color.id}
                color={color}
                format={state.format}
                copy={copy}
                onFavorite={(favorite) => act(callInternal('colors/setFavorite', { id: color.id, favorite }))}
                onRename={color.favorite ? (name) => act(callInternal('colors/rename', { id: color.id, name })) : undefined}
                onRemove={() => act(callInternal('colors/remove', { id: color.id }))}
              />
            ))}
          </ul>
          <p className="m-0 border-b border-cream-edge py-3.5 text-[11px] text-cream-sub">
            {tab === 'favorites' ? t('Tes favoris sont conservés indépendamment de l’historique.') : t('L’étoile garde une couleur dans tes favoris.')}
          </p>
        </>
      )}

      <div className="mt-[25px] flex flex-wrap items-center justify-between gap-4">
        <Note icon="hard-drive">{t('Couleurs conservées en local')}</Note>
        <ToolButton kind="ghost" onClick={() => props.go('kits')}>
          {t('Voir les chartes')}
          <ToolIcon name="arrow-right" size={15} />
        </ToolButton>
      </div>
    </>
  )
}

/** A color: the swatch copies it, the star keeps it. */
function Swatch(props: {
  hex: string
  /** What a click copies, and the first line. */
  value: string
  detail: string
  tag: ReactNode
  tall?: boolean
  copy: (text: string) => void
  children: ReactNode
}): JSX.Element {
  return (
    <>
      <button
        type="button"
        onClick={() => props.copy(props.value)}
        title={t('Copier {value}', { value: props.value })}
        aria-label={t('Copier {value}', { value: props.value })}
        className={`block w-full cursor-copy border-0 border-b border-cream-edge ${props.tall ? 'h-[88px]' : 'h-[78px]'}`}
        style={{ background: props.hex }}
      />
      <div className="px-[11px] py-[11px]">
        <div className="font-mono text-[12px] tracking-[-0.03em] break-all">{props.value}</div>
        <small className="mt-[3px] mb-[5px] block truncate text-[10px] text-cream-sub">{props.detail}</small>
        <div className="flex items-center justify-between gap-1">
          <span className="min-w-0 flex-1 truncate text-[9px] tracking-[0.02em] text-cream-sub uppercase">{props.tag}</span>
          {props.children}
        </div>
      </div>
    </>
  )
}

const swatchCard = 'min-w-0 overflow-hidden rounded-[10px] border border-cream-edge bg-raised'

function SavedColorCard(props: {
  color: SavedColor
  format: ColorFormat
  copy: (text: string) => void
  onFavorite: (favorite: boolean) => void
  onRename?: (name: string) => void
  onRemove: () => void
}): JSX.Element {
  const { color } = props
  const [naming, setNaming] = useState(false)
  const value = formatColor(color.hex, props.format)
  const source = color.sourceTitle ?? color.sourceUrl ?? ''
  return (
    <li data-testid="saved-color" data-hex={color.hex} className={swatchCard}>
      <Swatch
        hex={color.hex}
        value={value}
        detail={formatColor(color.hex, props.format === 'hex' ? 'rgb' : 'hex')}
        tall
        copy={props.copy}
        tag={
          naming && props.onRename ? (
            <input
              autoFocus
              defaultValue={color.name}
              aria-label={t('Nom de la couleur')}
              onBlur={(e) => {
                setNaming(false)
                props.onRename!(e.target.value)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
                if (e.key === 'Escape') setNaming(false)
              }}
              className="h-6 w-full min-w-0 rounded-md border border-cream-edge bg-field px-1.5 text-[11px] text-cream-ink normal-case"
            />
          ) : (
            <span title={color.name || source}>{color.name || source}</span>
          )
        }
      >
        <span className="flex shrink-0">
          {props.onRename && <IconButton icon="pencil" label={t('Renommer')} small onClick={() => setNaming(true)} />}
          <IconButton icon="trash-2" label={t('Supprimer')} small onClick={props.onRemove} />
          <IconButton
            icon="star"
            small
            filled={color.favorite}
            pressed={color.favorite}
            label={color.favorite ? t('Retirer des favoris') : t('Ajouter aux favoris')}
            onClick={() => props.onFavorite(!color.favorite)}
          />
        </span>
      </Swatch>
    </li>
  )
}

// ─── Brand kits: folders and list ──────────────────────────────────────────────────────────────

function KitList(props: {
  state: ColorsPageState
  message: ReactNode
  folder: string | null
  go: (hash: string) => void
  setFolders: (folders: BrandFolder[]) => void
  refresh: () => void
  fail: (err: unknown) => void
}): JSX.Element {
  const { state, folder, go, fail } = props
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<BrandFolder | 'new' | null>(null)
  const q = query.trim().toLowerCase()
  const inFolder = (kit: BrandKitSummary): boolean => (folder === null ? true : folder === UNFILED ? kit.folderId === null : kit.folderId === folder)
  const matches = (kit: BrandKitSummary): boolean =>
    !q || [kit.title, kit.host, kit.comment, ...kit.fonts, ...kit.colors].some((text) => text.toLowerCase().includes(q))
  const kits = state.kits.filter((k) => inFolder(k) && matches(k))
  const count = (id: string | null): number => state.kits.filter((k) => k.folderId === id).length
  const current = state.folders.find((f) => f.id === folder)

  return (
    <>
      <PageHead caption={t('Ta collection')} title={t('Chartes graphiques')} sub={t('Les identités qui t’inspirent.')}>
        <ToolButton icon="swatch-book" onClick={() => go('')}>
          {t('Mes couleurs')}
        </ToolButton>
      </PageHead>
      {props.message}

      <div className="mt-[22px] grid gap-6 md:grid-cols-[180px_minmax(0,1fr)]">
        <nav className="flex flex-wrap content-start gap-x-1 md:flex-col md:flex-nowrap" aria-label={t('Dossiers')}>
          <FolderLink active={folder === null} onClick={() => go('kits')} icon="layers" name={t('Toutes les chartes')} count={state.kits.length} />
          <FolderLink active={folder === UNFILED} onClick={() => go(`kits=${UNFILED}`)} icon="folder" name={t('Sans dossier')} count={count(null)} />
          {state.folders.map((f) =>
            editing !== 'new' && editing?.id === f.id ? (
              <FolderForm
                key={f.id}
                initial={f}
                onCancel={() => setEditing(null)}
                onSave={(name, emoji) =>
                  callInternal('colors/updateFolder', { id: f.id, name, emoji })
                    .then((folders) => {
                      props.setFolders(folders)
                      setEditing(null)
                    })
                    .catch(fail)
                }
              />
            ) : (
              <FolderLink key={f.id} active={folder === f.id} onClick={() => go(kitsHash(f.id))} emoji={f.emoji ?? '📁'} name={f.name} count={count(f.id)} onEdit={() => setEditing(f)} />
            )
          )}
          {editing === 'new' ? (
            <FolderForm
              onCancel={() => setEditing(null)}
              onSave={(name, emoji) =>
                callInternal('colors/createFolder', { name, emoji })
                  .then((folders) => {
                    props.setFolders(folders)
                    setEditing(null)
                    const created = folders[folders.length - 1]
                    if (created) go(kitsHash(created.id))
                  })
                  .catch(fail)
              }
            />
          ) : (
            <FolderLink active={false} onClick={() => setEditing('new')} icon="plus" name={t('Nouveau dossier')} />
          )}
        </nav>

        <section className="min-w-0" aria-label={t('Chartes graphiques')}>
          <label className="block">
            <Caption>{t('Rechercher')}</Caption>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('Site, police, couleur, note…')}
              aria-label={t('Rechercher une charte')}
              className={`${inputClass} mt-1.5`}
            />
          </label>
          <SectionHead title={folder === null ? t('Toutes les chartes') : folder === UNFILED ? t('Sans dossier') : current ? `${current.emoji ?? '📁'} ${current.name}` : t('Dossier')}>
            {current && (
              <ToolButton
                kind="ghost"
                icon="trash-2"
                onClick={() =>
                  callInternal('colors/removeFolder', { id: current.id })
                    .then((folders) => {
                      props.setFolders(folders)
                      props.refresh()
                      go('kits')
                    })
                    .catch(fail)
                }
              >
                {t('Supprimer le dossier')}
              </ToolButton>
            )}
          </SectionHead>
          {kits.length === 0 ? (
            <Empty icon={q ? 'search' : 'palette'}>
              <p className="m-0 max-w-[440px] leading-[1.6]">
                {q
                  ? t('Aucune charte ne correspond.')
                  : t('Sur un site, clique sur l’icône palette de la barre latérale (ou clic droit → « Analyser la charte graphique ») : ses couleurs, ses polices et ses styles arrivent ici.')}
              </p>
            </Empty>
          ) : (
            <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4 p-0">
              {kits.map((kit) => (
                <KitCard key={kit.id} kit={kit} folder={state.folders.find((f) => f.id === kit.folderId) ?? null} onOpen={() => go(`kit=${encodeURIComponent(kit.id)}`)} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}

function FolderLink(props: { active: boolean; onClick: () => void; icon?: ToolIconName; emoji?: string; name: string; count?: number; onEdit?: () => void }): JSX.Element {
  return (
    <div className={`group flex items-center rounded-[7px] ${props.active ? 'bg-raised text-cream-ink' : 'text-cream-sub hover:text-cream-ink'}`}>
      <button
        type="button"
        aria-current={props.active ? 'page' : undefined}
        onClick={props.onClick}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-[7px] border-0 bg-transparent px-2 py-[9px] text-left text-[11px] text-inherit"
      >
        {props.icon ? (
          <ToolIcon name={props.icon} size={14} />
        ) : (
          <span aria-hidden className="emoji w-3.5 text-center text-[12px] leading-none">
            {props.emoji}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate">{props.name}</span>
        {props.count !== undefined && <span className="font-mono text-[10px] text-cream-sub">{props.count}</span>}
      </button>
      {props.onEdit && (
        <IconButton
          icon="pencil"
          small
          label={t('Modifier le dossier {name}', { name: props.name })}
          onClick={props.onEdit}
          className="mr-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
        />
      )}
    </div>
  )
}

function FolderForm(props: { initial?: BrandFolder; onSave: (name: string, emoji: string | null) => void; onCancel: () => void }): JSX.Element {
  const [name, setName] = useState(props.initial?.name ?? '')
  const [emoji, setEmoji] = useState(props.initial?.emoji ?? '')
  return (
    <form
      className="my-1 flex w-full flex-col gap-2 rounded-[10px] border border-cream-edge bg-field p-2"
      aria-label={props.initial ? t('Modifier le dossier') : t('Nouveau dossier')}
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) props.onSave(name.trim(), [...emoji.trim()].slice(0, 2).join('') || null)
      }}
      onKeyDown={(e) => e.key === 'Escape' && props.onCancel()}
    >
      <div className="flex gap-1.5">
        <input value={emoji} onChange={(e) => setEmoji(e.target.value)} placeholder="📁" aria-label={t('Emoji')} className={`${inputClass} emoji !w-9 shrink-0 !px-0 text-center`} />
        <input autoFocus required value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Nom du dossier')} aria-label={t('Nom du dossier')} className={inputClass} />
      </div>
      <div className="flex justify-end gap-1.5">
        <ToolButton kind="ghost" onClick={props.onCancel}>
          {t('Annuler')}
        </ToolButton>
        <ToolButton submit kind="primary">
          {t('Enregistrer')}
        </ToolButton>
      </div>
    </form>
  )
}

function KitCard({ kit, folder, onOpen }: { kit: BrandKitSummary; folder: BrandFolder | null; onOpen: () => void }): JSX.Element {
  return (
    <li data-testid="brand-kit-card" data-host={kit.host}>
      <button
        type="button"
        onClick={onOpen}
        className="block h-full w-full cursor-pointer overflow-hidden rounded-xl border border-cream-edge bg-raised p-0 text-left text-cream-ink hover:border-iris"
      >
        <div className="relative h-[118px] w-full bg-field">
          {kit.preview && <img src={kit.preview} alt="" className="size-full object-cover object-top" />}
          {kit.logo && <img src={kit.logo} alt="" className="absolute bottom-2 left-2 max-h-8 max-w-[110px] rounded-md bg-white/90 object-contain p-1" />}
        </div>
        <div className="flex h-2 w-full">
          {kit.colors.map((hex) => (
            <span key={hex} className="h-full flex-1" style={{ background: hex }} />
          ))}
        </div>
        <div className="flex flex-col p-4">
          <h3 className="m-0 mb-[5px] truncate text-[14px] font-medium">{kit.title}</h3>
          <p className="m-0 truncate text-[11px] text-cream-sub">
            {kit.host} · {dateOf(kit.createdAt)}
          </p>
          {kit.fonts.length > 0 && <p className="m-0 mt-2 truncate text-[11px] text-cream-sub">{kit.fonts.join(' · ')}</p>}
          {kit.comment && <p className="m-0 mt-2 line-clamp-2 text-[12px]">{kit.comment}</p>}
          {folder && (
            <span className="mt-2 w-fit rounded-[5px] bg-field px-[7px] py-[3px] text-[10px] text-cream-sub">
              {folder.emoji ?? '📁'} {folder.name}
            </span>
          )}
        </div>
      </button>
    </li>
  )
}

// ─── A brand kit ───────────────────────────────────────────────────────────────────────────────

type KitTab = 'palette' | 'type' | 'shapes' | 'notes'

function KitDetail(props: {
  id: string
  message: ReactNode
  folders: BrandFolder[]
  favorites: SavedColor[]
  copy: (text: string) => void
  setColors: (colors: SavedColor[]) => void
  go: (hash: string) => void
  refresh: () => void
  fail: (err: unknown) => void
}): JSX.Element {
  const { id, copy, fail } = props
  const [kit, setKit] = useState<BrandKit | null | undefined>(undefined)
  const [tab, setTab] = useState<KitTab>('palette')
  const [comment, setComment] = useState('')
  const [saved, setSaved] = useState(true)
  const [confirming, setConfirming] = useState(false)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const commentRef = useRef(comment)
  commentRef.current = comment

  useEffect(() => {
    callInternal('colors/kit', { id })
      .then((k) => {
        setKit(k)
        setComment(k?.comment ?? '')
      })
      .catch(fail)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const update = (patch: { title?: string; comment?: string; folderId?: string | null }): Promise<void> =>
    callInternal('colors/updateKit', { id, ...patch })
      .then((k) => {
        // The notes field keeps its own text (typing goes on while it saves).
        if (k) setKit(k)
        props.refresh()
      })
      .catch(fail)

  // The notes save themselves while typing (and when leaving the page).
  const saveComment = (text: string): void => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = null
    void update({ comment: text }).then(() => setSaved(true))
  }
  useEffect(() => {
    const flush = (): void => {
      if (saveTimer.current) {
        clearTimeout(saveTimer.current)
        void callInternal('colors/updateKit', { id, comment: commentRef.current })
      }
    }
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const back = (folderId: string | null): JSX.Element => (
    <a
      href={`#${kitsHash(folderId)}`}
      className="mb-5 inline-flex min-h-[34px] w-fit items-center gap-[7px] rounded-lg px-3 py-2 text-[12px] leading-tight font-medium text-cream-sub no-underline hover:bg-raised"
    >
      <ToolIcon name="arrow-left" size={15} />
      {t('Toutes les chartes')}
    </a>
  )

  if (kit === undefined) return <p className="m-0 text-[12px] text-cream-sub">{t('Chargement…')}</p>
  if (kit === null)
    return (
      <>
        {back(null)}
        <Empty icon="palette">{t('Cette charte n’existe plus.')}</Empty>
      </>
    )

  const { data } = kit
  const favoriteHexes = new Set(props.favorites.filter((c) => c.favorite).map((c) => c.hex))
  const addFavorite = (hex: string): void =>
    void callInternal('colors/addFavorite', { hex, sourceUrl: kit.url, sourceTitle: kit.title }).then(props.setColors).catch(fail)
  const shapes = data.buttons.length + data.radii.length + data.shadows.length

  return (
    <article className="flex flex-col" data-testid="brand-kit" data-host={kit.host}>
      {back(kit.folderId)}

      <header className="flex flex-wrap items-start justify-between gap-[18px]">
        <div className="flex min-w-[240px] flex-1 items-center gap-[13px]">
          {data.logo || data.icon ? (
            <img src={data.logo ?? data.icon!} alt={t('Logo de {host}', { host: kit.host })} className="max-h-10 max-w-[96px] shrink-0 rounded-md object-contain" />
          ) : (
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-iris-bg text-iris-text" aria-hidden>
              <ToolIcon name="palette" size={16} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <input
              defaultValue={kit.title}
              aria-label={t('Nom de la charte')}
              onBlur={(e) => e.target.value.trim() !== kit.title && void update({ title: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              className="m-0 -ml-1 w-full rounded-md border border-transparent bg-transparent px-1 font-serif text-[28px] leading-[1.2] font-medium tracking-[-0.03em] text-cream-ink hover:border-cream-edge focus:bg-field"
            />
            <p className="m-0 text-[11px] text-cream-sub">
              <a href={kit.url} target="_blank" rel="noreferrer" className="text-iris-text">
                {kit.host}
              </a>{' '}
              · {t('Analysée le {date}', { date: dateOf(kit.createdAt) })}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {confirming ? (
            <>
              <span className="text-[12px]">{t('Supprimer cette charte ?')}</span>
              <ToolButton
                kind="danger"
                onClick={() =>
                  void callInternal('colors/removeKit', { id })
                    .then(() => {
                      props.refresh()
                      props.go(kitsHash(kit.folderId))
                    })
                    .catch(fail)
                }
              >
                {t('Supprimer la charte')}
              </ToolButton>
              <ToolButton kind="ghost" onClick={() => setConfirming(false)}>
                {t('Annuler')}
              </ToolButton>
            </>
          ) : (
            <>
              <ToolButton icon="code-2" onClick={() => copy(kitToCss(kit))}>
                {t('Copier le CSS')}
              </ToolButton>
              <IconButton
                icon="braces"
                label={t('Copier en JSON')}
                onClick={() => copy(JSON.stringify({ url: kit.url, title: kit.title, ...data, logo: undefined, icon: undefined }, null, 2))}
              />
              <IconButton icon="trash-2" label={t('Supprimer cette charte')} onClick={() => setConfirming(true)} />
            </>
          )}
        </div>
      </header>

      <Tabs
        label={t('Contenu de la charte')}
        value={tab}
        onChange={setTab}
        className="my-[22px]"
        options={[
          { value: 'palette', label: t('Palette') },
          { value: 'type', label: t('Typographies') },
          ...(shapes > 0 ? [{ value: 'shapes' as const, label: t('Boutons & formes') }] : []),
          { value: 'notes', label: t('Notes & dossier') }
        ]}
      />
      {props.message}

      {tab === 'palette' && (
        <>
          <SectionHead
            title={
              <>
                {t('Couleurs')} <Pill>{data.colors.length}</Pill>
              </>
            }
          >
            <span className="text-[11px] text-cream-sub">{t('Clique pour copier')}</span>
          </SectionHead>
          {data.colors.length === 0 ? (
            <Nothing />
          ) : (
            <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-[9px] p-0" aria-label={t('Couleurs de la charte')}>
              {data.colors.map((color) => (
                <li key={color.hex} data-testid="brand-color" data-hex={color.hex} data-role={color.role} className={swatchCard}>
                  <Swatch
                    hex={color.hex}
                    value={color.hex}
                    detail={`${formatColor(color.hex, 'rgb')}${color.share >= 0.01 ? ` · ${Math.round(color.share * 100)} %` : ''}`}
                    tag={roleName(color.role)}
                    copy={copy}
                  >
                    <IconButton
                      icon="star"
                      small
                      filled={favoriteHexes.has(color.hex)}
                      pressed={favoriteHexes.has(color.hex)}
                      label={favoriteHexes.has(color.hex) ? t('Dans tes favoris') : t('Ajouter aux favoris')}
                      onClick={() => !favoriteHexes.has(color.hex) && addFavorite(color.hex)}
                    />
                  </Swatch>
                </li>
              ))}
            </ul>
          )}
          <Contrasts kit={kit} />

          {data.variables.length > 0 && (
            <>
              <SectionHead title={t('Variables CSS')}>
                <span className="text-[11px] text-cream-sub">{plural(data.variables.length, '{n} variable détectée', '{n} variables détectées')}</span>
              </SectionHead>
              <ul className="m-0 list-none rounded-lg border border-cream-edge bg-field px-[15px] py-[9px] font-mono text-[11px] leading-[1.7]">
                {data.variables.map((v) => (
                  <li key={v.name} className="flex items-center gap-2.5">
                    <span className="size-3 shrink-0 rounded-[3px] border border-cream-edge" style={{ background: v.hex }} />
                    <span className="min-w-0 flex-1 text-iris-text [overflow-wrap:anywhere]">
                      {v.name}: <span className="text-cream-ink">{v.hex};</span>
                    </span>
                    <IconButton icon="copy" small label={t('Copier {value}', { value: `var(${v.name})` })} onClick={() => copy(`var(${v.name})`)} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      {tab === 'type' && (
        <>
          <SectionHead title={t('Polices détectées')}>
            <span className="text-[11px] text-cream-sub">{plural(data.fonts.length, '{n} famille', '{n} familles')}</span>
          </SectionHead>
          {data.fonts.length === 0 ? (
            <Nothing />
          ) : (
            <ul className="m-0 grid list-none gap-2.5 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {data.fonts.map((font) => (
                <li key={font.family} data-testid="brand-font" className="min-w-0 rounded-lg bg-field p-[13px]">
                  <span className="mb-[7px] block truncate text-[28px] leading-[1.2]" style={{ fontFamily: `${font.stack}, system-ui, sans-serif` }}>
                    Aa
                  </span>
                  <button
                    type="button"
                    onClick={() => copy(font.stack)}
                    title={t('Copier {value}', { value: font.stack })}
                    className="block max-w-full cursor-copy truncate border-0 bg-transparent p-0 text-left text-[14px] text-cream-ink hover:text-iris-text"
                  >
                    {font.family}
                  </button>
                  <small className="block text-[10px] leading-[1.6] text-cream-sub">
                    {font.roles.map(fontRoleName).join(', ')} · {sourceName(font.source)}
                    {font.share >= 0.01 ? ` · ${Math.round(font.share * 100)} %` : ''}
                    <br />
                    {t('Graisses : {weights}', { weights: font.weights.join(', ') })}
                  </small>
                </li>
              ))}
            </ul>
          )}

          {data.styles.length > 0 && (
            <>
              <SectionHead title={t('Styles de texte')} />
              <ul className="m-0 flex list-none flex-col p-0">
                {data.styles.map((style) => (
                  <li key={style.tag} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-cream-edge py-2.5 first:border-t-0">
                    <span className="w-14 shrink-0 font-mono text-[10px] text-cream-sub uppercase">{style.tag === 'p' ? t('texte') : style.tag}</span>
                    <span
                      className="min-w-0 flex-1 truncate"
                      style={{
                        // Not installed here: a sans-serif rather than the browser's Times.
                        fontFamily: `"${style.family}", system-ui, sans-serif`,
                        fontSize: Math.min(style.size, 48),
                        fontWeight: style.weight,
                        letterSpacing: style.letterSpacing || undefined,
                        textTransform: (style.transform || undefined) as React.CSSProperties['textTransform']
                      }}
                    >
                      {kit.title}
                    </span>
                    <span className="shrink-0 text-right font-mono text-[10px] text-cream-sub">
                      {style.family} · {style.size}px · {style.weight}
                      {style.lineHeight ? ` / ${style.lineHeight}px` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      {tab === 'shapes' && (
        <>
          {data.buttons.length > 0 && (
            <>
              <SectionHead title={t('Boutons')}>
                <span className="text-[11px] text-cream-sub">{t('Sur le fond du site')}</span>
              </SectionHead>
              <div
                className="flex flex-wrap items-center gap-4 rounded-[10px] border border-cream-edge p-5"
                style={{ background: data.colors.find((c) => c.role === 'background')?.hex ?? '#FFFFFF' }}
              >
                {data.buttons.map((b, i) => (
                  <span
                    key={i}
                    title={`${b.background} · ${b.color} · ${b.radius}`}
                    style={{
                      background: b.background,
                      color: b.color,
                      border: b.border === 'none' ? undefined : b.border,
                      borderRadius: b.radius,
                      padding: b.padding,
                      fontFamily: b.family,
                      fontSize: b.size,
                      fontWeight: b.weight,
                      textTransform: (b.transform === 'none' ? undefined : b.transform) as React.CSSProperties['textTransform']
                    }}
                    className="inline-block max-w-[260px] truncate"
                  >
                    {b.text}
                  </span>
                ))}
              </div>
            </>
          )}

          {(data.radii.length > 0 || data.shadows.length > 0) && (
            <>
              <SectionHead title={t('Arrondis et ombres')}>
                <span className="text-[11px] text-cream-sub">{t('Clique pour copier')}</span>
              </SectionHead>
              <div className="flex flex-wrap gap-4">
                {data.radii.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => copy(r)}
                    className="flex cursor-copy flex-col items-center gap-1.5 border-0 bg-transparent text-cream-sub"
                    title={t('Copier {value}', { value: r })}
                  >
                    <span className="size-14 border border-iris bg-field" style={{ borderRadius: r }} />
                    <span className="max-w-[90px] truncate font-mono text-[10px]">{r}</span>
                  </button>
                ))}
                {data.shadows.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => copy(s)}
                    className="flex cursor-copy flex-col items-center gap-1.5 border-0 bg-transparent text-cream-sub"
                    title={t('Copier {value}', { value: s })}
                  >
                    {/* The site's own shadow, shown as it is: what the kit found. */}
                    <span className="size-14 rounded-[10px] bg-white" style={{ boxShadow: s }} />
                    <span className="max-w-[120px] truncate font-mono text-[10px]">{t('Ombre')}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {tab === 'notes' && (
        <>
          <SectionHead title={t('Tes notes')}>{!saved && <span className="text-[11px] text-cream-sub">{t('Enregistrement…')}</span>}</SectionHead>
          <textarea
            value={comment}
            data-testid="brand-kit-comment"
            aria-label={t('Notes sur la charte')}
            onChange={(e) => {
              setComment(e.target.value)
              setSaved(false)
              if (saveTimer.current) clearTimeout(saveTimer.current)
              const text = e.target.value
              saveTimer.current = setTimeout(() => saveComment(text), 600)
            }}
            onBlur={() => saveTimer.current && saveComment(comment)}
            placeholder={t('Ce que tu aimes, une idée pour un projet…')}
            rows={5}
            className={`${inputClass} resize-y font-sans leading-[1.6]`}
          />
          <div className="mt-[18px] mb-3.5 flex flex-wrap items-center justify-between gap-3 text-[12px]">
            <label htmlFor="kit-folder">{t('Ranger dans un dossier')}</label>
            <select id="kit-folder" aria-label={t('Dossier')} value={kit.folderId ?? ''} onChange={(e) => void update({ folderId: e.target.value || null })} className={selectClass}>
              <option value="">{t('Sans dossier')}</option>
              {props.folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.emoji ?? '📁'} {f.name}
                </option>
              ))}
            </select>
          </div>
          <p className="m-0 text-[11px] text-cream-sub">{t('Tes notes sont conservées avec cette charte.')}</p>

          {kit.preview && (
            <>
              <SectionHead title={t('Page analysée')} />
              <a href={kit.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-[10px] border border-cream-edge">
                <img src={kit.preview} alt={t('Aperçu de {host}', { host: kit.host })} className="block w-full" />
              </a>
            </>
          )}
        </>
      )}
    </article>
  )
}

/** Text on the site's background: whether the main pairs read well (WCAG), computed from the kit's colors. */
function Contrasts({ kit }: { kit: BrandKit }): JSX.Element | null {
  const bg = kit.data.colors.find((c) => c.role === 'background')?.hex
  if (!bg) return null
  const others = kit.data.colors.filter((c) => c.hex !== bg && (c.role === 'text' || c.role === 'primary' || c.role === 'accent')).slice(0, 4)
  if (others.length === 0) return null
  return (
    <div className="mt-[13px] flex flex-wrap items-center gap-2" role="group" aria-label={t('Contrastes sur le fond {hex}', { hex: bg })}>
      <span className="text-[10px] text-cream-sub">{t('Contrastes sur le fond {hex}', { hex: bg })}</span>
      {others.map((c) => {
        const ratio = contrast(c.hex, bg)
        const grade = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? t('AA grand texte') : t('Insuffisant')
        return (
          <span key={c.hex} className="flex items-center gap-[7px] rounded-md bg-field py-1 pr-2 pl-1 text-[10px] text-cream-sub">
            {/* The pair itself: this color on the site's background. */}
            <i className="rounded-[4px] border border-cream-edge px-1.5 text-[13px] not-italic" style={{ background: bg, color: c.hex }}>
              Aa
            </i>
            <b className="font-medium text-cream-ink">{new Intl.NumberFormat(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(ratio)}:1</b>
            {grade}
          </span>
        )
      })}
    </div>
  )
}

function Nothing(): JSX.Element {
  return <p className="m-0 text-[12px] text-cream-sub">{t('Rien trouvé sur cette page.')}</p>
}

document.title = t('Mes couleurs')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ColorsPage />
  </StrictMode>
)
