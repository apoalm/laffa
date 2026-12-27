export const COMPLAINT_TABS = ['open', 'done'] as const
export type ComplaintTab = (typeof COMPLAINT_TABS)[number]

/** As the reporter sees them. */
export const STATUS_LOOKS = { open: 'paused', resolved: 'open', rejected: 'closed' } as const
