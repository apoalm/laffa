/** The sounds of this page that can be heard now. Apart from the sound itself, because every page asks for it. */
const heard = new Set<object>()

export const isSoundOn = () => heard.size > 0

/** Returns what ends it. */
export function addSound(): () => void {
  const sound = {}
  heard.add(sound)
  return () => void heard.delete(sound)
}
