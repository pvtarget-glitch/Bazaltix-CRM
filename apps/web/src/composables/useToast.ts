import { ref } from 'vue'
import type { ToastOptions } from '@/types'

interface Toast extends ToastOptions {
  id: number
}

const toasts = ref<Toast[]>([])
let nextId = 0

export function useToast() {
  function show(options: ToastOptions) {
    const id = nextId++
    const toast: Toast = { ...options, id, duration: options.duration ?? 3500 }
    toasts.value.push(toast)

    setTimeout(() => {
      remove(id)
    }, toast.duration)
  }

  function remove(id: number) {
    const idx = toasts.value.findIndex(t => t.id === id)
    if (idx !== -1) toasts.value.splice(idx, 1)
  }

  // Shortcuts
  const success = (message: string) => show({ type: 'success', message })
  const error   = (message: string) => show({ type: 'error', message, duration: 5000 })
  const info    = (message: string) => show({ type: 'info', message })
  const warning = (message: string) => show({ type: 'warning', message })

  return { toasts, show, remove, success, error, info, warning }
}
