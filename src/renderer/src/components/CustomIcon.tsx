import { isImageIcon } from '@shared/extensionBar'

/** An extension icon chosen on zak://extensions: an emoji, or an image of one's own. */
export function CustomIcon({ icon, size }: { icon: string; size: number }): JSX.Element {
  if (isImageIcon(icon)) {
    return <img src={icon} alt="" draggable={false} style={{ width: size, height: size }} className="rounded-[5px] object-cover" />
  }
  return (
    <span className="emoji leading-none" style={{ fontSize: Math.round(size * 0.9) }}>
      {icon}
    </span>
  )
}
