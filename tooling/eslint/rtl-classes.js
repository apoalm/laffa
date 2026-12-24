// Physical-direction Tailwind classes break one of RTL/LTR. Logical ones work in both.

const message = 'Physical direction class "$0". Use a logical one (ms, me, ps, pe, start, end, text-start, rounded-s, border-e).'

/** @type {{ pattern: string; message: string }[]} */
export const restrictedPhysicalClasses = [
  {
    pattern: '^(.*:)?!?-?(m[lr]|p[lr]|left|right|scroll-[mp][lr]|rounded-(l|r|tl|tr|bl|br)|border-[lr])(-.*)?!?$',
    message,
  },
  { pattern: '^(.*:)?!?(text|float|clear)-(left|right)!?$', message },
]

/**
 * @param {string} className A single class, variants included.
 * @returns {boolean}
 */
export function isRestricted(className) {
  return restrictedPhysicalClasses.some(({ pattern }) => new RegExp(pattern).test(className))
}
