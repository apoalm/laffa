import { type LaffaClient, openComplaint, openServiceComplaint, orderActionsQuery, serviceActionsQuery } from '@laffa/api'
import { COMPLAINT_KINDS, type ComplaintValues, complaintSchema, SERVICE_COMPLAINT_KINDS, type ServiceComplaintValues, serviceComplaintSchema } from '@laffa/shared'

export type ReportValues = ComplaintValues | ServiceComplaintValues
export type ReportKind = ReportValues['kind']

/** What a report can be about. Each has its own kinds, and its own words where the store or the craftsman is meant. */
export const REPORTS = {
  order: {
    kinds: COMPLAINT_KINDS as readonly ReportKind[],
    schema: complaintSchema,
    actionsKey: (client: LaffaClient, id: string) => orderActionsQuery(client, id).queryKey,
    send: (client: LaffaClient, id: string, values: ReportValues) => openComplaint(client, { orderId: id, ...(values as ComplaintValues) }),
    ask: 'complaint.ask',
    privacy: 'complaint.privacy',
  },
  service: {
    kinds: SERVICE_COMPLAINT_KINDS as readonly ReportKind[],
    schema: serviceComplaintSchema,
    actionsKey: (client: LaffaClient, id: string) => serviceActionsQuery(client, id).queryKey,
    send: (client: LaffaClient, id: string, values: ReportValues) => openServiceComplaint(client, { id, ...(values as ServiceComplaintValues) }),
    ask: 'complaint.craftAsk',
    privacy: 'complaint.craftPrivacy',
  },
} as const
export type ReportAbout = keyof typeof REPORTS

export const kindText = (about: ReportAbout, kind: ReportKind) => (about === 'service' && kind === 'quality' ? ('complaint.craftQuality' as const) : (`complaint.${kind}` as const))
