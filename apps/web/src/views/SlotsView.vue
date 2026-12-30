<template>
  <div class="page">
    <div class="topbar">
      <h1>{{ t('slots.title') }}</h1>
      <div class="topbar-actions">
        <div class="filters">
          <button
            v-for="f in statusFilters" :key="f.value"
            class="filter-btn"
            :class="{ active: activeStatus === f.value }"
            @click="activeStatus = f.value"
          >{{ f.label }}</button>
        </div>
        <button class="btn-danger" @click="deleteFiltered" :disabled="!selected.size">
          {{ t('slots.delete') }} {{ selected.size }} {{ t('slots.slotsCount') }}
        </button>
      </div>
    </div>

    <div class="content">
      <div class="toolbar">
        <div class="date-range">
          <label class="small-label">{{ t('slots.from') }}</label>
          <input v-model="dateFrom" type="date" class="form-input" />
          <label class="small-label">{{ t('slots.to') }}</label>
          <input v-model="dateTo" type="date" class="form-input" />
          <button class="btn-ghost" @click="loadSlots">{{ t('slots.apply') }}</button>
        </div>
        <div class="summary">
          {{ t('slots.summary.total') }}: <strong>{{ slots.length }}</strong> |
          {{ t('slots.summary.free') }}: <strong>{{ freeCount }}</strong> |
          {{ t('slots.summary.booked') }}: <strong>{{ bookedCount }}</strong> |
          {{ t('slots.summary.blocked') }}: <strong>{{ blockedCount }}</strong>
        </div>
      </div>

      <div class="card">
        <div v-if="loading" class="empty">{{ t('common.loading') }}</div>
        <div v-else-if="!filteredSlots.length" class="empty">{{ t('slots.noSlots') }}</div>

        <table v-else>
          <thead>
            <tr>
              <th><input type="checkbox" v-model="selectAll" /></th>
              <th>{{ t('slots.table.date') }}</th>
              <th>{{ t('slots.table.time') }}</th>
              <th>{{ t('slots.table.duration') }}</th>
              <th>{{ t('slots.table.status') }}</th>
              <th>{{ t('slots.table.service') }}</th>
              <th>{{ t('slots.table.client') }}</th>
              <th>{{ t('common.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in filteredSlots" :key="s.id" :class="{ 'row-selected': selected.has(s.id) }">
              <td><input type="checkbox" :checked="selected.has(s.id)" @change="toggleSelect(s.id)" /></td>
              <td :data-label="t('slots.table.date')">{{ formatDate(s.startsAt) }}</td>
              <td :data-label="t('slots.table.time')"><strong>{{ formatTime(s.startsAt) }}</strong> — {{ formatTime(s.endsAt) }}</td>
              <td :data-label="t('slots.table.duration')">{{ duration(s) }} {{ t('slots.min') }}</td>
              <td :data-label="t('slots.table.status')"><span class="status-badge" :class="s.status">{{ statusLabel(s.status) }}</span></td>
              <td :data-label="t('slots.table.service')">{{ s.service?.name || '—' }}</td>
              <td :data-label="t('slots.table.client')">
                <template v-if="s.booking?.client">
                  {{ s.booking.client.firstName }}
                  <span v-if="s.booking.client.username" class="client-handle">@{{ s.booking.client.username }}</span>
                </template>
                <template v-else>—</template>
              </td>
              <td>
                <button
                  v-if="s.status !== 'booked'"
                  class="btn-del"
                  @click="deleteOne(s.id)"
                >×</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { format, startOfMonth, endOfMonth, addMonths } from 'date-fns'
import { slotsApi } from '@/api'
import { useI18n } from 'vue-i18n'
import { getDateLocale } from '@/i18n/dateLocale'

const { t, locale } = useI18n()
const dateLocale = computed(() => getDateLocale(locale.value))

const loading = ref(false)
const slots = ref<any[]>([])
const selected = ref<Set<string>>(new Set())
const activeStatus = ref('')

const dateFrom = ref(format(startOfMonth(new Date()), 'yyyy-MM-dd'))
const dateTo = ref(format(endOfMonth(addMonths(new Date(), 1)), 'yyyy-MM-dd'))

const statusFilters = computed(() => [
  { label: t('slots.filters.all'), value: '' },
  { label: t('slots.filters.free'), value: 'free' },
  { label: t('slots.filters.booked'), value: 'booked' },
  { label: t('slots.filters.blocked'), value: 'blocked' },
])

const filteredSlots = computed(() => {
  if (!activeStatus.value) return slots.value
  return slots.value.filter(s => s.status === activeStatus.value)
})

const freeCount = computed(() => slots.value.filter(s => s.status === 'free').length)
const bookedCount = computed(() => slots.value.filter(s => s.status === 'booked').length)
const blockedCount = computed(() => slots.value.filter(s => s.status === 'blocked').length)

const selectAll = computed({
  get: () => filteredSlots.value.length > 0 && filteredSlots.value.every(s => selected.value.has(s.id)),
  set: (val: boolean) => {
    if (val) filteredSlots.value.forEach(s => selected.value.add(s.id))
    else selected.value.clear()
  },
})

function toggleSelect(id: string) {
  if (selected.value.has(id)) selected.value.delete(id)
  else selected.value.add(id)
}

async function loadSlots() {
  loading.value = true
  try {
    slots.value = await slotsApi.getSlots({ from: dateFrom.value, to: dateTo.value })
    selected.value.clear()
  } finally {
    loading.value = false
  }
}

async function deleteOne(id: string) {
  if (!confirm(t('slots.deleteOneConfirm'))) return
  await slotsApi.deleteSlot(id)
  slots.value = slots.value.filter(s => s.id !== id)
  selected.value.delete(id)
}

async function deleteFiltered() {
  const ids = selected.value.size > 0
    ? [...selected.value]
    : filteredSlots.value.filter(s => s.status !== 'booked').map(s => s.id)

  if (!ids.length) return
  if (!confirm(t('slots.deleteConfirm'))) return

  for (const id of ids) {
    try {
      await slotsApi.deleteSlot(id)
      slots.value = slots.value.filter(s => s.id !== id)
    } catch { /* skip booked */ }
  }
  selected.value.clear()
}

function formatDate(iso: string) { return format(new Date(iso), 'dd MMM yyyy', { locale: dateLocale.value }) }
function formatTime(iso: string) { return format(new Date(iso), 'HH:mm') }
function duration(s: any) {
  return Math.round((new Date(s.endsAt).getTime() - new Date(s.startsAt).getTime()) / 60000)
}

function statusLabel(s: string) {
  const labels: Record<string, string> = {
    free: t('slots.statuses.free'),
    booked: t('slots.statuses.booked'),
    blocked: t('slots.statuses.blocked'),
  }
  return labels[s] || s
}

onMounted(loadSlots)
</script>

<style scoped>
.page { min-height: 100vh; font-family: system-ui, sans-serif; }
.topbar {
  display: flex; align-items: center; justify-content: space-between;
  padding: 20px 32px; border-bottom: 1px solid rgba(var(--overlay),0.07);
  background: var(--surface); position: sticky; top: 0; z-index: 10; backdrop-filter: blur(10px);
}
.topbar h1 { font-size: 22px; font-weight: 600; }
.topbar-actions { display: flex; align-items: center; gap: 12px; }
.filters { display: flex; gap: 6px; }
.filter-btn {
  padding: 6px 14px; border-radius: 8px; background: transparent;
  border: 1px solid rgba(var(--overlay),0.08); color: var(--muted); font-size: 12px;
  cursor: pointer; transition: all 0.15s; font-family: system-ui, sans-serif;
}
.filter-btn:hover { color: var(--light); border-color: rgba(var(--overlay),0.15); }
.filter-btn.active { background: rgba(124,106,255,0.15); color: var(--accent2); border-color: rgba(124,106,255,0.3); }
.content { padding: 28px 32px; }
.toolbar {
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: 16px; flex-wrap: wrap; gap: 12px;
}
.date-range { display: flex; align-items: center; gap: 8px; }
.small-label { font-size: 11px; color: var(--muted); }
.form-input {
  background: var(--surface2); border: 1px solid rgba(var(--overlay),0.07); border-radius: 8px;
  padding: 7px 10px; font-size: 12px; color: var(--text); font-family: system-ui, sans-serif;
  outline: none;
}
.form-input:focus { border-color: var(--accent); }
.summary { font-size: 13px; color: var(--muted); }
.summary strong { color: var(--light); }
.card { background: var(--surface); border: 1px solid rgba(var(--overlay),0.07); border-radius: 16px; padding: 8px; }
.empty { color: var(--muted); text-align: center; padding: 40px; }
table { width: 100%; border-collapse: collapse; }
thead th {
  text-align: left; padding: 10px 16px; font-size: 11px; color: var(--muted);
  text-transform: uppercase; letter-spacing: 0.8px; font-weight: 500;
  border-bottom: 1px solid rgba(var(--overlay),0.07);
}
tbody tr { border-bottom: 1px solid rgba(var(--overlay),0.04); transition: background 0.15s; }
tbody tr:last-child { border-bottom: none; }
tbody tr:hover { background: rgba(var(--overlay),0.02); }
tbody tr.row-selected { background: rgba(124,106,255,0.06); }
tbody td { padding: 10px 16px; font-size: 13px; color: var(--light); vertical-align: middle; }
.client-handle { font-size: 11px; color: var(--muted); }
.status-badge {
  display: inline-flex; padding: 3px 10px; border-radius: 20px; font-size: 11px; font-weight: 500;
}
.status-badge.free { background: rgba(52,211,153,0.1); color: var(--green); border: 1px solid rgba(52,211,153,0.2); }
.status-badge.booked { background: rgba(245,192,74,0.1); color: var(--gold); border: 1px solid rgba(245,192,74,0.2); }
.status-badge.blocked { background: rgba(var(--overlay),0.05); color: var(--muted); border: 1px solid rgba(var(--overlay),0.1); }
.btn-del {
  width: 26px; height: 26px; border-radius: 6px; background: transparent;
  border: 1px solid rgba(248,113,113,0.2); color: var(--red); cursor: pointer;
  font-size: 14px; display: flex; align-items: center; justify-content: center;
  transition: all 0.15s;
}
.btn-del:hover { background: rgba(248,113,113,0.1); }
.btn-ghost {
  padding: 7px 14px; border-radius: 8px; background: transparent;
  border: 1px solid rgba(var(--overlay),0.1); color: var(--light); font-size: 12px;
  cursor: pointer; font-family: system-ui, sans-serif; transition: all 0.15s;
}
.btn-ghost:hover { background: var(--surface2); }
.btn-danger {
  padding: 7px 14px; border-radius: 8px;
  background: rgba(248,113,113,0.1); border: 1px solid rgba(248,113,113,0.2);
  color: var(--red); font-size: 12px; cursor: pointer; font-family: system-ui, sans-serif;
  transition: all 0.15s;
}
.btn-danger:hover:not(:disabled) { background: rgba(248,113,113,0.2); }
.btn-danger:disabled { opacity: 0.4; cursor: not-allowed; }
input[type="checkbox"] { accent-color: var(--accent); width: 14px; height: 14px; cursor: pointer; }

/* Tablet Responsive */
@media (max-width: 1024px) {
  .topbar {
    padding: 16px 24px;
  }

  .content {
    padding: 24px;
  }

  .toolbar {
    flex-direction: column;
    align-items: stretch;
  }

  .date-range {
    width: 100%;
    flex-wrap: wrap;
  }

  .summary {
    font-size: 12px;
  }

  table {
    font-size: 12px;
  }

  thead th {
    font-size: 10px;
    padding: 8px 12px;
  }

  tbody td {
    padding: 9px 12px;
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
    flex-direction: column;
    width: 100%;
  }

  .filters {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
  }

  .filters::-webkit-scrollbar {
    display: none;
  }

  .filter-btn {
    flex-shrink: 0;
    font-size: 11px;
    padding: 6px 12px;
  }

  .btn-danger {
    width: 100%;
    justify-content: center;
    padding: 10px;
  }

  .content {
    padding: 20px 16px;
  }

  .toolbar {
    gap: 16px;
  }

  .date-range {
    gap: 6px;
  }

  .form-input {
    font-size: 11px;
    padding: 6px 8px;
  }

  .btn-ghost {
    padding: 6px 12px;
    font-size: 11px;
  }

  .summary {
    font-size: 11px;
    text-align: center;
  }

  .card {
    padding: 0;
    overflow: hidden;
  }

  /* Convert table to cards */
  table {
    display: block;
  }

  thead {
    display: none;
  }

  tbody {
    display: block;
  }

  tbody tr {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px;
    border-bottom: 1px solid rgba(var(--overlay),0.07);
    border-radius: 0;
  }

  tbody tr:last-child {
    border-bottom: none;
  }

  tbody td {
    display: flex;
    align-items: center;
    padding: 0;
    border: none;
  }

  tbody td:first-child {
    order: -1;
    justify-content: flex-end;
  }

  tbody td:last-child {
    order: 1;
    justify-content: flex-end;
  }

  tbody td:not(:first-child):not(:last-child)::before {
    content: attr(data-label);
    font-size: 10px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.6px;
    min-width: 90px;
    font-weight: 500;
  }

  .status-badge {
    margin-left: auto;
  }

  .client-handle {
    font-size: 10px;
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

  .filter-btn {
    font-size: 10px;
    padding: 5px 10px;
  }

  .btn-danger {
    padding: 9px;
    font-size: 11px;
  }

  .content {
    padding: 16px 12px;
  }

  .date-range {
    flex-direction: column;
    align-items: stretch;
  }

  .small-label {
    font-size: 10px;
  }

  .form-input {
    width: 100%;
  }

  .btn-ghost {
    width: 100%;
    justify-content: center;
  }

  .summary {
    font-size: 10px;
    line-height: 1.6;
  }

  tbody tr {
    padding: 12px;
    gap: 8px;
  }

  tbody td:not(:first-child):not(:last-child)::before {
    font-size: 9px;
    min-width: 80px;
  }

  .status-badge {
    font-size: 10px;
    padding: 2px 8px;
  }

  .btn-del {
    width: 24px;
    height: 24px;
    font-size: 13px;
  }
}
</style>
