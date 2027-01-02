import { workerResponse } from '@laffa/web-core/push/files'
import { createFileRoute } from '@tanstack/react-router'

/** The service worker that shows notifications. */
export const Route = createFileRoute('/sw.js')({ server: { handlers: { GET: () => workerResponse() } } })
