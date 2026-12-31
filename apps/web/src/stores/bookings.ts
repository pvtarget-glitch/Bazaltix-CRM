import { accessToken } from '@/api/tokens'
// stores/bookings.ts
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { io, Socket } from 'socket.io-client'
import { bookingsApi } from '@/api'
import { useAuthStore } from './auth'

export interface Booking {
  id: string
  status: 'pending' | 'confirmed' | 'cancelled_by_client' | 'cancelled_by_master' | 'completed'
  client: { id: string; firstName: string; lastName?: string; username?: string }
  slot: {
    id: string; startsAt: string; endsAt: string
    service?: { name: string; price: number; durationMinutes: number }
  }
  clientNote?: string
  createdAt: string
}

export const useBookingsStore = defineStore('bookings', () => {
  const bookings = ref<Booking[]>([])
  const loading = ref(false)
  let socket: Socket | null = null

  const pending = computed(() => bookings.value.filter(b => b.status === 'pending'))
  const confirmed = computed(() => bookings.value.filter(b => b.status === 'confirmed'))

  async function fetchBookings(params?: { status?: string; from?: string; to?: string }) {
    loading.value = true
    try {
      bookings.value = await bookingsApi.getBookings(params)
    } finally {
      loading.value = false
    }
  }

  async function confirm(id: string) {
    const updated = await bookingsApi.confirm(id)
    updateLocal(updated)
    return updated
  }

  async function cancel(id: string, reason?: string) {
    const updated = await bookingsApi.cancel(id, reason)
    bookings.value = bookings.value.filter(item => item.id !== id)
    return updated
  }

  // ── WebSocket: real-time new bookings ──────────────────────────────────────
  function connectSocket() {
    const auth = useAuthStore()
    if (!auth.master) return

    socket = io(`${import.meta.env.VITE_WS_URL || ''}/events`, {
      auth: cb => cb({ token: accessToken() }),
    })

    socket.on('new_booking', (data: any) => {
      // Re-fetch to get full booking object
      fetchBookings()
      // Could also show a toast notification here
    })
  }

  function disconnectSocket() {
    socket?.disconnect()
    socket = null
  }

  function updateLocal(updated: Booking) {
    const idx = bookings.value.findIndex(b => b.id === updated.id)
    if (idx !== -1) bookings.value[idx] = updated
  }

  return {
    bookings, loading, pending, confirmed,
    fetchBookings, confirm, cancel,
    connectSocket, disconnectSocket,
  }
})
