<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="visible" class="overlay" @click.self="cancel()">
        <div class="dialog">
          <div class="dialog-title">{{ options.title }}</div>
          <div class="dialog-message">{{ options.message }}</div>
          <div class="dialog-actions">
            <button class="btn-cancel" @click="cancel()">
              {{ options.cancelText ?? 'Отмена' }}
            </button>
            <button
              class="btn-confirm"
              :class="{ danger: options.danger }"
              @click="accept()"
            >
              {{ options.confirmText ?? 'Подтвердить' }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { useConfirm } from '@/composables/useConfirm'
const { visible, options, accept, cancel } = useConfirm()
</script>

<style scoped>
.overlay {
  position: fixed; inset: 0;
  background: rgba(0,0,0,0.6);
  backdrop-filter: blur(6px);
  display: flex; align-items: center; justify-content: center;
  z-index: 1000;
}
.dialog {
  background: var(--surface);
  border: 1px solid rgba(var(--overlay),0.1);
  border-radius: 16px;
  padding: 28px;
  width: 380px;
  max-width: 90vw;
  box-shadow: 0 20px 60px rgba(0,0,0,0.5);
}
.dialog-title   { font-size: 17px; font-weight: 600; margin-bottom: 8px; }
.dialog-message { font-size: 14px; color: var(--muted); line-height: 1.5; margin-bottom: 24px; }
.dialog-actions { display: flex; gap: 10px; justify-content: flex-end; }

.btn-cancel {
  padding: 9px 18px; border-radius: 10px;
  background: transparent; border: 1px solid rgba(var(--overlay),0.1);
  color: var(--light); font-size: 13px; cursor: pointer;
  font-family: system-ui, sans-serif; transition: all 0.15s;
}
.btn-cancel:hover { background: rgba(var(--overlay),0.05); }

.btn-confirm {
  padding: 9px 18px; border-radius: 10px;
  background:var(--accent);
  border: none; color: white; font-size: 13px; font-weight: 500;
  cursor: pointer; font-family: system-ui, sans-serif; transition: all 0.2s;
}
.btn-confirm:hover { transform: translateY(-1px); box-shadow: 0 4px 16px rgba(124,106,255,0.4); }
.btn-confirm.danger { background: linear-gradient(135deg, var(--red), var(--red)); }
.btn-confirm.danger:hover { box-shadow: 0 4px 16px rgba(248,113,113,0.4); }

.modal-enter-active, .modal-leave-active { transition: opacity 0.2s; }
.modal-enter-from, .modal-leave-to { opacity: 0; }

/* Mobile Responsive */
@media (max-width: 768px) {
  .overlay {
    padding: 20px;
  }

  .dialog {
    width: 100%;
    max-width: 400px;
    padding: 24px;
  }

  .dialog-title {
    font-size: 16px;
  }

  .dialog-message {
    font-size: 13px;
    margin-bottom: 20px;
  }

  .btn-cancel,
  .btn-confirm {
    flex: 1;
    justify-content: center;
  }
}

/* Small Mobile */
@media (max-width: 480px) {
  .overlay {
    padding: 16px;
  }

  .dialog {
    padding: 20px;
    border-radius: 14px;
  }

  .dialog-title {
    font-size: 15px;
    margin-bottom: 6px;
  }

  .dialog-message {
    font-size: 12px;
    margin-bottom: 18px;
  }

  .dialog-actions {
    gap: 8px;
  }

  .btn-cancel,
  .btn-confirm {
    padding: 8px 16px;
    font-size: 12px;
  }
}
</style>
