import { defineStore } from 'pinia'
import { ref } from 'vue'
import { servicesApi } from '@/api'
import type { Service } from '@/types'

export const useServicesStore = defineStore('services', () => {
  const services = ref<Service[]>([])
  const loading = ref(false)

  async function fetchServices() {
    loading.value = true
    try {
      services.value = await servicesApi.getServices()
    } finally {
      loading.value = false
    }
  }

  async function createService(data: Omit<Service, 'id' | 'masterId' | 'isActive'>) {
    const created = await servicesApi.createService(data)
    services.value.push(created)
    return created
  }

  async function updateService(id: string, data: Partial<Service>) {
    const updated = await servicesApi.updateService(id, data)
    const idx = services.value.findIndex(s => s.id === id)
    if (idx !== -1) services.value[idx] = updated
    return updated
  }

  async function removeService(id: string) {
    await servicesApi.deleteService(id)
    services.value = services.value.filter(s => s.id !== id)
  }

  return { services, loading, fetchServices, createService, updateService, removeService }
})
