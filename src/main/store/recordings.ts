import { randomUUID } from 'node:crypto'
import type { Db } from './db'

export interface RecordingRow {
  id: string
  path: string
  name: string
  createdAt: number
  duration: number
  thumbnail: string | null
}

interface Row {
  id: string
  path: string
  name: string
  created_at: number
  duration: number
  thumbnail: string | null
}

const toRecording = (row: Row): RecordingRow => ({
  id: row.id,
  path: row.path,
  name: row.name,
  createdAt: row.created_at,
  duration: row.duration,
  thumbnail: row.thumbnail
})

/** Screen recordings made with Zak (CLAUDE.md §6.8). */
export class RecordingsStore {
  constructor(private readonly db: Db) {}

  list(): RecordingRow[] {
    return (this.db.prepare('SELECT id, path, name, created_at, duration, thumbnail FROM recordings ORDER BY created_at DESC').all() as Row[]).map(toRecording)
  }

  get(id: string): RecordingRow | null {
    const row = this.db.prepare('SELECT id, path, name, created_at, duration, thumbnail FROM recordings WHERE id = ?').get(id) as Row | undefined
    return row ? toRecording(row) : null
  }

  add(path: string, name: string, duration: number, thumbnail: string | null): RecordingRow {
    const id = randomUUID()
    this.db
      .prepare('INSERT INTO recordings (id, path, name, created_at, duration, thumbnail) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, path, name, Date.now(), Math.max(0, Math.round(duration)), thumbnail)
    return this.get(id)!
  }

  /** Off the list (the file itself stays where it is). */
  remove(id: string): void {
    this.db.prepare('DELETE FROM recordings WHERE id = ?').run(id)
  }
}
