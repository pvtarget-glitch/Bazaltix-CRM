// stores/calendar.ts
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  startOfMonth, endOfMonth, format, parseISO,
  startOfDay, endOfDay,
} from 'date-fns'
import { slotsApi } from '@/api'

export interface Slot {
  id: string
  startsAt: string
  endsAt: string
  status: 'free' | 'booked' | 'blocked'
  service?: { id: string; name: string; durationMinutes: number; price: number }
  booking?: any
  note?: string
}

export const useCalendarStore = defineStore('calendar', () => {
  const currentMonth = ref(new Date())
  const selectedDate = ref<Date>(new Date())
  const slots = ref<Slot[]>([])
  const loading = ref(false)

  // Slots grouped by date string "2025-02-13"
  const slotsByDate = computed(() => {
    const map: Record<string, Slot[]> = {}
    for (const slot of slots.value) {
      const key = slot.startsAt.substring(0, 10)
      if (!map[key]) map[key] = []
      map[key].push(slot)
    }
    return map
  })

  const selectedDateSlots = computed(() => {
    const key = format(selectedDate.value, 'yyyy-MM-dd')
    return (slotsByDate.value[key] || []).sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
    )
  })

  // Dot status per day for calendar
  const dayStatus = computed(() => {
    const result: Record<string, 'free' | 'partial' | 'full'> = {}
    for (const [date, daySlots] of Object.entries(slotsByDate.value)) {
      const freeCount = daySlots.filter(s => s.status === 'free').length
      const bookedCount = daySlots.filter(s => s.status === 'booked').length
      if (freeCount === 0 && bookedCount > 0) result[date] = 'full'
      else if (bookedCount > 0) result[date] = 'partial'
      else if (freeCount > 0) result[date] = 'free'
    }
    return result
  })

  async function fetchMonth(date = currentMonth.value) {
    loading.value = true
    try {
      const from = format(startOfMonth(date), 'yyyy-MM-dd')
      const to = format(endOfMonth(date), 'yyyy-MM-dd')
      slots.value = await slotsApi.getSlots({ from, to })
    } finally {
      loading.value = false
    }
  }

  async function addSlot(data: { startsAt: string; durationMinutes?: number; serviceId?: string; note?: string }) {
    const slot = await slotsApi.createSlot(data)
    slots.value.push(slot)
    return slot
  }

  async function deleteSlot(id: string) {
    await slotsApi.deleteSlot(id)
    slots.value = slots.value.filter(s => s.id !== id)
  }

  async function applyTemplate() {
    const result = await slotsApi.applyTemplate()
    await fetchMonth()
    return result
  }

  function selectDate(date: Date) {
    selectedDate.value = date
  }

  function goToToday() {
    const today = new Date()
    currentMonth.value = today
    selectedDate.value = today
    fetchMonth(today)
  }

  function prevMonth() {
    const d = new Date(currentMonth.value)
    d.setMonth(d.getMonth() - 1)
    currentMonth.value = d
    fetchMonth(d)
  }

  function nextMonth() {
    const d = new Date(currentMonth.value)
    d.setMonth(d.getMonth() + 1)
    currentMonth.value = d
    fetchMonth(d)
  }

  return {
    currentMonth, selectedDate, slots, loading,
    slotsByDate, selectedDateSlots, dayStatus,
    fetchMonth, addSlot, deleteSlot, applyTemplate,
    selectDate, goToToday, prevMonth, nextMonth,
  }
})
