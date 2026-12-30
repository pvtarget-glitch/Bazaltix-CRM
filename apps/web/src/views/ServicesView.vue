<template>
  <div class="page">
    <div class="topbar">
      <h1>{{ t('services.title') }}</h1>
      <button class="btn-primary" @click="openModal()">+ {{ t('services.addService') }}</button>
    </div>

    <div class="content">
      <div class="card">
        <div v-if="loading" class="empty">{{ t('common.loading') }}</div>
        <div v-else-if="!services.length" class="empty">
          {{ t('services.noServices') }}
        </div>
        <div v-else class="services-grid">
          <div v-for="svc in services" :key="svc.id" class="service-card">
            <div class="service-color" :style="{ background: svc.color || '#7c6aff' }"></div>
            <div class="service-body">
              <div class="service-name">{{ svc.name }}</div>
              <div class="service-meta">
                <span><Icon name="dashboard" /> {{ svc.durationMinutes }} {{ t('services.min') }}</span>
                <span><Icon name="finance" /> {{ svc.price }} {{ t('services.currency') }}</span>
              </div>
              <div v-if="svc.description" class="service-desc">{{ svc.description }}</div>
            </div>
            <div class="service-actions">
              <button class="btn-edit" @click="openModal(svc)" :aria-label="t('common.edit')"><Icon name="edit" /></button>
              <button class="btn-del" @click="removeService(svc.id)" :aria-label="t('common.delete')"><Icon name="trash" /></button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <Teleport to="body">
      <div class="modal-overlay" v-if="showModal" @click.self="showModal = false">
        <div class="modal">
          <h2>{{ editing ? t('services.editService') : t('services.addService') }}</h2>
          <div class="form-group">
            <label class="form-label">{{ t('services.form.name') }}</label>
            <input v-model="form.name" class="form-input" :placeholder="t('services.namePlaceholder')" />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">{{ t('services.form.duration') }}</label>
              <input v-model.number="form.durationMinutes" type="number" class="form-input" min="15" step="15" />
            </div>
            <div class="form-group">
              <label class="form-label">{{ t('services.form.price') }}</label>
              <input v-model.number="form.price" type="number" class="form-input" min="0" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">{{ t('services.form.description') }}</label>
            <input v-model="form.description" class="form-input" :placeholder="t('services.descriptionPlaceholder')" />
          </div>
          <div class="form-group">
            <label class="form-label">{{ t('services.color') }}</label>
            <div class="color-picker">
              <div
                v-for="c in colorOptions" :key="c"
                class="color-dot"
                :style="{ background: c }"
                :class="{ selected: form.color === c }"
                @click="form.color = c"
              ></div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-ghost" @click="showModal = false">{{ t('common.cancel') }}</button>
            <button class="btn-primary" @click="saveService" :disabled="!form.name">{{ t('common.save') }}</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import Icon from '@/components/ui/Icon.vue'
import { ref, onMounted } from 'vue'
import { servicesApi } from '@/api'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const services = ref<any[]>([])
const loading = ref(false)
const showModal = ref(false)
const editing = ref<any>(null)
const colorOptions = ['#7c6aff','#34d399','#f5c04a','#f87171','#29b6f6','#a78bfa','#fb923c']

const form = ref({ name: '', durationMinutes: 60, price: 0, description: '', color: '#7c6aff' })

async function load() {
  loading.value = true
  services.value = await servicesApi.getServices()
  loading.value = false
}

function openModal(svc?: any) {
  editing.value = svc || null
  form.value = svc
    ? { name: svc.name, durationMinutes: svc.durationMinutes, price: Number(svc.price), description: svc.description || '', color: svc.color || '#7c6aff' }
    : { name: '', durationMinutes: 60, price: 0, description: '', color: '#7c6aff' }
  showModal.value = true
}

async function saveService() {
  if (editing.value) {
    await servicesApi.updateService(editing.value.id, form.value)
  } else {
    await servicesApi.createService(form.value)
  }
  showModal.value = false
  await load()
}

async function removeService(id: string) {
  if (confirm(t('services.deleteConfirm'))) {
    await servicesApi.deleteService(id)
    await load()
  }
}

onMounted(load)
</script>

