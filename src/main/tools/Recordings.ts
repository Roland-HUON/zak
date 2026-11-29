import { existsSync, statSync } from 'node:fs'
import { shell } from 'electron'
import { RECORDINGS_PAGE_URL } from '@shared/ipc'
import type { RecordingInfo, RecordingsPageState } from '@shared/recordings'
import type { RecordingRow, RecordingsStore } from '../store/recordings'
import type { BrowserWindowHandle } from '../windows/WindowManager'

/** The screen recordings (CLAUDE.md §6.8): the library of zak://recordings. They stay on the computer. */
export class Recordings {
  constructor(private readonly store: RecordingsStore) {}

  /** A recording just saved: on the list. */
  add(path: string, duration: number, thumbnail: string | null): RecordingInfo {
    const name = path.split(/[/\\]/).pop() ?? path
    return this.info(this.store.add(path, name, duration, thumbnail))
  }

  info(row: RecordingRow): RecordingInfo {
    const exists = existsSync(row.path)
    return {
      id: row.id,
      path: row.path,
      name: row.name,
      createdAt: row.createdAt,
      duration: row.duration,
      size: exists ? statSync(row.path).size : 0,
      exists,
      thumbnail: row.thumbnail
    }
  }

  page(): RecordingsPageState {
    return { recordings: this.store.list().map((row) => this.info(row)) }
  }

  reveal(id: string): void {
    const row = this.store.get(id)
    if (row && existsSync(row.path)) shell.showItemInFolder(row.path)
  }

  async play(id: string): Promise<void> {
    const row = this.store.get(id)
    if (row && existsSync(row.path)) await shell.openPath(row.path)
  }

  /** Off the list. The file stays. */
  remove(id: string): void {
    this.store.remove(id)
  }

  openPage(handle: BrowserWindowHandle): void {
    handle.tabs.create(RECORDINGS_PAGE_URL)
  }
}
