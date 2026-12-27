import type { ReactNode } from 'react'

import { Box } from './box'
import { CallLink } from './call-link'

type PersonBoxProps = { role: string; name: string; call?: { phone: string; label: string } | null; children?: ReactNode }

/** Somebody whom an admin may have to call. */
export function PersonBox({ role, name, call, children }: PersonBoxProps) {
  return (
    <Box>
      <p className="text-hint font-semibold text-muted-foreground">{role}</p>
      <p className="font-extrabold wrap-anywhere">
        <bdi>{name}</bdi>
      </p>
      {children}
      {call && (
        <div className="mt-3 flex flex-wrap">
          <CallLink {...call} className="lg:bg-card" />
        </div>
      )}
    </Box>
  )
}
