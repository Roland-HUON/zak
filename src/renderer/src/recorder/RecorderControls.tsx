import { useEffect, useRef, useState } from 'react'
import type { RecorderCommand, RecorderSetup } from '@shared/tools'
import { t } from '@shared/i18n'
import { IconButton, ToolButton } from '../tools/ui'

const api = window.zak

/** Formats MediaRecorder can write, best first: MP4 opens everywhere (QuickTime, messages). */
const FORMATS: { mime: string; extension: 'mp4' | 'webm' }[] = [
  { mime: 'video/mp4;codecs=avc1.640028,mp4a.40.2', extension: 'mp4' },
  { mime: 'video/mp4;codecs=avc1,opus', extension: 'mp4' },
  { mime: 'video/mp4', extension: 'mp4' },
  { mime: 'video/webm;codecs=vp9,opus', extension: 'webm' },
  { mime: 'video/webm', extension: 'webm' }
]

const COUNTDOWN = 3

type Phase = 'starting' | 'countdown' | 'recording' | 'paused' | 'saving' | 'error'

/** E2E tests: a moving picture in place of the screen. */
function fakeScreen(): MediaStream {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 400
  const ctx = canvas.getContext('2d')!
  let frame = 0
  const draw = (): void => {
    ctx.fillStyle = `hsl(${(frame++ * 4) % 360} 60% 50%)`
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    requestAnimationFrame(draw)
  }
  draw()
  return canvas.captureStream(30)
}

async function microphone(label: string | null): Promise<MediaStreamTrack | null> {
  if (label === null) return null
  try {
    const devices = await navigator.mediaDevices.enumerateDevices()
    const chosen = label ? devices.find((d) => d.kind === 'audioinput' && d.label === label) : undefined
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: chosen ? { deviceId: { exact: chosen.deviceId } } : true,
      video: false
    })
    return stream.getAudioTracks()[0] ?? null
  } catch {
    // No microphone after all: the video is recorded without sound.
    return null
  }
}

/**
 * One sound track from the microphone and the computer's sound (MediaRecorder records one): mixed
 * by Web Audio when there are two.
 */
function mixAudio(sources: MediaStreamTrack[]): { track: MediaStreamTrack; sources: MediaStreamTrack[] } | null {
  if (sources.length === 0) return null
  if (sources.length === 1) return { track: sources[0]!, sources: [] }
  const context = new AudioContext()
  const destination = context.createMediaStreamDestination()
  for (const track of sources) context.createMediaStreamSource(new MediaStream([track])).connect(destination)
  const track = destination.stream.getAudioTracks()[0]!
  track.addEventListener('ended', () => void context.close())
  return { track, sources }
}

/** The video's first picture, for the thumbnail shown at the end. */
function snapshot(track: MediaStreamTrack): Promise<string | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video')
    video.muted = true
    video.srcObject = new MediaStream([track])
    const done = (value: string | null): void => {
      video.srcObject = null
      resolve(value)
    }
    video.onloadeddata = () => {
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 640 / (video.videoWidth || 640))
      canvas.width = Math.round((video.videoWidth || 640) * scale)
      canvas.height = Math.round((video.videoHeight || 400) * scale)
      canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height)
      done(canvas.toDataURL('image/jpeg', 0.8))
    }
    void video.play().catch(() => done(null))
    setTimeout(() => done(null), 1500)
  })
}

const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/**
 * The recorder (`#recorder-controls`, CLAUDE.md §6.8): a small pill kept out of the video. It gets
 * the screen and the microphone, counts down, records (MediaRecorder) and sends each piece to main,
 * which writes the file. Pause, stop, throw away; drag it anywhere.
 */
