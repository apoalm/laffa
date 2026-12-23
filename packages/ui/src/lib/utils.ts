import { type ClassValue, clsx } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Without these, tailwind-merge reads a custom text size or shadow as a color
// and drops the wrong class. Keep in step with styles/globals.css.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        'display', 'h1', 'h2', 'h3', 'title', 'body', 'small', 'caption',
        'hint', 'option', 'otp', 'wordmark',
      ],
      shadow: ['sheet'],
      radius: ['dialog', 'tile'],
      animate: ['skeleton'],
      container: ['phone'],
    },
  },
})

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