<style scoped>
.page { min-height: 100vh; font-family: system-ui, sans-serif; }
.topbar { display: flex; align-items: center; justify-content: space-between; padding: 20px 32px; border-bottom: 1px solid rgba(var(--overlay),0.07); background: var(--surface); position: sticky; top: 0; z-index: 10; backdrop-filter: blur(10px); }
.topbar h1 { font-size: 22px; font-weight: 600; }
.content { padding: 28px 32px; }
.card { background: var(--surface); border: 1px solid rgba(var(--overlay),0.07); border-radius: 16px; padding: 24px; }
.empty { color: var(--muted); text-align: center; padding: 40px; }
.services-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 14px; }
.service-card { display: flex; align-items: stretch; border: 1px solid rgba(var(--overlay),0.07); border-radius: 12px; overflow: hidden; transition: border-color 0.15s; }
.service-card:hover { border-color: rgba(124,106,255,0.2); }
.service-color { width: 4px; flex-shrink: 0; }
.service-body { padding: 14px; flex: 1; }
.service-name { font-size: 14px; font-weight: 600; margin-bottom: 6px; }
.service-meta { display: flex; gap: 12px; font-size: 12px; color: var(--muted); margin-bottom: 4px; }
.service-desc { font-size: 12px; color: var(--muted); margin-top: 4px; }
.service-actions { display: flex; flex-direction: column; gap: 4px; padding: 10px 8px; }
.btn-edit, .btn-del { width: 30px; height: 30px; border-radius: 7px; border: 1px solid rgba(var(--overlay),0.07); background: transparent; cursor: pointer; font-size: 14px; transition: all 0.15s; display: flex; align-items: center; justify-content: center; }
.btn-edit:hover { background: rgba(124,106,255,0.1); border-color: rgba(124,106,255,0.2); }
.btn-del:hover { background: rgba(248,113,113,0.1); border-color: rgba(248,113,113,0.2); }
.btn-primary { padding: 8px 18px; border-radius: 10px; background:var(--accent); color: white; font-size: 13px; font-weight: 500; border: none; cursor: pointer; transition: all 0.2s; font-family: system-ui, sans-serif; }
.btn-primary:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 4px 20px rgba(124,106,255,0.4); }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-ghost { padding: 8px 16px; border-radius: 10px; background: transparent; border: 1px solid rgba(var(--overlay),0.1); color: var(--light); font-size: 13px; cursor: pointer; font-family: system-ui, sans-serif; }
.modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.6); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; z-index: 100; }
.modal { background: var(--surface); border: 1px solid rgba(var(--overlay),0.1); border-radius: 20px; padding: 32px; width: 440px; max-width: 90vw; }
.modal h2 { font-size: 18px; font-weight: 600; margin-bottom: 20px; }
.modal-footer { display: flex; gap: 10px; justify-content: flex-end; margin-top: 20px; }
.form-group { margin-bottom: 14px; }
.form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.form-label { display: block; font-size: 11px; color: var(--muted); margin-bottom: 7px; text-transform: uppercase; letter-spacing: 0.6px; }
.form-input { width: 100%; background: var(--surface2); border: 1px solid rgba(var(--overlay),0.07); border-radius: 10px; padding: 10px 13px; font-size: 13px; color: var(--text); font-family: system-ui, sans-serif; outline: none; transition: border-color 0.2s; }
.form-input:focus { border-color: var(--accent); }
.color-picker { display: flex; gap: 8px; flex-wrap: wrap; }
.color-dot { width: 26px; height: 26px; border-radius: 50%; cursor: pointer; transition: transform 0.15s; border: 2px solid transparent; }
.color-dot:hover { transform: scale(1.15); }
.color-dot.selected { border-color: white; transform: scale(1.1); }

/* Tablet Responsive */
@media (max-width: 1024px) {
  .services-grid {
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 12px;
  }
}

/* Mobile Responsive */
@media (max-width: 768px) {
  .topbar {
    padding: 16px 20px;
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
  }

  .topbar h1 {
    font-size: 20px;
  }

  .btn-primary {
    width: 100%;
    justify-content: center;
  }

  .content {
    padding: 20px 16px;
  }

  .card {
    padding: 16px;
  }

  .services-grid {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .service-card {
    border-radius: 10px;
  }

  .service-body {
    padding: 12px;
  }

  .service-name {
    font-size: 13px;
  }

  .service-meta {
    font-size: 11px;
    gap: 10px;
  }

  .service-desc {
    font-size: 11px;
  }

  .modal {
    padding: 24px;
    width: 90vw;
    max-width: 400px;
  }

  .modal h2 {
    font-size: 16px;
  }

  .form-row {
    grid-template-columns: 1fr;
    gap: 14px;
  }
}

/* Small Mobile */
@media (max-width: 480px) {
  .topbar {
    padding: 12px 16px;
  }

  .topbar h1 {
    font-size: 18px;
  }

  .btn-primary {
    padding: 10px 16px;
    font-size: 12px;
  }

  .content {
    padding: 16px 12px;
  }

  .card {
    padding: 12px;
  }

  .services-grid {
    gap: 10px;
  }

  .service-body {
    padding: 10px;
  }

  .service-name {
    font-size: 12px;
    margin-bottom: 4px;
  }

  .service-meta {
    font-size: 10px;
    gap: 8px;
  }

  .service-desc {
    font-size: 10px;
  }

  .service-actions {
    padding: 8px 6px;
    gap: 3px;
  }

  .btn-edit,
  .btn-del {
    width: 28px;
    height: 28px;
    font-size: 13px;
  }

  .modal {
    padding: 20px;
  }

  .form-input {
    padding: 9px 12px;
    font-size: 13px;
  }

  .color-dot {
    width: 24px;
    height: 24px;
  }
}
</style>
