import { createFileRoute } from '@tanstack/react-router'

import { BannerDetail } from '../../../features/admin/banners/banner-form'

export const Route = createFileRoute('/_app/admin/banners/$bannerId')({ component: OneBanner })

function OneBanner() {
  const { bannerId } = Route.useParams()
  return <BannerDetail key={bannerId} id={bannerId} />
}
