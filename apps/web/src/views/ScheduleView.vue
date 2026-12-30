<template>
  <div class="page">
    <div class="topbar">
      <h1>{{ t('schedule.title') }}</h1>
      <div class="topbar-actions">
        <button class="btn-ghost" @click="load">↺ {{ t('schedule.actions.reset') }}</button>
        <button class="btn-primary" @click="save" :disabled="saving">
          {{ saving ? t('schedule.saving') : t('schedule.actions.save') }}
        </button>
      </div>
    </div>

    <div class="content">

      <div class="card">
        <h2>{{ t('schedule.workingDaysTitle') }}</h2>
        <p class="hint">{{ t('schedule.description') }} {{ horizonDays }} {{ t('schedule.daysAhead') }}</p>

        <div class="template-list">
          <div v-for="(day, i) in template" :key="i" class="template-row">
            <label class="day-toggle">
              <input type="checkbox" v-model="day.isActive" />
              <span class="day-name">{{ dayNames[i] }}</span>
            </label>

            <template v-if="day.isActive">
              <div class="time-group">
                <label class="small-label">{{ t('schedule.form.startTime') }}</label>
                <input v-model="day.startTime" type="time" class="form-input" />
              </div>
              <div class="time-group">
                <label class="small-label">{{ t('schedule.form.endTime') }}</label>
                <input v-model="day.endTime" type="time" class="form-input" />
              </div>
              <div class="time-group">
                <label class="small-label">{{ t('schedule.form.slotDuration') }}</label>
                <select v-model="day.slotDurationMinutes" class="form-input">
                  <option :value="30">30 {{ t('schedule.min') }}</option>
                  <option :value="45">45 {{ t('schedule.min') }}</option>
                  <option :value="60">60 {{ t('schedule.min') }}</option>
                  <option :value="90">90 {{ t('schedule.min') }}</option>
                  <option :value="120">2 {{ t('schedule.hours') }}</option>
                </select>
              </div>
              <div class="slots-preview">
                ≈ {{ slotsCount(day) }} {{ t('schedule.slotsCount') }}
              </div>
            </template>
            <div v-else class="day-off">{{ t('schedule.form.inactive') }}</div>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>{{ t('schedule.horizonTitle') }}</h2>
        <p class="hint">{{ t('schedule.horizonDescription') }}</p>
        <div class="horizon-row">
          <input v-model.number="horizonDays" type="range" min="7" max="90" step="7" class="slider" />
          <span class="horizon-val">{{ horizonDays }} {{ t('schedule.days') }}</span>
        </div>
      </div>

      <div v-if="result" class="result-banner">
        <Icon name="success" /> {{ t('schedule.success') }} — {{ t('schedule.created', { count: result.created }) }}
      </div>

    </div>
  </div>
</template>

<script setup lang="ts">
import Icon from '@/components/ui/Icon.vue'
import { ref, onMounted } from 'vue'
import { scheduleApi, mastersApi } from '@/api'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const dayNames = [
  t('schedule.daysOfWeek.monday'),
  t('schedule.daysOfWeek.tuesday'),
  t('schedule.daysOfWeek.wednesday'),
  t('schedule.daysOfWeek.thursday'),
  t('schedule.daysOfWeek.friday'),
  t('schedule.daysOfWeek.saturday'),
  t('schedule.daysOfWeek.sunday')
]

const template = ref(dayNames.map((_, i) => ({
  dayOfWeek: i,
  startTime: '09:00',
  endTime: '18:00',
  slotDurationMinutes: 60,
  isActive: i < 5,
})))

const horizonDays = ref(30)
const saving = ref(false)
const result = ref<any>(null)

function slotsCount(day: any) {
  const [sh, sm] = day.startTime.split(':').map(Number)
  const [eh, em] = day.endTime.split(':').map(Number)
  const totalMin = (eh * 60 + em) - (sh * 60 + sm)
  return Math.floor(totalMin / day.slotDurationMinutes)
}

async function load() {
  const [templates, master] = await Promise.all([
    scheduleApi.getTemplates(),
    mastersApi.getMe(),
  ])

  if (templates.length) {
    template.value = dayNames.map((_, i) => {
      const t = templates.find((t: any) => t.dayOfWeek === i)
      return t
        ? { dayOfWeek: t.dayOfWeek, startTime: t.startTime, endTime: t.endTime, slotDurationMinutes: t.slotDurationMinutes, isActive: t.isActive }
        : { dayOfWeek: i, startTime: '09:00', endTime: '18:00', slotDurationMinutes: 60, isActive: false }
    })
  }

  horizonDays.value = master.scheduleHorizonDays || 30
}

