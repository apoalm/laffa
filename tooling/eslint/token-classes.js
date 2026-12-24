// Arbitrary values would let a color, type size, radius or shadow outside the design system in.
// Arbitrary layout values (w-[68px], grid-cols-[1fr_auto], border-[1.5px]) stay allowed.

import { colorFunction, namedColors } from './css-colors.js'

const message = 'Arbitrary value "$0" bypasses the design system. Add a token in packages/ui/src/styles/globals.css instead.'

// Variants, then the important modifier, before the utility; the other important position after it.
const start = '^(.*:)?!?'
// An optional /modifier (opacity, line height) does not make an arbitrary value acceptable.
const end = '(/(\\[.*\\]|\\(.*\\)|[^\\[\\]()/]+))?!?$'

/** @param {string} utility A regular expression source for one utility. */
const restrict = (utility) => ({ pattern: `${start}(${utility})${end}`, message })

/** [value] or the (--variable) shorthand. */
const anyValue = '(\\[.*\\]|\\(.*\\))'

const textSizes = 'display|h1|h2|h3|title|body|small|caption|hint|option|otp|wordmark'

// Utilities that take a color, and sometimes a width, position or image as well.
const colorUtility =
  '(bg|border(-(t|r|b|l|x|y|s|e|bs|be))?|divide(-[xy])?|ring(-offset)?|inset-ring|outline|fill|stroke|from|via|to|decoration|accent|caret)'

const names = [...namedColors].join('|')
// A hex value, a color function or a color name anywhere in the value. Names inside --variables do not count.
const colorInValue = `(#[0-9a-fA-F]{3,8}|${colorFunction}|(?<![a-zA-Z-])(${names})(?![a-zA-Z-]))`
// A variable is read as a color unless a type hint says it is something else.
const notColorHint = '(length|number|position|size|url|image|percentage):'

export const restrictedArbitraryClasses = [
  restrict(`text-${anyValue}`),
  restrict(`text-(${textSizes})/${anyValue}`),
  restrict(`(leading|font)-${anyValue}`),
  restrict(`rounded(-[a-z]{1,2})?-${anyValue}`),
  restrict(`((inset|drop|text)-)?shadow-${anyValue}`),
  // url(#id) points at an element, not at a color.
  restrict(`${colorUtility}-\\[(?!url\\().*${colorInValue}.*\\]`),
  restrict(`${colorUtility}-\\[(color:|var\\().*\\]`),
  restrict(`${colorUtility}-\\((?!${notColorHint}).*\\)`),
  // Arbitrary properties: [color:red].
  restrict(
    '\\[(color|background(-color)?|border(-[a-z]+)*-(color|radius)|fill|stroke|font(-size|-weight|-family)?|line-height|box-shadow|text-shadow):.*\\]',
  ),
]
