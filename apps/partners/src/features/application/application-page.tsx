import { myApplicationQuery, placesQuery, sectionsQuery, tradesQuery } from '@laffa/api'
import type { PartnerRole, SessionProfile } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { PageHeader } from '@laffa/ui/components/page-header'
import { refreshSession } from '@laffa/web-core/auth/session'
import { useSignOut } from '@laffa/web-core/auth/use-sign-out'
import { LanguageButton } from '@laffa/web-core/components/language-button'
import { Page } from '@laffa/web-core/components/page'
import { SupportButton } from '@laffa/web-core/components/support-button'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQueries, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { ReviewPage } from '../review-page'
import { clearDraft } from './application-draft'
import { ApplicationForm } from './application-form'
import { WrongRole } from './wrong-role'

function ApplicationFrame({ role, children }: { role: PartnerRole; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <Page className="gap-3 pb-0">
      <PageHeader
        title={t(role === 'merchant' ? 'application.titleStore' : 'application.title')}
        subtitle={t('application.subtitle')}
        backLabel={t('common.back')}
        end={<LanguageButton />}
      />
      {children}
    </Page>
  )
}

type ApplicationPageProps = { profile: SessionProfile; supportPhone: string | null }

/** For a partner who may not work yet: the form, or the page that says to wait for an answer. */
export function ApplicationPage({ profile, supportPhone }: ApplicationPageProps) {
  const { t } = useTranslation()
  const client = useSupabase()
  const signOut = useSignOut({ goHome: true })
  const role = profile.role as PartnerRole
  const [application, places, sections, trades] = useQueries({
    queries: [myApplicationQuery(client, profile.id), placesQuery(client), sectionsQuery(client), tradesQuery(client)],
  })

  // An active account has no application to read any more, so an answer that is gone means an approval. It must
  // not look like somebody who never sent anything.
  const [hasWaited, setHasWaited] = useState(false)
  if (application.data?.isWaiting && !hasWaited) setHasWaited(true)
  const isApproved = hasWaited && application.data === null
  const queryClient = useQueryClient()
  const router = useRouter()
  useEffect(() => {
    if (isApproved) void refreshSession(queryClient).then(() => router.invalidate())
  }, [isApproved, queryClient, router])
  if (application.data?.isWaiting || isApproved) return <ReviewPage />

  const queries = [application, places, sections, trades]
  // A refresh that fails behind the form changes nothing: it would take the form away, and stop its uploads.
  const failed = queries.find((query) => query.isError && query.data === undefined)
  if (failed) {
    const retry = () => void Promise.all(queries.filter((query) => query.isError).map((query) => query.refetch()))
    return (
      <ApplicationFrame role={role}>
        <LoadFailed error={failed.error} isRetrying={queries.some((query) => query.isFetching)} onRetry={retry} />
      </ApplicationFrame>
    )
  }
  if (application.data === undefined || !places.data || !sections.data || !trades.data) return <ApplicationSkeleton role={role} />

  const sent = application.data
  return (
    <ApplicationFrame role={role}>
      <ApplicationForm
        key={role}
        userId={profile.id}
        role={role}
        sent={sent}
        choices={{ places: places.data, sections: sections.data, trades: trades.data }}
        supportPhone={supportPhone}
      >
        <div className="flex flex-col gap-1">
          {!sent && <WrongRole userId={profile.id} role={role} />}
          {sent && <SupportButton phone={supportPhone} variant="secondary" />}
          <Button
            type="button"
            variant="ghost"
            block
            loading={signOut.isPending}
            onClick={() => {
              clearDraft(profile.id)
              signOut.mutate()
            }}
          >
            {t('account.signOut')}
          </Button>
        </div>
      </ApplicationForm>
    </ApplicationFrame>
  )
}

export function ApplicationSkeleton({ role = 'driver' }: { role?: PartnerRole }) {
  return (
    <ApplicationFrame role={role}>
      <Loading />
    </ApplicationFrame>
  )
}
