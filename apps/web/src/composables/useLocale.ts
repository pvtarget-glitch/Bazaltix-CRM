import { useI18n } from 'vue-i18n'
import { watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { authApi } from '@/api'

export function useLocale() {
  const { locale } = useI18n()
  const auth = useAuthStore()

  // Initialize locale from master's preference
  if (auth.master?.language) {
    locale.value = auth.master.language as 'ru' | 'en'
  }

  // Save locale changes to backend
  async function setLocale(lang: 'ru' | 'en') {
    locale.value = lang
    try {
      await authApi.updateProfile({ language: lang })
      if (auth.master) {
        auth.master.language = lang
      }
    } catch (error) {
      console.error('Failed to save language preference:', error)
    }
  }

  return {
    locale,
    setLocale,
  }
}
