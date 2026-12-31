import { createFileRoute } from '@tanstack/react-router'

import { CraftsmanReviewsPage } from '../../../features/craftsman/reviews-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/craftsman/reviews')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('reviews.title')),
  component: CraftsmanReviewsPage,
})
