import { ChoiceCards } from '@laffa/ui/components/choice-cards'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { useWhen } from '@laffa/web-core/lib/use-when'
import { Calendar, type LucideIcon, Zap } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { GroupName, StepError, StepPanel, type StepProps } from './step-parts'

const Icon = ({ of: Shape }: { of: LucideIcon }) => (
  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
    <Shape aria-hidden className="size-5" />
  </span>
)
const Hint = ({ children }: { children: string }) => <span className="text-small text-muted-foreground">{children}</span>

/** Now, or a part of one of the next days. */
export function TimeStep({ form, isAsked, isMoved }: StepProps & { isMoved: boolean }) {
  const { t } = useTranslation()
  const when = useWhen()
  const titleId = useId()
  const { text, now, days, periods, isTimeOver } = form
  return (
    <StepPanel title={t('services.time.title')} titleId={titleId} isMoved={isMoved}>
      <ChoiceCards
        labelledBy={titleId}
        tone="purple"
        className="lg:grid lg:grid-cols-2 lg:gap-3"
        value={text.timing}
        onChange={(timing) => form.change({ timing })}
        options={[
          { value: 'now', label: t('craft.now'), icon: <Icon of={Zap} />, children: <Hint>{t('services.time.nowHint')}</Hint> },
          { value: 'scheduled', label: t('services.time.scheduled'), icon: <Icon of={Calendar} />, children: <Hint>{t('services.time.scheduledHint')}</Hint> },
        ]}
      />
      {isAsked && <StepError code={form.problemOf('timing')} />}
      {text.timing === 'scheduled' && (
        <>
          <GroupName>{t('services.time.day')}</GroupName>
          <ChoiceRow
            look="chips"
            tone="purple"
            label={t('services.time.day')}
            value={text.day}
            onChange={form.changeDay}
            options={days.map((day) => ({ value: day, label: when.chip(day, now) }))}
            className="flex-wrap"
          />
          {isTimeOver ? <StepError code="time_passed" /> : isAsked && <StepError code={form.problemOf('day')} />}
          {text.day !== null && (
            <>
              <GroupName>{t('services.time.period')}</GroupName>
              <ChoiceRow
                look="segmented"
                label={t('services.time.period')}
                value={text.period}
                onChange={form.changePeriod}
                options={periods.map((period) => ({ value: period, label: t(`craft.period.${period}`), hint: t(`craft.hours.${period}`) }))}
              />
            </>
          )}
          {isAsked && !isTimeOver && <StepError code={form.problemOf('period')} />}
        </>
      )}
    </StepPanel>
  )
}