export function RecorderControls(): JSX.Element {
  const [phase, setPhase] = useState<Phase>('starting')
  const [count, setCount] = useState(COUNTDOWN)
  const [seconds, setSeconds] = useState(0)
  const recorder = useRef<MediaRecorder | null>(null)
  const tracks = useRef<MediaStreamTrack[]>([])
  const thumbnail = useRef<Promise<string | null>>(Promise.resolve(null))
  /** The pieces go out one after the other, in order. */
  const sending = useRef<Promise<void>>(Promise.resolve())
  const discarding = useRef(false)
  const elapsed = useRef(0)
  const stopped = useRef(false)
  /** The microphone's own track (before the mix): cut and put back from the pill. */
  const micTrack = useRef<MediaStreamTrack | null>(null)
  const [hasMic, setHasMic] = useState(false)
  const [muted, setMuted] = useState(false)
  /** « Jeter » asks first: a take thrown away is gone. */
  const [confirming, setConfirming] = useState(false)

  const release = (): void => tracks.current.forEach((track) => track.stop())

  const stop = (discard: boolean): void => {
    if (stopped.current) return
    stopped.current = true
    discarding.current = discard
    const rec = recorder.current
    if (rec && rec.state !== 'inactive') {
      setPhase('saving')
      rec.stop()
    } else {
      // Not started yet: nothing to keep.
      release()
      void api.invoke('record:discard')
    }
  }

  const command = (cmd: RecorderCommand): void => {
    const rec = recorder.current
    if (cmd === 'stop') stop(false)
    else if (cmd === 'cancel') stop(true)
    else if (cmd === 'pause' && rec?.state === 'recording') {
      rec.pause()
      setPhase('paused')
    } else if (cmd === 'resume' && rec?.state === 'paused') {
      rec.resume()
      setPhase('recording')
    }
  }

  useEffect(() => api.on('record:command', command), [])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const setup: RecorderSetup | null = await api.invoke('record:setup')
      if (!setup) return
      let screenTrack: MediaStreamTrack | undefined
      let systemTrack: MediaStreamTrack | null = null
      try {
        const screen = setup.fake ? fakeScreen() : await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: setup.systemAudio })
        screenTrack = screen.getVideoTracks()[0]
        // Not given (an old macOS) or ended at once (no permission): recorded without it.
        systemTrack = screen.getAudioTracks().find((track) => track.readyState === 'live') ?? null
      } catch {
        /* refused, or the source is gone */
      }
      if (!screenTrack) {
        setPhase('error')
        return
      }
      const mic = await microphone(setup.mic)
      micTrack.current = mic
      setHasMic(mic !== null)
      const sound = mixAudio([mic, systemTrack].filter((track): track is MediaStreamTrack => track !== null))
      tracks.current = [screenTrack, ...(sound ? [sound.track] : [])]
      // The sources (and the mixer) stop with the recording too.
      if (sound) for (const source of sound.sources) tracks.current.push(source)
      // The system's « stop sharing », or the window recorded closed: the video ends there.
      screenTrack.onended = () => stop(false)
      if (cancelled || stopped.current) {
        release()
        return
      }

      setPhase('countdown')
      for (let n = COUNTDOWN; n > 0; n--) {
        setCount(n)
        await new Promise((resolve) => setTimeout(resolve, 1000))
        if (stopped.current) return
      }

      const format = FORMATS.find((f) => MediaRecorder.isTypeSupported(f.mime)) ?? FORMATS.at(-1)!
      const rec = new MediaRecorder(new MediaStream([screenTrack, ...(sound ? [sound.track] : [])]), { mimeType: format.mime, videoBitsPerSecond: 6_000_000 })
      recorder.current = rec
      await api.invoke('record:begin', format.extension)
      rec.ondataavailable = (e) => {
        if (e.data.size === 0) return
        sending.current = sending.current.then(async () => api.send('record:chunk', await e.data.arrayBuffer()))
      }
      rec.onstop = () => {
        void (async () => {
          await sending.current
          const picture = await thumbnail.current
          release()
          if (discarding.current) await api.invoke('record:discard')
          else await api.invoke('record:finish', picture, elapsed.current)
        })()
      }
      rec.start(1000)
      thumbnail.current = snapshot(screenTrack)
      setPhase('recording')
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // The time recorded, paused while paused.
  useEffect(() => {
    if (phase !== 'recording') return
    const timer = setInterval(
      () =>
        setSeconds((s) => {
          elapsed.current = s + 1
          return s + 1
        }),
      1000
    )
    return () => clearInterval(timer)
  }, [phase])

  const toggleMic = (): void => {
    const track = micTrack.current
    if (!track) return
    track.enabled = muted
    setMuted(!muted)
  }

  const recording = phase === 'recording' || phase === 'paused'
  const label =
    phase === 'paused' ? t('En pause') : phase === 'recording' ? t('Enregistrement') : phase === 'saving' ? t('Finalisation…') : phase === 'countdown' ? t('Prêt ?') : t('Préparation…')
  return (
    <div
      data-testid="recorder-controls"
      data-phase={phase}
      className="tool-surface drag fixed inset-0 flex cursor-grab items-center gap-1.5 rounded-[14px] border border-cream-edge bg-cream py-2 pr-2.5 pl-[15px] select-none"
    >
      {phase === 'error' ? (
        <>
          <span className="min-w-0 flex-1 truncate text-[12px]">{t('Impossible d’enregistrer l’écran')}</span>
          <IconButton icon="x" label={t('Fermer')} onClick={() => void api.invoke('record:discard')} />
        </>
      ) : confirming ? (
        <>
          <span className="min-w-0 flex-1 truncate text-[12px] font-medium" title={t('Supprimer cette prise ?')}>
            {t('Supprimer cette prise ?')}
          </span>
          <ToolButton className="no-drag" autoFocus onClick={() => setConfirming(false)}>
            {t('Garder')}
          </ToolButton>
          <ToolButton className="no-drag" kind="danger" onClick={() => stop(true)}>
            {t('Supprimer')}
          </ToolButton>
        </>
      ) : (
        <>
          <span className="flex min-w-[94px] flex-1 items-center gap-[9px] pr-1.5">
            <span aria-hidden className={`size-[7px] shrink-0 rounded-full ${phase === 'recording' ? 'animate-pulse bg-pink' : phase === 'paused' ? 'bg-cream-sub' : 'bg-pink/50'}`} />
            <span className="min-w-0">
              {/* The time is not announced each second: only the state is. */}
              <strong className="block font-mono text-[13px] leading-tight font-medium tabular-nums">
                {phase === 'countdown' ? <span data-testid="recorder-countdown">{count}</span> : phase === 'starting' ? '…' : <span data-testid="recorder-time">{clock(seconds)}</span>}
              </strong>
              <small className="mt-0.5 block truncate text-[9px] leading-tight text-cream-sub" aria-live="polite">
                {label}
              </small>
            </span>
          </span>
          {hasMic && (
            <IconButton
              icon={muted ? 'mic-off' : 'mic'}
              label={muted ? t('Activer le micro') : t('Couper le micro')}
              pressed={muted}
              disabled={phase === 'saving'}
              onClick={toggleMic}
            />
          )}
          <IconButton
            icon={phase === 'paused' ? 'play' : 'pause'}
            label={phase === 'paused' ? t('Reprendre') : t('Pause')}
            disabled={!recording}
            onClick={() => command(phase === 'paused' ? 'resume' : 'pause')}
          />
          <IconButton
            icon="square"
            label={t('Arrêter et enregistrer')}
            disabled={phase === 'saving'}
            onClick={() => stop(false)}
            className="!bg-pink/15 !text-pink-button dark:!text-pink-soft"
          />
          <IconButton
            icon="trash-2"
            label={t('Jeter l’enregistrement')}
            disabled={phase === 'saving'}
            // Nothing recorded yet: nothing to lose, no question.
            onClick={() => (recorder.current ? setConfirming(true) : stop(true))}
          />
        </>
      )}
    </div>
  )
}
