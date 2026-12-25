import { createFileRoute } from '@tanstack/react-router'

import { CategoriesPage } from '../../../features/merchant/items/categories-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/merchant/categories')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('merchant.categories.title')),
  component: CategoriesPage,
})
