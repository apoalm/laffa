import { centerStoresQuery } from '@laffa/api'
import { nameIn } from '@laffa/shared'
import { getPublicClient, prefetchPage } from '@laffa/web-core/lib/public-client'
import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { z } from 'zod'

import { SectionPage } from '../../features/browse/section-page'
import { isCrafts, isShown, shopSectionsQuery } from '../../features/browse/use-town-shop'
import { pageTitle } from '../../lib/head'

/** Only what is on stands in the link. */
const flag = z.literal(true).optional().catch(undefined)

export const Route = createFileRoute('/_town/sections/$slug')({
  validateSearch: z.object({ top: flag, open: flag }),
  loader: async ({ context, params }) => {
    const client = getPublicClient(context.site.supabase())
    if (!context.place) return null
    const sections = shopSectionsQuery(client)
    await prefetchPage(context.queryClient, [sections, centerStoresQuery(client, context.place.centerId)])
    const known = context.queryClient.getQueryData(sections.queryKey)
    if (known?.some((one) => one.slug === params.slug && isCrafts(one))) throw redirect({ to: '/services' })
    const section = known?.find((one) => one.slug === params.slug && isShown(one))
    if (known && !section) throw notFound()
    return section ? { nameAr: section.nameAr, nameEn: section.nameEn } : null
  },
  head: ({ match, loaderData }) => {
    const { locale } = match.context.bootstrap
    return loaderData ? pageTitle(locale, () => nameIn(locale, loaderData)) : {}
  },
  component: Section,
})

function Section() {
  const { slug } = Route.useParams()
  const navigate = Route.useNavigate()
  return <SectionPage slug={slug} filters={Route.useSearch()} onFilter={(search) => void navigate({ search, replace: true, resetScroll: false })} />
}