async function save() {
  saving.value = true
  result.value = null
  try {
    await mastersApi.updateMe({ scheduleHorizonDays: horizonDays.value })
    await scheduleApi.upsertTemplates(template.value.map(d => ({
      dayOfWeek: d.dayOfWeek,
      startTime: d.startTime,
      endTime: d.endTime,
      slotDurationMinutes: Number(d.slotDurationMinutes),
      isActive: d.isActive,
    })))
    result.value = await scheduleApi.applyAndGenerate(horizonDays.value)
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.page { min-height: 100vh; font-family: system-ui, sans-serif; }
.topbar { display: flex; align-items: center; justify-content: space-between; padding: 20px 32px; border-bottom: 1px solid rgba(var(--overlay),0.07); background: var(--surface); position: sticky; top: 0; z-index: 10; backdrop-filter: blur(10px); }
.topbar h1 { font-size: 22px; font-weight: 600; }
.topbar-actions { display: flex; gap: 10px; }
.content { padding: 28px 32px; display: flex; flex-direction: column; gap: 20px; max-width: 800px; }
.card { background: var(--surface); border: 1px solid rgba(var(--overlay),0.07); border-radius: 16px; padding: 24px; }
.card h2 { font-size: 17px; font-weight: 600; margin-bottom: 6px; }
.hint { font-size: 13px; color: var(--muted); margin-bottom: 20px; }
.template-list { display: flex; flex-direction: column; gap: 2px; }
.template-row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid rgba(var(--overlay),0.05); }
.template-row:last-child { border-bottom: none; }
.day-toggle { display: flex; align-items: center; gap: 10px; cursor: pointer; min-width: 140px; }
.day-toggle input { accent-color: var(--accent); width: 16px; height: 16px; }
.day-name { font-size: 13px; font-weight: 500; }
.time-group { display: flex; flex-direction: column; gap: 4px; }
.small-label { font-size: 10px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.6px; }
.form-input { background: var(--surface2); border: 1px solid rgba(var(--overlay),0.07); border-radius: 8px; padding: 7px 10px; font-size: 12px; color: var(--text); font-family: system-ui, sans-serif; outline: none; transition: border-color 0.2s; }
.form-input:focus { border-color: var(--accent); }
.slots-preview { font-size: 11px; color: var(--muted); margin-left: 4px; min-width: 60px; }
.day-off { font-size: 12px; color: var(--muted); font-style: italic; }
.horizon-row { display: flex; align-items: center; gap: 16px; }
.slider { flex: 1; accent-color: var(--accent); }
.horizon-val { font-size: 15px; font-weight: 600; color: var(--accent2); min-width: 70px; }
.result-banner { padding: 14px 18px; background: rgba(52,211,153,0.1); border: 1px solid rgba(52,211,153,0.2); border-radius: 12px; color: var(--green); font-size: 14px; }
.btn-ghost { padding: 8px 16px; border-radius: 10px; background: transparent; border: 1px solid rgba(var(--overlay),0.1); color: var(--light); font-size: 13px; cursor: pointer; font-family: system-ui, sans-serif; transition: all 0.15s; }
.btn-ghost:hover { background: var(--surface2); }
.btn-primary { padding: 8px 18px; border-radius: 10px; background:var(--accent); color: white; font-size: 13px; font-weight: 500; border: none; cursor: pointer; transition: all 0.2s; font-family: system-ui, sans-serif; }
.btn-primary:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 4px 20px rgba(124,106,255,0.4); }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }

/* Tablet Responsive */
@media (max-width: 1024px) {
  .topbar {
    padding: 16px 24px;
  }

  .content {
    padding: 24px;
    max-width: 100%;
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

  .topbar-actions {
    width: 100%;
  }

  .btn-ghost,
  .btn-primary {
    flex: 1;
    justify-content: center;
  }

  .content {
    padding: 20px 16px;
    gap: 16px;
  }

  .card {
    padding: 18px;
  }

  .card h2 {
    font-size: 16px;
  }

  .hint {
    font-size: 12px;
    margin-bottom: 16px;
  }

  .template-row {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    padding: 14px 0;
  }

  .day-toggle {
    min-width: auto;
    width: 100%;
  }

  .time-group {
    width: 100%;
  }

  .form-input {
    width: 100%;
  }

  .slots-preview {
    margin-left: 0;
    text-align: right;
  }

  .day-off {
    text-align: center;
    padding: 8px;
  }

  .horizon-row {
    flex-direction: column;
    gap: 12px;
  }

  .horizon-val {
    width: 100%;
    text-align: center;
    font-size: 16px;
  }

  .result-banner {
    font-size: 13px;
    padding: 12px 16px;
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

  .btn-ghost,
  .btn-primary {
    padding: 10px 14px;
    font-size: 12px;
  }

  .content {
    padding: 16px 12px;
    gap: 14px;
  }

  .card {
    padding: 16px;
    border-radius: 12px;
  }

  .card h2 {
    font-size: 15px;
    margin-bottom: 4px;
  }

  .hint {
    font-size: 11px;
    margin-bottom: 14px;
  }

  .template-row {
    padding: 12px 0;
    gap: 8px;
  }

  .day-toggle {
    padding: 4px 0;
  }

  .day-toggle input {
    width: 14px;
    height: 14px;
  }

  .day-name {
    font-size: 12px;
  }

  .small-label {
    font-size: 9px;
  }

  .form-input {
    padding: 6px 9px;
    font-size: 11px;
  }

  .slots-preview {
    font-size: 10px;
  }

  .day-off {
    font-size: 11px;
    padding: 6px;
  }

  .horizon-val {
    font-size: 15px;
  }

  .result-banner {
    font-size: 12px;
    padding: 10px 14px;
  }
}
</style>
