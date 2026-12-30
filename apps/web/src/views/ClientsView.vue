<template>
  <div class="page">
    <CrmCard ref="card" @saved="load" />
    <div class="topbar">
      <h1>{{ t('clients.title') }}</h1>
      <div class="search-wrap">
        <input v-model="search" class="search-input" :placeholder="t('clients.search')" />
      </div>
    </div>

    <div class="content">
      <div class="card">
        <div v-if="loading" class="empty">{{ t('common.loading') }}</div>
        <div v-else-if="failed" role="alert">{{t('crm.error')}}</div>
        <div v-else-if="!filtered.length"  class="empty">{{ t('clients.noClients') }}</div>
        <table v-else>
          <thead>
            <tr>
              <th>{{ t('clients.table.name') }}</th>
              <th>{{ t('clients.table.contact') }}</th>
              <th>{{ t('clients.phone') }}</th>
              <th>{{ t('clients.table.bookingsCount') }}</th>
              <th>{{ t('clients.table.lastVisit') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in filtered" :key="c.id">
              <td>
                <div class="client-info">
                  <div class="avatar" :style="{ background: avatarColor(c.firstName) }">
                    {{ initials(c) }}
                  </div>
                  <button class="client-name" @click="card?.open('client',c.id)">{{ c.firstName }} {{ c.lastName }} <Icon name="open" /></button>
                </div>
              </td>
              <td :data-label="t('clients.table.contact')">
                <span v-if="c.username" class="username">@{{ c.username }}</span>
                <span v-else class="muted">—</span>
              </td>
              <td :data-label="t('clients.phone')">
                <span v-if="c.phone">{{ c.phone }}</span>
                <span v-else class="muted">—</span>
              </td>
              <td :data-label="t('clients.table.bookingsCount')">{{ c.bookings?.length || 0 }}</td>
              <td :data-label="t('clients.table.lastVisit')">{{ formatDate(c.createdAt) }}</td>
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
import api from '@/api'
import CrmCard from '@/components/CrmCard.vue'
const card = ref<InstanceType<typeof CrmCard>>()
import { useI18n } from 'vue-i18n'
import { getDateLocale } from '@/i18n/dateLocale'

const { t, locale } = useI18n()
const dateLocale = computed(() => getDateLocale(locale.value))

const clients = ref<any[]>([])
const loading = ref(false)
const search = ref('')

const filtered = computed(() => {
  if (!search.value) return clients.value
  const q = search.value.toLowerCase()
  return clients.value.filter(c =>
    `${c.firstName} ${c.lastName}`.toLowerCase().includes(q) ||
    c.phone?.includes(q) ||
    c.username?.toLowerCase().includes(q)
  )
})

function formatDate(iso: string) { return format(new Date(iso), 'dd MMM yyyy', { locale: dateLocale.value }) }
function initials(c: any) { return `${c.firstName?.[0] || ''}${c.lastName?.[0] || ''}`.toUpperCase() }
const colors = ['#7c6aff','#34d399','#f5c04a','#f87171','#29b6f6']
function avatarColor(name: string) { return colors[name?.charCodeAt(0) % colors.length] }

const failed = ref(false)
async function load() {
  failed.value = false
  try {
  loading.value = true
  const res = await api.get('/clients')
  clients.value = res.data
  } catch { failed.value=true } finally { loading.value=false }
}
onMounted(load)
</script>

<style scoped>
.page { min-height: 100vh; font-family: system-ui, sans-serif; }
.topbar { display: flex; align-items: center; justify-content: space-between; padding: 20px 32px; border-bottom: 1px solid rgba(var(--overlay),0.07); background: var(--surface); position: sticky; top: 0; z-index: 10; backdrop-filter: blur(10px); }
.topbar h1 { font-size: 22px; font-weight: 600; }
.search-input { background: var(--surface2); border: 1px solid rgba(var(--overlay),0.07); border-radius: 10px; padding: 8px 14px; font-size: 13px; color: var(--text); font-family: system-ui, sans-serif; outline: none; width: 280px; transition: border-color 0.2s; }
.search-input:focus { border-color: var(--accent); }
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
.client-name { background:transparent;border:0;cursor:pointer;text-align:left;overflow-wrap:anywhere;font:inherit;font-weight: 500; color: var(--text); }
.username { color: var(--info-color); }
.muted { color: var(--muted); }

/* Tablet Responsive */
@media (max-width: 1024px) {
  .topbar {
    padding: 16px 24px;
  }

  .search-input {
    width: 240px;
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

  .search-input {
    width: 100%;
  }

  .content {
    padding: 20px 16px;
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

  tbody td::before {
    content: attr(data-label);
    font-size: 10px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.6px;
    min-width: 110px;
    font-weight: 500;
  }

  tbody td:first-child::before {
    content: none;
  }

  .client-info {
    width: 100%;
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

  .search-input {
    padding: 7px 12px;
    font-size: 12px;
  }

  .content {
    padding: 16px 12px;
  }

  tbody tr {
    padding: 14px 12px;
    gap: 8px;
  }

  tbody td::before {
    font-size: 9px;
    min-width: 100px;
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

  .username {
    font-size: 11px;
  }
}
</style>
