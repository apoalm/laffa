/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { compile } from '@tailwindcss/node'
import { beforeAll, describe, expect, test } from 'vitest'

const base = fileURLToPath(new URL('.', import.meta.url))
const css = readFileSync(new URL('./globals.css', import.meta.url), 'utf8')

const generated = {
  'bg-primary': ['background-color: var(--primary)'],
  'text-h3': ['font-size: var(--text-h3)', 'var(--text-h3--line-height)', 'var(--text-h3--font-weight)'],
  'text-option': ['font-size: var(--text-option)'],
  'font-semibold': ['font-weight: var(--font-weight-semibold)'],
  'rounded-dialog': ['border-radius: var(--radius-dialog)'],
  'rounded-full': ['border-radius:'],
  'shadow-sheet': ['0 -8px 24px'],
  'max-w-phone': ['max-width: var(--container-phone)'],
  'font-sans': ['font-family: var(--font-sans)'],
}

const absent = [
  'text-sm',
  'bg-blue-500',
  'bg-black',
  'rounded-md',
  'shadow-lg',
  'font-bold',
  'drop-shadow-lg',
  'inset-shadow-sm',
  'text-shadow-lg',
  'font-serif',
  'font-mono',
]

let output = ''
let sources: { pattern: string; negated: boolean }[] = []

beforeAll(async () => {
  const compiler = await compile(css, { base, onDependency() {}, shouldRewriteUrls: true })
  sources = compiler.sources
  output = compiler.build([...Object.keys(generated), ...absent])
})

/** The body of a class rule, nested blocks included. */
function rule(className: string): string | undefined {
  return new RegExp(`^  \\.${className} \\{\\n([\\s\\S]*?)^  \\}`, 'm').exec(output)?.[1]
}

describe('compiled stylesheet', () => {
  test.each(Object.entries(generated))('generates %s', (className, parts) => {
    for (const part of parts) expect(rule(className)).toContain(part)
  })

  test.each(absent)('does not generate %s', (className) => {
    expect(rule(className)).toBeUndefined()
  })

  test('defines the values the utilities point to', () => {
    for (const declaration of [
      '--primary: #D43F0C;',
      '--text-h3: 20px;',
      '--text-h3--line-height: 32px;',
      '--radius-dialog: 20px;',
      '--container-phone: 390px;',
    ]) {
      expect(output).toContain(declaration)
    }
  })

  test('ships only Cairo 400, 600 and 800, each face limited to its own characters', () => {
    const faces = [...output.matchAll(/@font-face \{[^}]*\}/g)].map((match) => match[0])
    const weights = faces.map((face) => /font-weight: (\d+)/.exec(face)?.[1])
    expect([...new Set(weights)].sort()).toEqual(['400', '600', '800'])
    for (const face of faces) {
      expect(face).toContain("font-family: 'Cairo'")
      expect(face).toContain('unicode-range:')
    }
  })

  test('has arabic and latin font files for every weight, and they exist', () => {
    const files = [...output.matchAll(/url\(['"]?([^'")]+\.woff2)/g)].map((match) => match[1]!)
    const names = files.map((file) => file.split('/').pop())
    for (const subset of ['arabic', 'latin']) {
      for (const weight of [400, 600, 800]) {
        expect(names).toContain(`cairo-${subset}-${weight}-normal.woff2`)
      }
    }
    for (const file of files) expect(existsSync(new URL(file, import.meta.url)), file).toBe(true)
  })

  test('scans the package source, not only the consuming app', () => {
    expect(sources).toContainEqual(expect.objectContaining({ pattern: '../**/*.{ts,tsx}', negated: false }))
  })
})
