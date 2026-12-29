<template>
  <Teleport to="body">
    <div class="toast-container">
      <TransitionGroup name="toast">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          class="toast"
          :class="`toast--${toast.type}`"
          @click="remove(toast.id)"
        >
          <span class="toast-icon">{{ icons[toast.type] }}</span>
          <span class="toast-message">{{ toast.message }}</span>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { useToast } from '@/composables/useToast'

const { toasts, remove } = useToast()

const icons = {
  success: '✅',
  error: '❌',
  info: 'ℹ️',
  warning: '⚠️',
}
</script>

<style scoped>
.toast-container {
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 10px;
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 18px;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  pointer-events: all;
  backdrop-filter: blur(10px);
  box-shadow: 0 8px 32px rgba(0,0,0,0.3);
  max-width: 360px;
  border: 1px solid transparent;
}

.toast--success {
  background: rgba(52,211,153,0.15);
  border-color: rgba(52,211,153,0.3);
  color: #34d399;
}
.toast--error {
  background: rgba(248,113,113,0.15);
  border-color: rgba(248,113,113,0.3);
  color: #f87171;
}
.toast--info {
  background: rgba(124,106,255,0.15);
  border-color: rgba(124,106,255,0.3);
  color: #a78bfa;
}
.toast--warning {
  background: rgba(245,192,74,0.15);
  border-color: rgba(245,192,74,0.3);
  color: #f5c04a;
}

/* Animations */
.toast-enter-active { transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1); }
.toast-leave-active { transition: all 0.2s ease; }
.toast-enter-from  { opacity: 0; transform: translateX(60px) scale(0.9); }
.toast-leave-to    { opacity: 0; transform: translateX(60px); }

/* Mobile Responsive */
@media (max-width: 768px) {
  .toast-container {
    bottom: 16px;
    right: 16px;
    left: 16px;
    align-items: stretch;
  }

  .toast {
    max-width: none;
    font-size: 13px;
    padding: 10px 14px;
  }

  .toast-icon {
    font-size: 16px;
  }

  .toast-message {
    flex: 1;
  }
}

/* Small Mobile */
@media (max-width: 480px) {
  .toast-container {
    bottom: 12px;
    right: 12px;
    left: 12px;
    gap: 8px;
  }

  .toast {
    font-size: 12px;
    padding: 9px 12px;
    border-radius: 10px;
  }

  .toast-icon {
    font-size: 14px;
  }
}
</style>
