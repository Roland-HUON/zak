import '../lib/lang'
import { StrictMode, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { formatDuration, type RecordingInfo, type RecordingsPageState } from '@shared/recordings'
import { callInternal } from './api'
import '../styles.css'
import { locale, t } from '@shared/i18n'
import { ToolIcon } from '../tools/icons'
import { Empty, IconButton, Note, Notice, PageHead, Pill, SectionHead, ToolButton, ToolPage } from '../tools/ui'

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
 * zak://recordings (CLAUDE.md §6.8): the screen recordings made with Zak: watch one, show it in
 * the Finder, take it off the list. They stay on the computer.
 */
function RecordingsPage(): JSX.Element {
  const [state, setState] = useState<RecordingsPageState | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fail = (err: unknown): void => setError(String(err instanceof Error ? err.message : err).replace(/^Error: /, ''))

  const refresh = useCallback(() => {
    callInternal('recordings/state', null).then(setState).catch(fail)
  }, [])

  useEffect(() => {
    refresh()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])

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
          <p className="m-0 max-w-[420px] leading-[1.6]">{t('Aucune vidéo pour l’instant. Enregistre ton écran, avec ta caméra et ta voix.')}</p>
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
                <RecordingRow key={rec.id} rec={rec} run={run} />
              ))}
            </ul>
          </section>
        ))}

      <Note icon="lock-keyhole" className="mt-4">
        {t('Tes vidéos restent sur ton ordinateur.')}
      </Note>
    </ToolPage>
  )
}

function RecordingRow({ rec, run }: { rec: RecordingInfo; run: Run }): JSX.Element {
  const [confirming, setConfirming] = useState(false)
  const title = rec.name.replace(/\.[a-z0-9]+$/i, '')
  const format = rec.name.split('.').pop()?.toUpperCase() ?? ''
  const reveal = isMac ? t('Afficher dans le Finder') : t('Afficher dans le dossier')
  return (
    <li data-testid="recording" className="grid overflow-hidden rounded-2xl border border-cream-edge bg-raised sm:grid-cols-[43%_1fr]">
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

        <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-1">
          {confirming ? (
            <>
              <span className="w-full text-[12px]">{t('Retirer cette vidéo de la liste ? Le fichier reste sur ton ordinateur.')}</span>
              <ToolButton onClick={() => run(callInternal('recordings/remove', { id: rec.id }))}>{t('Retirer de la liste')}</ToolButton>
              <ToolButton kind="ghost" onClick={() => setConfirming(false)}>
                {t('Annuler')}
              </ToolButton>
            </>
          ) : (
            <>
              {rec.exists && <IconButton icon="folder-open" label={reveal} onClick={() => run(callInternal('recordings/reveal', { id: rec.id }))} />}
              <IconButton icon="trash-2" label={t('Retirer la vidéo')} onClick={() => setConfirming(true)} />
            </>
          )}
        </div>
      </div>
    </li>
  )
}

document.title = t('Enregistrements')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RecordingsPage />
  </StrictMode>
)
