const LETTERS: Record<string, string> = { أ: 'ا', إ: 'ا', آ: 'ا', ٱ: 'ا', ة: 'ه', ى: 'ي' }

/** Text as it is compared in a search. private.normalize_search in the database does the same. */
export const normalizeSearch = (text: string) =>
  text
    // The marks (tashkeel) and the stretching character.
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱةى]/g, (letter) => LETTERS[letter] ?? letter)
    .toLowerCase()

/** Where the words of a search stand in a text, as [start, end], to mark them. Null if they are not in it. */
export function findMatch(text: string, query: string): [start: number, end: number] | null {
  const wanted = normalizeSearch(query).trim()
  if (!wanted) return null
  // Each character of the normalized text, by its place in the original one: marks fall away.
  const places: number[] = []
  let normalized = ''
  for (let index = 0; index < text.length; index += 1) {
    const letters = normalizeSearch(text.charAt(index))
    normalized += letters
    for (let count = 0; count < letters.length; count += 1) places.push(index)
  }
  const start = normalized.indexOf(wanted)
  if (start < 0) return null
  return [places[start] ?? 0, places[start + wanted.length] ?? text.length]
}
