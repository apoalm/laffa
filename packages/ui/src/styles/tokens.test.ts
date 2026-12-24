/// <reference types="node" />
import { readFileSync } from 'node:fs'

import { describe, expect, test } from 'vitest'

import { colorFunction, namedColors } from '../../../../tooling/eslint/css-colors.js'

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
})

/** Colors in a stylesheet that the design does not have, however they are written. */
function foreignColors(stylesheet: string): string[] {
  const code = stylesheet.replace(/\/\*[\s\S]*?\*\//g, '')
  const known = new Set(design.match(/#[0-9A-F]{6}|rgba\([^)]*\)/gi)?.map(normalize))
  const literals = code.match(/#[0-9A-F]{3,8}|rgba?\([^)]*\)/gi) ?? []
  const functions = code.match(new RegExp(colorFunction, 'gi')) ?? []
  // Only declaration values: variable names such as --color-red-500 contain color names.
  const words = [...code.matchAll(/(?:^|[;{])\s*[\w-]+\s*:\s*([^;{}]+)(?=[;}])/g)].flatMap(
    (match) =>
      match[1]!.replace(/--[\w-]+|'[^']*'|"[^"]*"|#[0-9A-F]+/gi, '').match(/[a-z-]+/gi) ?? [],
  )
  return [
    ...literals.filter((color) => !known.has(normalize(color))),
    ...functions.filter((name) => !/^rgba?\($/i.test(name)),
    ...words.filter((word) => namedColors.has(word.toLowerCase())),
  ]
}

describe('colors from outside the design', () => {
  test.each([
    '--x: #123456;',
    '--x: rgb(1, 2, 3);',
    '--x: hsl(0 0% 0%);',
    '--x: oklch(0.5 0.1 20);',
    '--x: lab(50% 40 59);',
    '--x: color(display-p3 1 0 0);',
    '--x: red;',
    'a { color: RebeccaPurple }',
    '--x: 0 0 4px black;',
  ])('are caught in %s', (snippet) => {
    expect(foreignColors(snippet)).not.toEqual([])
  })

  test.each([
    '--color-red-500: #D12A43;',
    '--x: var(--color-navy-800);',
    '--x: transparent;',
    '--x: currentColor;',
    "--font-sans: 'Cairo', system-ui, sans-serif;",
    '/* a red comment */',
  ])('are not reported for %s', (snippet) => {
    expect(foreignColors(snippet)).toEqual([])
  })

  test('do not appear in globals.css', () => {
    expect(foreignColors(css)).toEqual([])
  })
})

/** Token name -> value for every theme variable with this prefix. */
const themeNames = (prefix: string) =>
  [...declarations.keys()]
    .filter((name) => name.startsWith(prefix) && !name.includes('*') && !name.slice(2).includes('--'))
    .map((name) => name.slice(prefix.length))
    .sort()

// Sizes the design only lists under "common sizes inside components". It gives option no weight.
const componentSizes = [
  ['hint', '13px', '20px', '400'],
  ['option', '15px', '24px', undefined],
  ['otp', '22px', '32px', '800'],
  ['wordmark', '30px', '40px', '800'],
] as const

const typeRows = tableRows('## 2. الخطوط')
  .slice(2)
  .map(([name = '', size = '', weight = '']) => {
    const [fontSize, lineHeight] = size.split('/').map((part) => `${part.trim()}px`)
    return [name, fontSize!, lineHeight!, weight] as const
  })
// body-strong is text-body plus font-semibold, so it has no token of its own.
const typeTokens = [...typeRows.filter(([name]) => name !== 'body-strong'), ...componentSizes]

describe('type scale', () => {
  test('parses the 9 rows of the design and the theme has no other size', () => {
    expect(typeRows).toHaveLength(9)
    expect(themeNames('--text-')).toEqual(typeTokens.map(([name]) => name).sort())
  })

  test.each(typeTokens)('text-%s is %s / %s, weight %s', (name, size, lineHeight, weight) => {
    expect(declarations.get(`--text-${name}`)).toBe(size)
    expect(declarations.get(`--text-${name}--line-height`)).toBe(lineHeight)
    expect(declarations.get(`--text-${name}--font-weight`)).toBe(weight)
  })

  test('body-strong is body with the semibold weight', () => {
    const [, size, lineHeight, weight] = typeRows.find(([name]) => name === 'body-strong')!
    expect(declarations.get('--text-body')).toBe(size)
    expect(declarations.get('--text-body--line-height')).toBe(lineHeight)
    expect(declarations.get('--font-weight-semibold')).toBe(weight)
  })
})

// Classes of the design table whose theme variable is named differently.
const radiusNames: Record<string, string> = { '[20px]': 'dialog', 't-3xl': '3xl' }
// rounded-full is built into Tailwind.
const radii = tableRows('## 4. الزوايا')
  .slice(2)
  .filter(([name = '']) => name.startsWith('rounded-') && name !== 'rounded-full')
  .map(([name = '', value = '']) => {
    const suffix = name.slice('rounded-'.length)
    return [radiusNames[suffix] ?? suffix, /^\d+px/.exec(value)?.[0]] as const
  })
// The tile row has no class name: its first value is the top corners, the bottom ones are rounded-xl.
const tile = /^(\d+px) \1 12px 12px$/.exec(tableRows('## 4. الزوايا').at(-1)?.[1] ?? '')?.[1]
radii.push(['tile', tile])

describe('radius', () => {
  test('the theme has the radii of the design and no other', () => {
    expect(radii).toHaveLength(6)
    expect(themeNames('--radius-')).toEqual(radii.map(([name]) => name).sort())
  })

  test.each(radii)('rounded-%s is %s', (name, value) => {
    expect(declarations.get(`--radius-${name}`)).toBe(value)
  })
})

const shadows = tableRows('## 5. الظلال')
  .slice(2)
  .map(([name = '', value = '']) => [name, value] as const)

/** .06 and 0.06, and the spacing after commas, are the same shadow. */
const sameShadow = (value: string) =>
  value.replace(/[\d.]+/g, (number) => String(Number(number))).replace(/,\s+/g, ',')

describe('shadows', () => {
  test('parses the 4 shadows of the design and the theme has no other', () => {
    expect(shadows).toHaveLength(4)
    expect(themeNames('--shadow-')).toEqual(
      shadows.map(([name]) => name.replace('shadow-', '')).sort(),
    )
  })

  test.each(shadows)('%s is %s', (name, value) => {
    expect(sameShadow(declarations.get(`--${name}`) ?? '')).toBe(sameShadow(value))
  })
})

/** Same color written differently (.10 and 0.1, spacing, case) compares equal. */
function normalize(color: string): string {
  if (color.startsWith('#')) return color.toUpperCase()
  return (color.match(/[\d.]+/g) ?? []).map(Number).join(',')
}
