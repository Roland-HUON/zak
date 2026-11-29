import { lazy, Suspense } from 'react'
import { getLang, t } from '@shared/i18n'

// The picker and its French dataset load only when it's opened.
const Picker = lazy(() => import('emoji-picker-react'))
const frenchEmojis = (): Promise<unknown> => import('emoji-picker-react/data/emojis-fr')

/** The emoji picker of favorites, folders and extension icons, in Zak's look. */
export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }): JSX.Element {
  return (
    <Suspense fallback={<div className="h-[340px] rounded-xl bg-lavender/60" />}>
      <Picker
        width="100%"
        height={340}
        // French keywords for the search; the picker's own data is English.
        {...(getLang() === 'fr' ? { emojiData: frenchEmojis as never } : {})}
        labels={{
          searchPlaceholder: t('Rechercher'),
          searchLabel: t('Rechercher un emoji'),
          searchClear: t('Effacer'),
          searchResultsNone: t('Aucun résultat'),
          loading: t('Chargement…')
        }}
        previewConfig={{ showPreview: false }}
        skinTonesDisabled
        lazyLoadEmojis
        className="epr-zak"
        onEmojiClick={(data) => onPick(data.emoji)}
      />
    </Suspense>
  )
}
