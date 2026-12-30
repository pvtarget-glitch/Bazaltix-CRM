<template>
  <div class="page">
    <div class="topbar">
      <h1>{{ t('bookings.title') }}</h1>
      <div class="filters">
        <button
          v-for="f in filters" :key="f.value"
          class="filter-btn"
          :class="{ active: activeFilter === f.value }"
          @click="setFilter(f.value)"
        >
          {{ f.label }}
          <span v-if="f.value === 'pending' && bookingsStore.pending.length" class="badge">
            {{ bookingsStore.pending.length }}
          </span>
        </button>
      </div>
    </div>

    <div class="content">
      <div class="card">
        <div v-if="bookingsStore.loading" class="empty">{{ t('common.loading') }}</div>

        <div v-else-if="!filteredBookings.length" class="empty">
          {{ t('bookings.noBookings') }}
        </div>

        <table v-else>
          <thead>
            <tr>
              <th>{{ t('bookings.table.client') }}</th>
              <th>{{ t('bookings.table.service') }}</th>
              <th>{{ t('bookings.table.dateTime') }}</th>
              <th>{{ t('bookings.table.duration') }}</th>
              <th>{{ t('bookings.table.status') }}</th>
              <th>{{ t('bookings.table.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in filteredBookings" :key="b.id">
              <td>
                <div class="client-info">
                  <div class="avatar" :style="{ background: avatarColor(b.client.firstName) }">
                    {{ initials(b.client) }}
                  </div>
                  <div>
                    <div class="client-name">{{ b.client.firstName }} {{ b.client.lastName }}</div>
                    <div class="client-handle" v-if="b.client.username">@{{ b.client.username }}</div>
                  </div>
                </div>
              </td>
              <td :data-label="t('bookings.table.service')">{{ b.slot.service?.name || '—' }}</td>
              <td :data-label="t('bookings.table.dateTime')">
                <strong>{{ formatDate(b.slot.startsAt) }}</strong>,
                {{ formatTime(b.slot.startsAt) }}
              </td>
              <td :data-label="t('bookings.table.duration')">{{ duration(b.slot) }} {{ t('bookings.min') }}</td>
              <td :data-label="t('bookings.table.status')"><span class="status-badge" :class="b.status">{{ statusLabel(b.status) }}</span></td>
              <td :data-label="t('bookings.table.actions')">
                <div class="actions">
                  <button
                    v-if="b.status === 'pending'"
                    class="btn-confirm"
                    @click="confirmBooking(b.id)"
                  :aria-label="t('dashboard.confirmBooking')"><Icon name="success" /></button>
                  <button
                    v-if="['pending','confirmed'].includes(b.status)"
                    class="btn-cancel"
                    @click="cancelBooking(b.id)"
                  :aria-label="t('dashboard.cancelBooking')"><Icon name="error" /></button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import Icon from '@/components/ui/Icon.vue'
import { ref, computed, onMounted } from 'vue'
import { format } from 'date-fns'
import { useBookingsStore } from '@/stores/bookings'
import { useI18n } from 'vue-i18n'
import { getDateLocale } from '@/i18n/dateLocale'

const { t, locale } = useI18n()
const dateLocale = computed(() => getDateLocale(locale.value))

const bookingsStore = useBookingsStore()
const activeFilter = ref('')

const filters = computed(() => [
  { label: t('bookings.filters.all'), value: '' },
  { label: t('bookings.filters.pending'), value: 'pending' },
  { label: t('bookings.filters.confirmed'), value: 'confirmed' },
  { label: t('bookings.filters.cancelled'), value: 'cancelled_by_master' },
])

const filteredBookings = computed(() => {
  if (!activeFilter.value) return bookingsStore.bookings
  return bookingsStore.bookings.filter(b => b.status === activeFilter.value)
})

function setFilter(value: string) {
  activeFilter.value = value
}

async function confirmBooking(id: string) {
  await bookingsStore.confirm(id)
}

async function cancelBooking(id: string) {
  const reason = prompt(t('dashboard.cancelReason'))
  if (reason === null) return
  await bookingsStore.cancel(id, reason || undefined)
}

function formatDate(iso: string) { return format(new Date(iso), 'dd MMM yyyy', { locale: dateLocale.value }) }
function formatTime(iso: string) { return format(new Date(iso), 'HH:mm') }
function duration(slot: any) {
  return Math.round((new Date(slot.endsAt).getTime() - new Date(slot.startsAt).getTime()) / 60000)
}
function initials(c: any) { return `${c.firstName?.[0] || ''}${c.lastName?.[0] || ''}`.toUpperCase() }
const colors = ['#7c6aff','#34d399','#f5c04a','#f87171','#29b6f6']
function avatarColor(name: string) { return colors[name.charCodeAt(0) % colors.length] }

function statusLabel(s: string) {
  const labels: Record<string, string> = {
    pending: t('bookings.statuses.pending'),
    confirmed: t('bookings.statuses.confirmed'),
    cancelled_by_client: t('bookings.statuses.cancelledByClient'),
    cancelled_by_master: t('bookings.statuses.cancelledByMaster'),
    completed: t('bookings.statuses.completed'),
  }
  return labels[s] || s
}

onMounted(() => bookingsStore.fetchBookings())
</script>

<style scoped>
.page { min-height: 100vh; font-family: system-ui, sans-serif; }
.topbar {
  display: flex; align-items: center; justify-content: space-between;
  padding: 20px 32px; border-bottom: 1px solid rgba(var(--overlay),0.07);
  background: var(--surface); position: sticky; top: 0; z-index: 10; backdrop-filter: blur(10px);
}
.topbar h1 { font-size: 22px; font-weight: 600; }
.filters { display: flex; gap: 6px; }
.filter-btn {
  padding: 6px 14px; border-radius: 8px; background: transparent;
  border: 1px solid rgba(var(--overlay),0.08); color: var(--muted); font-size: 12px;
  cursor: pointer; transition: all 0.15s; display: flex; align-items: center; gap: 6px;
  font-family: system-ui, sans-serif;
}
.filter-btn:hover { color: var(--light); border-color: rgba(var(--overlay),0.15); }
.filter-btn.active { background: rgba(124,106,255,0.15); color: var(--accent2); border-color: rgba(124,106,255,0.3); }
.badge { background:var(--accent); color: white; font-size: 10px; padding: 1px 6px; border-radius: 10px; }
.content { padding: 28px 32px; }
.card { background: var(--surface); border: 1px solid rgba(var(--overlay),0.07); border-radius: 16px; padding: 8px; }
.empty { color: var(--muted); text-align: center; padding: 40px; }
table { width: 100%; border-collapse: collapse; }
thead th { text-align: left; padding: 10px 16px; font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.8px; font-weight: 500; border-bottom: 1px solid rgba(var(--overlay),0.07); }
tbody tr { border-bottom: 1px solid rgba(var(--overlay),0.04); transition: background 0.15s; }
tbody tr:last-child { border-bottom: none; }
tbody tr:hover { background: rgba(var(--overlay),0.02); }
tbody td { padding: 13px 16px; font-size: 13px; color: var(--light); vertical-align: middle; }
.client-info { display: flex; align-items: center; gap: 10px; }
.avatar { width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 600; flex-shrink: 0; }
.client-name { font-weight: 500; color: var(--text); font-size: 13px; }
.client-handle { font-size: 11px; color: var(--muted); }
.status-badge { display: inline-flex; padding: 3px 10px; border-radius: 20px; font-size: 11px; font-weight: 500; }
.status-badge.pending { background: rgba(245,192,74,0.1); color: var(--gold); border: 1px solid rgba(245,192,74,0.2); }
.status-badge.confirmed { background: rgba(52,211,153,0.1); color: var(--green); border: 1px solid rgba(52,211,153,0.2); }
.status-badge.cancelled_by_client, .status-badge.cancelled_by_master { background: rgba(248,113,113,0.1); color: var(--red); border: 1px solid rgba(248,113,113,0.2); }
.status-badge.completed { background: rgba(var(--overlay),0.05); color: var(--muted); border: 1px solid rgba(var(--overlay),0.1); }
.actions { display: flex; gap: 6px; }
.btn-confirm { padding: 5px 12px; border-radius: 7px; background: rgba(52,211,153,0.1); color: var(--green); border: 1px solid rgba(52,211,153,0.2); cursor: pointer; font-size: 12px; font-family: system-ui, sans-serif; transition: all 0.15s; }
.btn-confirm:hover { background: rgba(52,211,153,0.2); }
.btn-cancel { padding: 5px 10px; border-radius: 7px; background: transparent; color: var(--red); border: 1px solid rgba(248,113,113,0.2); cursor: pointer; font-size: 12px; font-family: system-ui, sans-serif; transition: all 0.15s; }
.btn-cancel:hover { background: rgba(248,113,113,0.1); }

/* Tablet Responsive */
@media (max-width: 1024px) {
  .topbar {
    padding: 16px 24px;
  }

  .content {
    padding: 24px;
  }

  table {
    font-size: 12px;
  }

  thead th {
    font-size: 10px;
    padding: 8px 12px;
  }

  tbody td {
    padding: 11px 12px;
  }
}

/* Mobile Responsive - Convert table to cards */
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

  .content {
    padding: 20px 16px;
  }

  .card {
    padding: 0;
    overflow: hidden;
  }

  /* Hide table, show as cards */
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
    gap: 12px;
    padding: 16px;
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

  /* Add labels for mobile */
  tbody td::before {
    content: attr(data-label);
    font-size: 10px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.6px;
    min-width: 100px;
    font-weight: 500;
  }

  tbody td:first-child::before {
    content: none;
  }

  .client-info {
    width: 100%;
  }

  .status-badge {
    margin-left: auto;
  }

  .actions {
    margin-left: auto;
    gap: 8px;
  }

  .btn-confirm,
  .btn-cancel {
    padding: 6px 14px;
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

  .content {
    padding: 16px 12px;
  }

  tbody tr {
    padding: 14px 12px;
    gap: 10px;
  }

  tbody td::before {
    font-size: 9px;
    min-width: 90px;
  }

  .client-info {
    gap: 8px;
  }

  .avatar {
    width: 28px;
    height: 28px;
    font-size: 10px;
  }

  .client-name {
    font-size: 12px;
  }

  .client-handle {
    font-size: 10px;
  }

  .status-badge {
    font-size: 10px;
    padding: 2px 8px;
  }

  .actions {
    gap: 6px;
  }

  .btn-confirm,
  .btn-cancel {
    padding: 5px 12px;
    font-size: 11px;
  }
}
</style>
