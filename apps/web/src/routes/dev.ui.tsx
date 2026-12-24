import { createFileRoute, lazyRouteComponent, notFound } from '@tanstack/react-router'

/** Every component in every state, for comparing with the design. Development only. */
export const Route = createFileRoute('/dev/ui')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  component: import.meta.env.DEV ? lazyRouteComponent(() => import('../features/dev/ui-gallery'), 'UiGallery') : undefined,
})
