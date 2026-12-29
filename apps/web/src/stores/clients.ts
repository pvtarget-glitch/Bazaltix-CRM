import { defineStore } from 'pinia'
import { ref } from 'vue'
import api from '@/api'
import type { Client } from '@/types'

export const useClientsStore = defineStore('clients', () => {
  const clients = ref<Client[]>([])
  const selected = ref<Client | null>(null)
  const loading = ref(false)

  async function fetchClients() {
    loading.value = true
    try {
      clients.value = (await api.get('/clients')).data
    } finally {
      loading.value = false
    }
  }

  async function fetchClient(id: string) {
    selected.value = (await api.get(`/clients/${id}`)).data
    return selected.value
  }

  async function updateNotes(id: string, notes: string) {
    const updated = (await api.patch(`/clients/${id}/notes`, { notes })).data
    const idx = clients.value.findIndex(c => c.id === id)
    if (idx !== -1) clients.value[idx] = updated
    if (selected.value?.id === id) selected.value = updated
  }

  return { clients, selected, loading, fetchClients, fetchClient, updateNotes }
})
