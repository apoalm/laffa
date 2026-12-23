import { describe, expect, test } from 'vitest'

import { normalizeDatabaseTypes } from './normalize.js'

const local = `
export type Json = string | number | { [key: string]: Json | undefined } | Json[]
export type Database = {
  
  "public": {
          Tables: {
            "profiles": {
                  Row: {
                    "id": string,"locale": Database["public"]['Enums']["app_locale"] | null
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Enums: {
            "app_locale": "ar"|"en"
          }
        }
}
export const Constants = {
  "public": { Enums: { "app_locale": ["ar", "en"] } }
} as const
`

const hosted = `export type Json =
  | string
  | number
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          locale: Database["public"]["Enums"]["app_locale"] | null
        }
        Relationships: []
      }
    }
    Enums: {
      app_locale: "ar" | "en"
    }
  }
}

export const Constants = {
  public: {
    Enums: {
      app_locale: [
        "ar",
        "en",
      ],
    },
  },
} as const
`

describe('normalizeDatabaseTypes', () => {
  test('ignores layout, quotes, comments and the hosted-only block', () => {
    expect(normalizeDatabaseTypes(hosted)).toBe(normalizeDatabaseTypes(local))
  })

  test.each([
    ['a new column', '          id: string\n', '          id: string\n          phone: string\n'],
    ['a nullable change', 'id: string', 'id: string | null'],
    ['an optional change', 'id: string', 'id?: string'],
    ['an enum value', '"ar" | "en"', '"ar" | "en" | "fr"'],
    ['a constant', '        "en",\n', '        "en",\n        "fr",\n'],
  ])('keeps %s', (_name, from, to) => {
    const changed = hosted.replace(from, to)
    expect(changed).not.toBe(hosted)
    expect(normalizeDatabaseTypes(changed)).not.toBe(normalizeDatabaseTypes(hosted))
  })
})
