import { getAccessDecision, type SessionProfile } from '@laffa/shared'
import { isAccountUnknown } from '@laffa/web-core/lib/bootstrap'
import { getRouteApi } from '@tanstack/react-router'

const root = getRouteApi('__root__')

/** Who may order here. An account that is not finished, or not of a customer, counts as a guest: the sign-in page sorts it out. */
export function useCustomer(): { customer: SessionProfile | null; isUnknown: boolean } {
  const bootstrap = root.useRouteContext({ select: (context) => context.bootstrap })
  const isCustomer = getAccessDecision('customer', bootstrap.profile) === 'ok'
  return { customer: isCustomer ? bootstrap.profile : null, isUnknown: isAccountUnknown(bootstrap) }
}
