import { createI18n, type Locale } from '@laffa/shared'

import ar from '../i18n/ar.json'
import en from '../i18n/en.json'

export const createAppI18n = (locale: Locale) => createI18n(locale, { ar, en })
