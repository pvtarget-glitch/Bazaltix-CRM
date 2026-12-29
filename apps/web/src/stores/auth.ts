import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { authApi, mastersApi } from '@/api'
import router from '@/router'
import i18n from '@/i18n'

export const useAuthStore = defineStore('auth', () => {
  const master = ref<any>(null)
  const loading = ref(false)

  const isAuthenticated = computed(() => !!master.value)

  function setLanguage(lang: string) {
    if (lang && (lang === 'ru' || lang === 'en')) {
      i18n.global.locale.value = lang as 'ru' | 'en'
    }
  }

  async function login(email: string, password: string) {
    loading.value = true
    try {
      const data = await authApi.login({ email, password })
      localStorage.setItem('access_token', data.accessToken)
      // refresh token is stored in httpOnly cookie by the server
      master.value = data.master
      setLanguage(data.master.language)
      await router.push('/orders')
    } finally {
      loading.value = false
    }
  }

  async function register(organization: string, name: string, email: string, password: string) {
    loading.value = true
    try {
      const data = await authApi.register({ organization, name, email, password })
      localStorage.setItem('access_token', data.accessToken)
      master.value = data.master
      setLanguage(data.master.language)
      await router.push('/orders')
    } finally {
      loading.value = false
    }
  }

  async function fetchMe() {
    if (!localStorage.getItem('access_token')) return
    try {
      master.value = await mastersApi.getMe()
      setLanguage(master.value.language)
    } catch {
      logout()
    }
  }

  async function logout() {
    try {
      await authApi.logout()
    } catch {
      // ignore errors on logout
    }
    localStorage.removeItem('access_token')
    master.value = null
    window.location.replace("/login")
  }

  return { master, loading, isAuthenticated, login, register, fetchMe, logout }
})
