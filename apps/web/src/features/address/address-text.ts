import type { Address } from '@laffa/api'
import { type Locale, nameIn } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

const LOCALES: readonly Locale[] = ['ar', 'en']
export const LABELS = ['home', 'work'] as const
export type LabelKind = (typeof LABELS)[number] | 'other'

/** An address is saved with the word its owner saw. In the other language it reads as the same thing. */
export function useLabelKind() {
  const { i18n } = useTranslation()
  return (label: string): LabelKind =>
    LABELS.find((kind) => LOCALES.some((locale) => i18n.getFixedT(locale)(`address.${kind}`) === label)) ?? 'other'
}

export function useAddressText() {
  const { t } = useTranslation()
  const locale = useLocale()
  const kindOf = useLabelKind()
  return {
    labelOf(label: string) {
      const kind = kindOf(label)
      return kind === 'other' ? label : t(`address.${kind}`)
    },
    zoneOf: ({ zone }: Pick<Address, 'zone'>) => zone && nameIn(locale, zone),
    /** What the customer wrote about the way there. */
    streetOf: ({ street, landmark, floor }: Pick<Address, 'street' | 'landmark' | 'floor'>) =>
      [street, landmark, floor].filter(Boolean).join(locale === 'ar' ? '، ' : ', '),
  }
}
