import { ref } from 'vue'

interface ConfirmOptions {
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
}

const visible = ref(false)
const options = ref<ConfirmOptions>({ title: '', message: '' })
let resolveFn: ((value: boolean) => void) | null = null

export function useConfirm() {
  function confirm(opts: ConfirmOptions): Promise<boolean> {
    options.value = opts
    visible.value = true

    return new Promise((resolve) => {
      resolveFn = resolve
    })
  }

  function accept() {
    visible.value = false
    resolveFn?.(true)
  }

  function cancel() {
    visible.value = false
    resolveFn?.(false)
  }

  return { visible, options, confirm, accept, cancel }
}
