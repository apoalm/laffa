/// <reference types="node" />
import { readFileSync } from 'node:fs'

import { describe, expect, test } from 'vitest'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

const design = read('../../../../docs/design/design-system/design-tokens.md')
const css = read('./globals.css')

const declarations = new Map(
  [...css.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map((match) => [match[1]!, match[2]!.trim()]),
)

/** Table rows of the section under a heading, as trimmed cells without backticks. */
function tableRows(heading: string): string[][] {
  const section = design.split(heading)[1]?.split(/\n##/)[0] ?? ''
  return section
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.replaceAll('`', '').trim()),
    )
}

const [header = [], , ...steps] = tableRows('### السلالم')
const scaleColors = steps.flatMap(([step, ...values]) =>
  values.map((value, i) => [`--color-${header[i + 1]}-${step}`, value.split(' ')[0]!] as const),
)

// Design name -> CSS variables. shadcn's --accent means a light hover, so the design's accent is --primary.
const semanticVariables: Record<string, string[]> = {
  background: ['--background'],
  card: ['--card'],
  foreground: ['--foreground'],
  'muted-foreground': ['--muted-foreground'],
  border: ['--border'],
  input: ['--input'],
  ring: ['--ring'],
  accent: ['--primary'],
  'accent-hover': ['--primary-hover'],
  success: ['--success'],
  danger: ['--danger', '--destructive'],
  placeholder: ['--placeholder'],
  scrim: ['--scrim'],
}

const semanticColors = tableRows('### الألوان حسب الاستخدام')
  .slice(2)
  .map(([name = '', value = '']) => [name, value.replace(/\s+\(.*$/, '')] as const)

describe('color scales', () => {
  test('the design has 7 scales of 10 steps and the theme has nothing more', () => {
    expect(scaleColors).toHaveLength(70)
    const inTheme = [...declarations.keys()].filter((name) => /^--color-[a-z]+-\d+$/.test(name))
    expect(inTheme.sort()).toEqual(scaleColors.map(([name]) => name).sort())
  })

  test.each(scaleColors)('%s is %s', (name, value) => {
    expect(declarations.get(name)).toBe(value)
  })
})

describe('semantic colors', () => {
  test('every semantic color of the design is mapped', () => {
    expect(semanticColors.map(([name]) => name).sort()).toEqual(
      Object.keys(semanticVariables).sort(),
    )
  })

  test.each(semanticColors)('%s is %s', (name, value) => {
    for (const variable of semanticVariables[name] ?? []) {
      expect(declarations.get(variable), variable).toBe(value)
      const themeName = variable.replace('--', '--color-')
      expect(declarations.get(themeName), themeName).toBe(`var(${variable})`)
    }
  })

  test('uses no color that is not in the design', () => {
    const known = new Set(design.match(/#[0-9A-F]{6}|rgba\([^)]*\)/gi)?.map(normalize))
    const used = css.match(/#[0-9A-F]{3,8}|rgba?\([^)]*\)/gi) ?? []
    expect(used.filter((color) => !known.has(normalize(color)))).toEqual([])
  })
})

/** Same color written differently (.10 and 0.1, spacing, case) compares equal. */
function normalize(color: string): string {
  if (color.startsWith('#')) return color.toUpperCase()
  return (color.match(/[\d.]+/g) ?? []).map(Number).join(',')
}
