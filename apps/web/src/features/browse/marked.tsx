import { findMatch } from '@laffa/shared'

/** A name with the words of the search marked in it. */
export function Marked({ text, query }: { text: string; query: string }) {
  const match = findMatch(text, query)
  if (!match) return <bdi>{text}</bdi>
  const [start, end] = match
  return (
    <bdi>
      {text.slice(0, start)}
      <mark className="rounded-lg bg-yellow-100 text-inherit">{text.slice(start, end)}</mark>
      {text.slice(end)}
    </bdi>
  )
}
