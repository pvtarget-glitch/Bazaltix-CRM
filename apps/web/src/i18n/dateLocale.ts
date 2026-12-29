import { ru, enUS } from 'date-fns/locale'
import type { Locale } from 'date-fns'

export function getDateLocale(lang: string): Locale {
  return lang === 'en' ? enUS : ru
}
