import type { InternalApiRoutes } from '@shared/ipc'
import type { WindowManager } from '../windows/WindowManager'
import type { Recordings } from './Recordings'
import type { RecordTool } from './RecordTool'

type Routes = {
  [R in keyof InternalApiRoutes as R extends `recordings/${string}` ? R : never]: (
    body: InternalApiRoutes[R]['body']
  ) => InternalApiRoutes[R]['result'] | Promise<InternalApiRoutes[R]['result']>
}

/** zak://recordings (CLAUDE.md §6.8): the screen recordings. */
export function recordingRoutes(recordings: Recordings, windows: WindowManager, recorder: RecordTool): Routes {
  return {
    'recordings/state': () => recordings.page(),
    'recordings/reveal': ({ id }) => {
      recordings.reveal(id)
      return null
    },
    'recordings/play': async ({ id }) => {
      await recordings.play(id)
      return null
    },
    'recordings/remove': ({ id }) => {
      recordings.remove(id)
      return null
    },
    'recordings/record': () => {
      recorder.start(windows.focusedNormal())
      return null
    }
  }
}
