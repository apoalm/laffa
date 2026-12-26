import { AppError } from '@laffa/shared'
import { useState } from 'react'

/**
 * True once the answer to a write got lost, and from then on: the work may be done, and no later error says otherwise.
 * Only the very same thing may be sent again, so the fields have to stay as they were.
 */
export function useLostAnswer(error: Error | null): boolean {
  const [isLost, setIsLost] = useState(false)
  const code = error && (error instanceof AppError ? error.code : 'unknown')
  if (!isLost && (code === 'network' || code === 'unknown')) setIsLost(true)
  return isLost
}
