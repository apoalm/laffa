// Messages can hold phone numbers or ids, so the log gets names, codes and stack frames only.

/** The errors along the cause chain, such as "AppError unknown < PostgrestError PGRST116". */
export function errorCodes(error: unknown): string {
  const parts: string[] = []
  let current = error
  for (let depth = 0; depth < 4 && typeof current === 'object' && current !== null; depth++) {
    const { name, code, status, cause } = current as Record<string, unknown>
    parts.push([name, code, status].filter(Boolean).join(' ') || 'object')
    current = cause
  }
  return parts.join(' < ') || (error === null ? 'null' : typeof error)
}

export function stackFrames(error: unknown): string {
  if (!(error instanceof Error) || !error.stack) return ''
  // The stack starts with the message, which may have lines that look like frames.
  const end = error.stack.indexOf(error.message) + error.message.length
  return error.stack
    .slice(end)
    .split('\n')
    .filter((line) => /^\s+at /.test(line))
    .join('\n')
}
