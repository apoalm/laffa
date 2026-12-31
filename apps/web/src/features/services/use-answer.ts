import { approveServiceQuote, cancelService, declineServiceQuote, MY_ORDERS_KEY, type MyService, myOrderQuery } from '@laffa/api'
import { AppError, type AppErrorCode, type ServiceStatus } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

export type Question = 'yes' | 'no' | 'cancel'
type Quote = NonNullable<MyService['quote']>

/** Where the request is once each of them has worked, also if nobody heard of it. */
const DONE: Record<Question, readonly ServiceStatus[]> = { yes: ['approved', 'completed'], no: ['rejected_after_quote'], cancel: ['cancelled'] }
const OPEN: Record<Question, readonly ServiceStatus[]> = { yes: ['quoted'], no: ['quoted'], cancel: ['pending', 'accepted'] }

/**
 * What the customer says to a price, or to the whole request. Every question is about what was on the screen when they
 * pressed the button: a price that came in the meantime is another question.
 */
export function useAnswer(service: MyService) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const { id, status, quote } = service
  const [asked, setAsked] = useState<{ question: Question; seen: Quote | null } | null>(null)
  /** The price changed under a question, which was closed for it. */
  const [isReplaced, setIsReplaced] = useState(false)
  /** Where the request was after the last answer. What went wrong then is old news once it goes on. */
  const [foundStatus, setFoundStatus] = useState<ServiceStatus | null>(null)

  const answer = useMutation({
    mutationFn: ({ question, at }: { question: Question; at: string }) =>
      question === 'cancel' ? cancelService(client, id) : question === 'yes' ? approveServiceQuote(client, id, at) : declineServiceQuote(client, id, at),
    onSuccess: (_, { question }) => void (question === 'cancel' && toast.success(t('service.cancelled'))),
    // Also after a failure: the craftsman or an admin may have been faster. The question stays until the page shows what became of it.
    async onSettled() {
      await queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
      const found = queryClient.getQueryData(myOrderQuery(client, id).queryKey)
      setFoundStatus(found?.kind === 'service' ? found.status : null)
    },
  })
  const code: AppErrorCode | null = !answer.isError || answer.isPending ? null : answer.error instanceof AppError ? answer.error.code : 'unknown'
  const failure = code === null || code === 'service_quote_changed' || DONE[answer.variables!.question].includes(status) ? null : code

  const isAboutPrice = asked !== null && asked.question !== 'cancel'
  const isOtherQuote = isAboutPrice && quote !== null && asked.seen?.at !== quote.at
  // Another price for the same work can be agreed to right here. Other work has to be read first, and so has a price before a no.
  const isSameWork = asked?.seen?.work === quote?.work
  const before = isOtherQuote && asked.question === 'yes' && asked.seen && isSameWork && asked.seen.cents !== quote.cents ? asked.seen.cents : null
  const mustClose = asked !== null && (!OPEN[asked.question].includes(status) || (isOtherQuote && before === null))
  useEffect(() => {
    if (!mustClose) return
    setIsReplaced(isOtherQuote && status === 'quoted')
    setAsked(null)
    // Only when it becomes true.
  }, [mustClose])

  return {
    /** What is being asked, if it still makes sense. */
    question: mustClose ? null : (asked?.question ?? null),
    /** The price that they were about to agree to, if it is another one by now. */
    beforeCents: before,
    ask(question: Question) {
      answer.reset()
      setIsReplaced(false)
      setAsked({ question, seen: quote })
    },
    close: () => setAsked(null),
    confirm() {
      if (!asked) return
      setAsked({ ...asked, seen: quote })
      answer.mutate({ question: asked.question, at: quote?.at ?? '' })
    },
    isPending: answer.isPending,
    /** Inside the question, which can be answered again. */
    failure: asked && !mustClose ? failure : null,
    /** On the page, for as long as nothing else has happened. */
    problem: asked && !mustClose ? null : isReplaced && status === 'quoted' ? ('service_quote_changed' as const) : foundStatus === status ? failure : null,
  }
}

export type Answer = ReturnType<typeof useAnswer>
