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
export type Pick<
  Name extends string,
  Key extends Name extends "a"
    ? "b"
    : never = never
> = Key
export const Constants = {
  "public": { Enums: { "app_locale": ["ar", "en"],"app_role": ["admin"] } }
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

export type Pick<
  Name extends string,
  Key extends (Name extends "a" ? "b" : never) = never,
> = Key

export const Constants = {
  public: {
    Enums: {
      app_locale: [
        "ar",
        "en",
      ],
      app_role: ["admin"],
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

  test.each([
    ['type A = ("a" | "b")[]', 'type A = "a" | "b"[]'],
    ['type A = ("a" extends "b" ? "c" : "d") | "e"', 'type A = "a" extends "b" ? "c" : "d" | "e"'],
    ['type A = keyof ("a" | "b")', 'type A = keyof "a" | "b"'],
  ])('keeps parentheses that change the meaning of %s', (withParens, without) => {
    expect(normalizeDatabaseTypes(withParens)).not.toBe(normalizeDatabaseTypes(without))
  })
})

describe('nullable columns', () => {
  const types = (part: string, column: string) =>
    normalizeDatabaseTypes(`export type Database = { public: { ${part}: { a: { Row: { id: ${column} } } } } }`)

  test('are ignored in views, where the two generators disagree', () => {
    expect(types('Views', 'string | null')).toBe(types('Views', 'string'))
    expect(types('Views', 'number')).not.toBe(types('Views', 'string'))
  })

  test('still count in tables', () => {
    expect(types('Tables', 'string | null')).not.toBe(types('Tables', 'string'))
  })
})
