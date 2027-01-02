import { type RewardRule, REWARDS_KEY, saveRule } from '@laffa/api'
import { REWARD_KINDS } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { Switch } from '@laffa/ui/components/switch'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { CalendarCheck, type LucideIcon, Trophy, UserPlus } from 'lucide-react'
import { useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Labelled, SwitchRow } from '../../dashboard/form-parts'
import { FormSheet } from '../../dashboard/form-sheet'
import { useChange } from '../../dashboard/use-change'
import { RuleFields, type RuleValues, useRuleForm } from './rule-form'

const ICONS: Record<RewardRule['kind'], LucideIcon> = { monthly_orders: CalendarCheck, lifetime_orders: Trophy, referral: UserPlus }

/** A rule with a form of its own, so a mistake in one does not stop the others. */
export function RuleCard({ rule, now }: { rule: RewardRule; now: number }) {
  const { t } = useTranslation()
  const client = useSupabase()
  const form = useRuleForm(rule)
  const isActive = useWatch({ control: form.control, name: 'isActive' })
  const { mutate, isPending } = useChange(REWARDS_KEY, async (values: RuleValues) => {
    await saveRule(client, { id: rule.id, values })
    // What is stored is no longer a change, so the form follows what is read next.
    form.reset(form.getValues(), { keepDirtyValues: false, keepFieldsRef: true })
  })
  const submit = form.handleSubmit((values) => mutate(values, { onSuccess: () => toast.success(t('common.saved')) }))
  const Icon = ICONS[rule.kind]
  const title = t(`admin.rewards.${rule.kind}.title`)
  return (
    <form
      aria-label={title}
      method="post"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!isPending) void submit(event)
      }}
    >
      <Card className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy-600">
            <Icon aria-hidden className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-title font-extrabold">{title}</h2>
            <p className="text-hint text-muted-foreground">{t(`admin.rewards.${rule.kind}.hint`)}</p>
          </div>
          <Switch checked={isActive} onCheckedChange={(next) => form.setValue('isActive', next, { shouldDirty: true })} label={t('admin.rewards.active')} />
        </div>
        <RuleFields form={form} hasStart={Date.parse(rule.starts_at) > now} />
        <Button type="submit" variant="secondary" block loading={isPending}>
          {t('common.save')}
        </Button>
      </Card>
    </form>
  )
}

/** Another rule of the same three kinds. */
export function NewRuleSheet({ onClose }: { onClose(): void }) {
  const { t } = useTranslation()
  const client = useSupabase()
  const form = useRuleForm()
  const [kind, isActive] = useWatch({ control: form.control, name: ['kind', 'isActive'] })
  const save = useChange(REWARDS_KEY, (values: RuleValues) => saveRule(client, { values }), { quiet: true })
  const submit = form.handleSubmit((values) =>
    save.mutate(values, {
      onSuccess() {
        toast.success(t('common.saved'))
        onClose()
      },
    }),
  )
  return (
    <FormSheet
      title={t('admin.rewards.new')}
      submitLabel={t('common.save')}
      pending={save.isPending}
      error={save.error}
      isDirty={form.formState.isDirty}
      onSubmit={(event) => void submit(event)}
      onClose={onClose}
    >
      <p className="text-small text-muted-foreground">{t('admin.rewards.newHint')}</p>
      <Labelled label={t('admin.rewards.kind')} hint={t(`admin.rewards.${kind}.hint`)}>
        <ChoiceRow
          look="chips"
          className="flex-wrap"
          label={t('admin.rewards.kind')}
          value={kind}
          options={REWARD_KINDS.map((value) => ({ value, label: t(`admin.rewards.${value}.title`) }))}
          onChange={(next) => form.setValue('kind', next, { shouldDirty: true })}
        />
      </Labelled>
      <RuleFields form={form} hasStart />
      <SwitchRow label={t('admin.rewards.active')} checked={isActive} onChange={(next) => form.setValue('isActive', next)} />
    </FormSheet>
  )
}
