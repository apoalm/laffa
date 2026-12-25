const LETTERS: Record<string, string> = { أ: 'ا', إ: 'ا', آ: 'ا', ٱ: 'ا', ة: 'ه', ى: 'ي' }

/** Text as it is compared in a search. private.normalize_search in the database does the same. */
export const normalizeSearch = (text: string) =>
  text
    // The marks (tashkeel) and the stretching character.
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱةى]/g, (letter) => LETTERS[letter] ?? letter)
    .toLowerCase()
