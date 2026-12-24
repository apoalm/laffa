import type { SessionProfile } from './access'

export const LOGIN_STEPS = [
  'welcome',
  'phone',
  'password',
  'code',
  'profile',
  'forgot',
  'new-password',
] as const

export type LoginStep = (typeof LOGIN_STEPS)[number]

/** Returns the step to show, given the requested one and what the user already has. */
export function resolveLoginStep(
  requested: LoginStep,
  ctx: { phone: string | null; profile: SessionProfile | null },
): LoginStep {
  // Someone who left after the code but before the name always resumes there.
  if (ctx.profile?.status === 'incomplete') return 'profile'

  switch (requested) {
    case 'profile':
      return 'phone'
    case 'password':
    case 'code':
    case 'forgot':
      return ctx.phone ? requested : 'phone'
    case 'new-password':
      return ctx.profile ? requested : 'phone'
    default:
      return requested
  }
}
