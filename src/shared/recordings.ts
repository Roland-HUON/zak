/**
 * Screen recordings (CLAUDE.md §6.8): the library on zak://recordings.
 */

export interface RecordingInfo {
  id: string
  path: string
  /** File name (« Enregistrement 2026-11-28 10.32.04.mp4 »). */
  name: string
  createdAt: number
  /** Seconds. */
  duration: number
  /** Bytes (0 when the file is gone). */
  size: number
  /** The file is still where it was saved. */
  exists: boolean
  /** JPEG data: URL of its first picture. */
  thumbnail: string | null
}

/** What zak://recordings shows. */
export interface RecordingsPageState {
  recordings: RecordingInfo[]
}

/** `1:05`, `1:02:09`. */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const two = (n: number): string => String(n).padStart(2, '0')
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`
}
