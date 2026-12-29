import { defineStore } from 'pinia'
import { ref } from 'vue'
import { scheduleApi } from '@/api'
import type { ScheduleTemplate } from '@/types'

export const useScheduleStore = defineStore('schedule', () => {
  const templates = ref<ScheduleTemplate[]>([])
  const loading = ref(false)
  const applying = ref(false)

  // Default empty week (Mon-Sun)
  const defaultTemplates: ScheduleTemplate[] = Array.from({ length: 7 }, (_, i) => ({
    id: '',
    dayOfWeek: i,
    startTime: '09:00',
    endTime: '18:00',
    slotDurationMinutes: 60,
    isActive: i < 5, // Mon-Fri active by default
  }))

  async function fetchTemplates() {
    loading.value = true
    try {
      const data = await scheduleApi.getTemplates()
      // Merge with defaults so all 7 days are always present
      templates.value = defaultTemplates.map(def => {
        const existing = data.find((t: ScheduleTemplate) => t.dayOfWeek === def.dayOfWeek)
        return existing ?? def
      })
    } finally {
      loading.value = false
    }
  }

  async function saveTemplates() {
    loading.value = true
    try {
      const saved = await scheduleApi.upsertTemplates(templates.value)
      templates.value = saved
    } finally {
      loading.value = false
    }
  }

  async function applyAndGenerate(days = 30) {
    applying.value = true
    try {
      return await scheduleApi.applyAndGenerate(days)
    } finally {
      applying.value = false
    }
  }

  return { templates, loading, applying, fetchTemplates, saveTemplates, applyAndGenerate }
})
