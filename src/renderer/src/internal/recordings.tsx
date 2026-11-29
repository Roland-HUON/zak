import '../lib/lang'
import { StrictMode, useCallback, useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { formatDuration, type RecordingInfo, type RecordingsPageState } from '@shared/recordings'
import { callInternal } from './api'
import '../styles.css'
import { locale, t } from '@shared/i18n'
import { ToolIcon } from '../tools/icons'
import { Empty, IconButton, inputClass, Note, Notice, PageHead, Pill, SectionHead, Success, Switch, ToolButton, ToolMark, ToolPage } from '../tools/ui'

const isMac = navigator.platform.startsWith('Mac')

const sizeOf = (bytes: number): string => {
  const [value, unit] = bytes >= 1e9 ? [bytes / 1e9, 'gigabyte'] : bytes >= 1e6 ? [bytes / 1e6, 'megabyte'] : [Math.max(1, bytes / 1e3), 'kilobyte']
  return new Intl.NumberFormat(locale(), { style: 'unit', unit, maximumFractionDigits: 1 }).format(value)
}

const timeOf = (time: number): string => new Date(time).toLocaleString(locale(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

const startOfDay = (time: number): number => new Date(time).setHours(0, 0, 0, 0)

/** « Aujourd’hui », « Hier », or the date. */
function dayName(day: number): string {
  const today = startOfDay(Date.now())
  if (day === today) return t('Aujourd’hui')
  if (day === startOfDay(today - 1)) return t('Hier')
  return new Date(day).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

/** The recordings by day, the latest first (as they come). */
function byDay(recordings: RecordingInfo[]): { day: number; items: RecordingInfo[] }[] {
  const days: { day: number; items: RecordingInfo[] }[] = []
  for (const rec of recordings) {
    const day = startOfDay(rec.createdAt)
    const last = days.at(-1)
    if (last?.day === day) last.items.push(rec)
    else days.push({ day, items: [rec] })
  }
  return days
}

type Run = (promise: Promise<unknown>, done?: string) => void

/**
 * zak://recordings (CLAUDE.md §6.8): the screen recordings made with Zak, à la Loom: watch one,
 * share it by a link (the user's own Google Drive), copy the link again, stop sharing. The videos
 * come first; Google Drive is connected (and the sharing set up) in a block under them.
 */
function RecordingsPage(): JSX.Element {
  const [state, setState] = useState<RecordingsPageState | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)
  const fail = (err: unknown): void => setError(String(err instanceof Error ? err.message : err).replace(/^Error: /, ''))

  const refresh = useCallback(() => {
    callInternal('recordings/state', null).then(setState).catch(fail)
  }, [])

  useEffect(() => {
    refresh()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])

  // Uploads under way: follow them.
  const uploading = state?.recordings.some((r) => r.share.state === 'uploading') ?? false
  useEffect(() => {
    if (!uploading) return
    const timer = setInterval(refresh, 700)
    return () => clearInterval(timer)
  }, [uploading, refresh])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 3000)
    return () => clearTimeout(timer)
  }, [notice])

  const run: Run = (promise, done) => {
    setError(null)
    promise
      .then(() => {
        if (done) setNotice(done)
        refresh()
      })
      .catch(fail)
  }
  const setOptions = (patch: Parameters<typeof callInternal<'recordings/setOptions'>>[1]): void =>
    void callInternal('recordings/setOptions', patch).then(setState).catch(fail)

  const connect = (): void => {
    setConnecting(true)
    setError(null)
    callInternal('recordings/connect', null)
      .then(() => {
        setNotice(t('Google Drive est connecté.'))
        refresh()
      })
      .catch(fail)
      .finally(() => setConnecting(false))
  }

  return (
    <ToolPage>
      <PageHead caption={t('Ta bibliothèque')} title={t('Enregistrements')} sub={t('Tes vidéos, au même endroit.')}>
        <ToolButton kind="primary" icon="plus" title={isMac ? '⌘⇧E' : t('Ctrl+Maj+E')} onClick={() => run(callInternal('recordings/record', null))}>
          {t('Nouvelle vidéo')}
        </ToolButton>
      </PageHead>

      <Notice notice={notice} error={error} />

      {state && state.recordings.length === 0 && (
        <Empty icon="clapperboard">
          <p className="m-0 max-w-[420px] leading-[1.6]">{t('Aucune vidéo pour l’instant. Enregistre ton écran, avec ta caméra et ta voix, puis partage la vidéo par un simple lien.')}</p>
        </Empty>
      )}

      {state &&
        byDay(state.recordings).map(({ day, items }, index) => (
          <section key={day} aria-labelledby={`day-${day}`}>
            <SectionHead
              id={`day-${day}`}
              title={
                <>
                  {dayName(day)} <Pill>{items.length}</Pill>
                </>
              }
            >
              {index === 0 && <Note icon="hard-drive">{t('Sur ton ordinateur')}</Note>}
            </SectionHead>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {items.map((rec) => (
                <RecordingRow key={rec.id} rec={rec} driveReady={state.drive.configured} run={run} />
              ))}
            </ul>
          </section>
        ))}

      {state && <DriveBlock state={state} connecting={connecting} onConnect={connect} setOptions={setOptions} run={run} />}

      <Note icon="lock-keyhole" className="mt-4">
        {t('Tes vidéos restent locales tant que tu ne les partages pas.')}
      </Note>
    </ToolPage>
  )
}

