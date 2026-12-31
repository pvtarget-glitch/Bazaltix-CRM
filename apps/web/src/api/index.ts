import { accessToken, hubTab, endHubSession } from '@/api/tokens'
import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true, // send cookies with every request
})

// Inject JWT token
api.interceptors.request.use((config) => {
  const token = accessToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Silent refresh on 401
let isRefreshing = false
let failedQueue: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = []

function processQueue(error: any, token: string | null = null) {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) reject(error)
    else resolve(token)
  })
  failedQueue = []
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const originalRequest = error.config
    if (error.response?.status === 401 && !originalRequest.url.startsWith('/auth/') && !originalRequest._retry) {
      if (hubTab()) {
        endHubSession()
        return Promise.reject(error)
      }
      if (isRefreshing) {
        // Queue requests while refreshing
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`
          return api.request(originalRequest)
        })
      }

      originalRequest._retry = true
      isRefreshing = true

      try {
        // Cookie is sent automatically thanks to withCredentials
        const { data } = await axios.post(
          `${import.meta.env.VITE_API_URL || '/api'}/auth/refresh`,
          {},
          { withCredentials: true },
        )
        localStorage.setItem('access_token', data.accessToken)
        originalRequest.headers.Authorization = `Bearer ${data.accessToken}`
        processQueue(null, data.accessToken)
        return api.request(originalRequest)
      } catch (refreshError) {
        processQueue(refreshError, null)
        localStorage.removeItem('access_token')
        window.location.href = '/login'
        return Promise.reject(refreshError)
      } finally {
        isRefreshing = false
      }
    }
    return Promise.reject(error)
  }
)

// ── Auth ──────────────────────────────────────────────────────────────────────
export type Registration = {
  organization: string; name: string; email: string; password: string; language: string
  service?: { name: string; price: number; durationMinutes: number }
}
export const authApi = {
  setup: () => api.get<{firstRun:boolean; registrationOpen:boolean}>('/auth/setup').then(r=>r.data),
  register: (data: Registration) =>
    api.post('/auth/register', data).then(r => r.data),

  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data).then(r => r.data),

  logout: () =>
    api.post('/auth/logout').then(r => r.data),

  updateProfile: (data: { language?: string; name?: string; phone?: string; description?: string }) =>
    api.patch('/masters/me', data).then(r => r.data),
}

// ── Masters ───────────────────────────────────────────────────────────────────
export const mastersApi = {
  changePassword: (currentPassword: string, newPassword: string) =>
    api.patch('/masters/me/password', { currentPassword, newPassword }),
  getMe: () => api.get('/masters/me').then(r => r.data),
  updateMe: (data: any) => api.patch('/masters/me', data).then(r => r.data),
  getStats: () => api.get('/masters/me/stats').then(r => r.data),
}

// ── Slots ─────────────────────────────────────────────────────────────────────
export const slotsApi = {
  getSlots: (params: { from?: string; to?: string; status?: string }) =>
    api.get('/slots', { params }).then(r => r.data),

  createSlot: (data: { startsAt: string; durationMinutes?: number; serviceId?: string; note?: string }) =>
    api.post('/slots', data).then(r => r.data),

  createBulk: (data: { startTimes: string[]; durationMinutes?: number; serviceId?: string }) =>
    api.post('/slots/bulk', data).then(r => r.data),

  applyTemplate: (days?: number) =>
    api.post('/slots/apply-template', {}, { params: { days } }).then(r => r.data),

  blockRange: (data: { from: string; to: string }) =>
    api.post('/slots/block', data).then(r => r.data),

  updateStatus: (id: string, status: string) =>
    api.patch(`/slots/${id}/status`, { status }).then(r => r.data),

  deleteSlot: (id: string) =>
    api.delete(`/slots/${id}`).then(r => r.data),
}

// ── Bookings ──────────────────────────────────────────────────────────────────
export const bookingsApi = {
  getBookings: (params?: { status?: string; from?: string; to?: string }) =>
    api.get('/bookings', { params }).then(r => r.data),

  confirm: (id: string) =>
    api.patch(`/bookings/${id}/confirm`).then(r => r.data),

  cancel: (id: string, reason?: string) =>
    api.patch(`/bookings/${id}/cancel`, { reason }).then(r => r.data),
}

// ── Services ──────────────────────────────────────────────────────────────────
export const servicesApi = {
  getServices: () => api.get('/services').then(r => r.data),

  createService: (data: { name: string; durationMinutes: number; price: number; description?: string; color?: string }) =>
    api.post('/services', data).then(r => r.data),

  updateService: (id: string, data: any) =>
    api.patch(`/services/${id}`, data).then(r => r.data),

  deleteService: (id: string) =>
    api.delete(`/services/${id}`).then(r => r.data),
}

// ── Schedule templates ────────────────────────────────────────────────────────
export const scheduleApi = {
  getTemplates: () => api.get('/schedule/templates').then(r => r.data),

  upsertTemplates: (templates: any[]) =>
    api.put('/schedule/templates', { templates }).then(r => r.data),

  applyAndGenerate: (days?: number) =>
    api.post('/schedule/apply', {}, { params: { days } }).then(r => r.data),
}

// ── Bot ───────────────────────────────────────────────────────────────────────
export type BotStatus = { configured:boolean; isRunning:boolean; username:string|null }
export type CmsStatus = {
  link:{assignee:string; since:string; lastCheck:string|null}|null
  members:{id:string; name:string}[]
  imported:number
}
export const cmsStatus = () => api.get<CmsStatus>('/cms',{timeout:10000}).then(r=>r.data)

export const botApi = {
  getStatus: () => api.get<BotStatus>('/bot/status',{timeout:10000}).then(r => r.data),
  connect: (token: string) => api.post('/bot/connect', { token }).then(r => r.data),
  disconnect: () => api.post('/bot/disconnect').then(r => r.data),
}

export default api
