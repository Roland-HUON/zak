import { useRef, useState, type ReactNode } from 'react'
import { t } from '@shared/i18n'
import { EmojiPicker } from '../components/EmojiPicker'
import { CustomIcon } from '../components/CustomIcon'
import { TILE_IMAGE_TYPES, tileImage } from '../lib/tileImage'
import { SmallButton } from './ui'
import { ToolButton } from '../tools/ui'

/** The sidebar icon: its own, an emoji or an image of one's own, as for favorites. */
export function IconPicker(props: {
  /** Emoji or image chosen in place of its own icon. */
  icon: string | undefined
  onIcon: (icon: string | null) => void
  name: string
  /** Its own icon, shown while none is chosen. */
  fallback?: ReactNode
  className?: string
  /** On a tool's page (zak://extensions): its flat buttons. */
  flat?: boolean
}): JSX.Element {
  const { icon, onIcon, name, fallback } = props
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)

  const pickImage = (picked: File | undefined): void => {
    if (!picked) return
    setOpen(false)
    setMessage(null)
    void tileImage(picked).then((image) => (image ? onIcon(image) : setMessage(t('Ce fichier n’est pas une image.'))))
  }

  return (
    <div className={`flex flex-col gap-2 ${props.className ?? ''}`} data-testid="extension-icon-picker">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('Icône de {name}', { name })}>
        <span
          data-testid="extension-icon-preview"
          className={`mr-1 grid size-8 shrink-0 place-items-center overflow-hidden text-cream-ink ${
            props.flat ? 'rounded-[7px] border border-cream-edge bg-raised' : 'rounded-[9px] border border-track bg-white'
          }`}
        >
          {icon ? <CustomIcon icon={icon} size={18} /> : fallback}
        </span>
        {props.flat ? (
          <>
            <ToolButton icon="smile" onClick={() => setOpen(!open)}>
              {t('Emoji')}
            </ToolButton>
            <ToolButton icon="image" onClick={() => file.current?.click()}>
              {t('Mon image…')}
            </ToolButton>
            {icon && (
              <ToolButton kind="ghost" onClick={() => onIcon(null)}>
                {t('Icône d’origine')}
              </ToolButton>
            )}
          </>
        ) : (
          <>
            <SmallButton onClick={() => setOpen(!open)}>{t('Emoji')}</SmallButton>
            <SmallButton onClick={() => file.current?.click()}>{t('Mon image…')}</SmallButton>
            {icon && <SmallButton onClick={() => onIcon(null)}>{t('Icône d’origine')}</SmallButton>}
          </>
        )}
        <input
          ref={file}
          type="file"
          accept={TILE_IMAGE_TYPES}
          aria-label={t('Mon image…')}
          data-testid="extension-icon-image-input"
          hidden
          onChange={(e) => {
            pickImage(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      {message && (
        <span role="status" className="text-[12px] text-pink-button dark:text-pink-soft">
          {message}
        </span>
      )}
      {open && (
        <div className="max-w-[380px]">
          <EmojiPicker
            onPick={(emoji) => {
              setMessage(null)
              onIcon(emoji)
              setOpen(false)
            }}
          />
        </div>
      )}
    </div>
  )
}