function RecordingRow({ rec, driveReady, run }: { rec: RecordingInfo; driveReady: boolean; run: Run }): JSX.Element {
  const [confirming, setConfirming] = useState(false)
  const { share } = rec
  const title = rec.name.replace(/\.[a-z0-9]+$/i, '')
  const format = rec.name.split('.').pop()?.toUpperCase() ?? ''
  const reveal = isMac ? t('Afficher dans le Finder') : t('Afficher dans le dossier')
  return (
    <li data-testid="recording" data-share={share.state} className="grid overflow-hidden rounded-2xl border border-cream-edge bg-raised sm:grid-cols-[43%_1fr]">
      <div className="relative grid min-h-[160px] place-items-center overflow-hidden bg-frame sm:min-h-[195px]">
        {rec.thumbnail && <img src={rec.thumbnail} alt="" className={`absolute inset-0 size-full object-cover ${rec.exists ? '' : 'opacity-40'}`} />}
        {rec.exists && (
          <button
            type="button"
            onClick={() => run(callInternal('recordings/play', { id: rec.id }))}
            aria-label={t('Regarder {name}', { name: title })}
            title={t('Regarder')}
            className="absolute bottom-3 left-3 grid size-8 cursor-pointer place-items-center rounded-full border border-[#F3EDEA]/50 bg-[#1C131C]/50 text-[#F3EDEA] hover:bg-[#1C131C]/75"
          >
            <ToolIcon name="play" size={15} />
          </button>
        )}
        <small className="absolute right-3 bottom-3 rounded-[5px] bg-[#1C131C]/70 px-[7px] py-1 font-mono text-[10px] text-[#F3EDEA]">{formatDuration(rec.duration)}</small>
      </div>

      <div className="flex min-w-0 flex-col items-start gap-2.5 p-[22px]">
        <h3 className="m-0 max-w-full truncate text-[16px] font-medium" title={rec.name}>
          {title}
        </h3>
        <p className="m-0 text-[11px] text-cream-sub">
          {timeOf(rec.createdAt)}
          <br />
          {rec.exists ? `${format} · ${sizeOf(rec.size)}` : t('Fichier supprimé')}
        </p>

        {share.state === 'uploading' && (
          <div className="flex w-full items-center gap-2" role="status">
            <span className="text-[11px] text-cream-sub">{t('Envoi sur Google Drive…')}</span>
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-field">
              <span className="block h-full rounded-full bg-iris" style={{ width: `${Math.round(share.progress * 100)}%` }} />
            </span>
            <span className="w-9 text-right font-mono text-[10px] text-cream-sub">{Math.round(share.progress * 100)} %</span>
          </div>
        )}
        {share.state === 'done' && share.link && <Success>{t('Partagée par un lien')}</Success>}
        {share.state === 'error' && (
          <p className="m-0 text-[11px] text-pink-button dark:text-pink-soft" role="alert">
            {share.error}
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-1">
          {confirming ? (
            <>
              <span className="w-full text-[12px]">{t('Retirer cette vidéo de la liste ? Le fichier reste sur ton ordinateur.')}</span>
              <ToolButton onClick={() => run(callInternal('recordings/remove', { id: rec.id, fromDrive: false }))}>{t('Retirer de la liste')}</ToolButton>
              {share.link && (
                <ToolButton kind="danger" onClick={() => run(callInternal('recordings/remove', { id: rec.id, fromDrive: true }))}>
                  {t('Retirer, et de Drive')}
                </ToolButton>
              )}
              <ToolButton kind="ghost" onClick={() => setConfirming(false)}>
                {t('Annuler')}
              </ToolButton>
            </>
          ) : (
            <>
              {share.state === 'done' && share.link ? (
                <>
                  <ToolButton icon="copy" onClick={() => run(callInternal('recordings/copyLink', { id: rec.id }), t('Lien copié.'))}>
                    {t('Copier le lien')}
                  </ToolButton>
                  <a
                    href={share.link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[34px] items-center gap-[7px] rounded-lg border border-cream-edge px-3 py-2 text-[12px] leading-tight font-medium whitespace-nowrap text-cream-ink no-underline hover:bg-field"
                  >
                    <ToolIcon name="external-link" size={15} />
                    {t('Ouvrir dans Drive')}
                  </a>
                  <ToolButton kind="ghost" onClick={() => run(callInternal('recordings/unshare', { id: rec.id }), t('La vidéo n’est plus partagée.'))}>
                    {t('Ne plus partager')}
                  </ToolButton>
                </>
              ) : (
                share.state !== 'uploading' && (
                  <ToolButton
                    icon="link"
                    disabled={!rec.exists || !driveReady}
                    title={driveReady ? undefined : t('Configure d’abord le partage avec Google Drive, plus bas.')}
                    onClick={() => run(callInternal('recordings/share', { id: rec.id }))}
                  >
                    {share.state === 'error' ? t('Réessayer') : t('Partager')}
                  </ToolButton>
                )
              )}
              {rec.exists && <IconButton icon="folder-open" label={reveal} onClick={() => run(callInternal('recordings/reveal', { id: rec.id }))} />}
              <IconButton icon="trash-2" label={t('Retirer la vidéo')} onClick={() => setConfirming(true)} />
            </>
          )}
        </div>
      </div>
    </li>
  )
}

/** Sharing through Google Drive: optional, so folded under the videos. Its state shows without opening it. */
function DriveBlock(props: {
  state: RecordingsPageState
  connecting: boolean
  onConnect: () => void
  setOptions: (patch: { autoShare?: boolean; publicLink?: boolean; driveClientId?: string; driveClientSecret?: string }) => void
  run: Run
}): JSX.Element {
  const { drive } = props.state
  // zak://recordings#drive opens it (from a thumbnail, a link).
  const [open, setOpen] = useState(location.hash === '#drive')
  return (
    <section aria-labelledby="drive" data-testid="drive-card" className="mt-6 overflow-hidden rounded-xl border border-cream-edge">
      <div className="flex flex-wrap items-center gap-3 p-4">
        <ToolMark icon="cloud" size={30} quiet />
        <div className="min-w-[200px] flex-1">
          <h2 id="drive" className="m-0 text-[12px] font-medium">
            {t('Partager avec Google Drive')}
          </h2>
          <p className="m-0 text-[11px] text-cream-sub" data-testid="drive-status">
            {!drive.configured ? t('Configuration facultative') : drive.connected ? t('Connecté à {email}', { email: drive.email ?? t('ton compte') }) : t('Pas encore connecté')}
          </p>
        </div>
        {drive.configured &&
          (drive.connected ? (
            <ToolButton onClick={() => props.run(callInternal('recordings/disconnect', null), t('Google Drive est déconnecté.'))}>{t('Déconnecter')}</ToolButton>
          ) : (
            <ToolButton kind="primary" disabled={props.connecting} onClick={props.onConnect}>
              {props.connecting ? t('Connexion dans l’onglet ouvert…') : t('Connecter Google Drive')}
            </ToolButton>
          ))}
        <button
          type="button"
          aria-expanded={open}
          aria-controls="drive-settings"
          onClick={() => setOpen(!open)}
          className="flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[11px] text-iris-text"
        >
          {open ? t('Replier') : t('Configurer')}
          <ToolIcon name="chevron-right" size={13} className={`transition-[rotate] ${open ? 'rotate-90' : ''}`} />
        </button>
      </div>

      {open && (
        <div id="drive-settings" className="flex flex-col gap-3.5 px-[18px] pb-[18px] text-[12px] leading-[1.6]">
          <p className="m-0 text-cream-sub">
            {drive.connected
              ? t('Les vidéos partagées vont dans le dossier « Zak » de ton Drive. Zak n’y voit que les fichiers qu’il a mis.')
              : t('Chaque vidéo que tu partages est envoyée sur ton Google Drive et son lien est copié. Zak n’y voit que les fichiers qu’il a mis.')}
          </p>

          {drive.connected && (
            <>
              <OptionRow
                label={t('Partager automatiquement chaque enregistrement')}
                hint={t('Dès la fin d’un enregistrement, la vidéo part sur Drive et son lien est copié.')}
                on={props.state.autoShare}
                onChange={(autoShare) => props.setOptions({ autoShare })}
              />
              <OptionRow
                label={t('Toute personne ayant le lien peut regarder')}
                hint={t('Sinon, la vidéo reste privée dans ton Drive : tu choisis avec qui la partager dans Drive.')}
                on={props.state.publicLink}
                onChange={(publicLink) => props.setOptions({ publicLink })}
              />
            </>
          )}

          <ClientForm configured={drive.configured} ownClient={drive.ownClient} onSave={(driveClientId, driveClientSecret) => props.setOptions({ driveClientId, driveClientSecret })} />
        </div>
      )}
    </section>
  )
}

function OptionRow(props: { label: string; hint: string; on: boolean; onChange: (on: boolean) => void }): JSX.Element {
  return (
    <div className="flex items-center gap-3 border-t border-cream-edge pt-3.5">
      <div className="min-w-0 flex-1">
        <p className="m-0 font-medium">{props.label}</p>
        <p className="m-0 text-[11px] text-cream-sub">{props.hint}</p>
      </div>
      <Switch role="switch" label={props.label} on={props.on} onChange={props.onChange} />
    </div>
  )
}

/** A Google OAuth client of one's own (« Desktop app »), when the build has none (docs/DRIVE.md). */
function ClientForm(props: { configured: boolean; ownClient: boolean; onSave: (id: string, secret: string) => void }): JSX.Element {
  const [id, setId] = useState('')
  const [secret, setSecret] = useState('')
  const submit = (e: FormEvent): void => {
    e.preventDefault()
    props.onSave(id.trim(), secret.trim())
    setId('')
    setSecret('')
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 border-t border-cream-edge pt-3.5" aria-label={t('Identifiant client Google')}>
      <p className="m-0">
        {props.ownClient
          ? t('Zak utilise ton propre identifiant client Google. Laisse vide et enregistre pour revenir à celui de Zak.')
          : props.configured
            ? t('Zak a déjà son identifiant client Google. Tu peux utiliser le tien à la place.')
            : t('Pour partager un lien, renseigne les identifiants OAuth de ton projet Google.')}
      </p>
      <details>
        <summary className="flex items-center gap-[7px] text-[11px] text-cream-sub">
          <ToolIcon name="chevron-right" size={13} className="tool-chevron" />
          {t('Où trouver ces identifiants ?')}
        </summary>
        <p className="m-0 mt-2.5 text-[11px] text-cream-sub">
          {t('Dans console.cloud.google.com : active l’API Google Drive, configure l’écran de consentement, puis crée un « ID client OAuth » de type « Application de bureau ».')}
        </p>
      </details>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-[11px]">
          {t('ID client')}
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder="…apps.googleusercontent.com" autoComplete="off" spellCheck={false} className={`${inputClass} font-mono`} />
        </label>
        <label className="grid gap-1.5 text-[11px]">
          {t('Code secret')}
          <input value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="GOCSPX-…" type="password" autoComplete="off" className={`${inputClass} font-mono`} />
        </label>
      </div>
      <ToolButton submit kind="primary" className="self-start">
        {t('Enregistrer la configuration')}
      </ToolButton>
    </form>
  )
}

document.title = t('Enregistrements')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RecordingsPage />
  </StrictMode>
)
