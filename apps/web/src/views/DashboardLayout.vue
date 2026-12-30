<template>
  <div class="layout">
    <!-- Mobile Header -->
    <div class="mobile-header">
      <div class="mobile-logo">
        <div class="brand"><span class="logo-text"><img src="/favicon.svg" width="28" height="28" alt="">Bazaltix CRM</span>
          <span class="version" :class="{matched:server===version,warning:server!==version}" :title="status">v{{version}}</span>
        </div>
      </div>
      <RouterLink v-if="inbox.unread" to="/inbox" class="badge" :aria-label="t('inbox.title')">{{inbox.unread}}</RouterLink>
      <button class="menu-toggle" ref="toggle" aria-controls="navigation" :aria-expanded="menuOpen" @click="toggleMenu" :aria-label="t('nav.toggleMenu')">
        <span></span>
        <span></span>
        <span></span>
      </button>
    </div>

    <!-- Sidebar -->
    <div v-if="menuOpen" class="shade" @click="closeMenu"></div>
    <aside id="navigation" class="sidebar" :inert="mobile && !menuOpen"  :class="{ 'menu-open': menuOpen }">
      <button v-if="menuOpen" ref="dismiss" class="dismiss" :aria-label="t('nav.toggleMenu')" @click="closeMenu">×</button>
      <div class="sidebar-logo">
        <div class="brand"><span class="logo-text"><img src="/favicon.svg" width="28" height="28" alt="">Bazaltix CRM</span>
          <span class="version" :class="{matched:server===version,warning:server!==version}" :title="status">v{{version}}</span>
        </div>
        <span class="logo-sub">{{ t('nav.appName') }}</span>
      </div>

      <div class="sidebar-master">
        <div class="avatar">{{ initials }}</div>
        <div>
          <div class="master-name">{{ auth.master?.name }}</div>
          <div class="master-role">{{ t(auth.master?.role === 'owner' ? 'crm.owner' : 'crm.staff') }}</div>
        </div>
      </div>

      <nav class="sidebar-nav">
        <RouterLink to="/inbox" class="nav-item">
          <Icon name="inbox" /> {{ t('inbox.title') }} <span v-if="inbox.unread" class="badge">{{inbox.unread}}</span>
        </RouterLink>
        <RouterLink to="/orders" class="nav-item"><Icon name="orders" /> {{ t('crm.orders') }}</RouterLink>
        <RouterLink to="/calendar" class="nav-item"><Icon name="calendar" /> {{ t('crm.calendar') }}</RouterLink>
        <RouterLink to="/stock" class="nav-item"><Icon name="stock" /> {{ t('stock.title') }}</RouterLink>
        <RouterLink v-if="auth.master?.role==='owner'" to="/finance" class="nav-item"><Icon name="finance" /> {{ t('fin.title') }}</RouterLink>
        <RouterLink v-if="auth.master?.role==='owner'" to="/reports" class="nav-item"><Icon name="reports" /> {{ t('reports.title') }}</RouterLink>
        <RouterLink to="/team" class="nav-item"><Icon name="team" /> {{ t('crm.team') }}</RouterLink>
        <RouterLink to="/dashboard" class="nav-item">
          <Icon name="dashboard" /> {{ t('nav.dashboard') }}
        </RouterLink>
        <RouterLink to="/bookings" class="nav-item">
          <Icon name="bookings" /> {{ t('nav.bookings') }}
          <span v-if="bookingsStore.pending.length" class="badge">
            {{ bookingsStore.pending.length }}
          </span>
        </RouterLink>
        <RouterLink to="/clients" class="nav-item">
          <Icon name="clients" /> {{ t('nav.clients') }}
        </RouterLink>
        <RouterLink to="/services" class="nav-item">
          <Icon name="services" /> {{ t('nav.services') }}
        </RouterLink>
        <RouterLink to="/slots" class="nav-item">
          <Icon name="slots" /> {{ t('nav.slots') }}
        </RouterLink>
        <RouterLink to="/schedule" class="nav-item">
          <Icon name="schedule" /> {{ t('nav.schedule') }}
        </RouterLink>
        <RouterLink to="/bot" class="nav-item">
          <Icon name="bot" /> {{ t('nav.bot') }}
          <span v-if="botRunning" class="badge bot-badge">ON</span>
        </RouterLink>
        <RouterLink v-if="auth.master?.role==='owner'" to="/cms" class="nav-item"><Icon name="cms" /> Bazaltix CMS</RouterLink>
        <RouterLink to="/settings" class="nav-item">
          <Icon name="settings" /> {{ t('nav.settings') }}
        </RouterLink>
      </nav>

      <div class="sidebar-bottom">
        <div v-if="botRunning" class="tg-link">
          <Icon name="bot" />
          @{{ auth.master?.telegramBotUsername }}
        </div>
        <ThemeSwitch />
        <button class="btn-logout" @click="auth.logout()"><Icon name="logout" /> {{ t('auth.logout') }}</button>
      </div>
    </aside>

    <!-- Main -->
    <main class="main-content" :inert="menuOpen">
      <div v-if="server!==version && server!==null" class="notice" role="status">{{status}}
        <button @click="reload">{{t('fin.reload')}}</button>
      </div>
      <RouterView />
    </main>
  </div>
</template>

<script setup lang="ts">
import Icon from '@/components/ui/Icon.vue'
import ThemeSwitch from '@/components/ui/ThemeSwitch.vue'
import { nextTick, computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink, RouterView, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useInbox } from '@/stores/inbox'
import { useBookingsStore } from '@/stores/bookings'

const { t } = useI18n()
const auth = useAuthStore()
const inbox=useInbox()
let poll:number
function refreshInbox(){if(!document.hidden)inbox.refresh()}
const bookingsStore = useBookingsStore()
const router = useRouter()
const menuOpen = ref(false)
const version=__CRM_VERSION__
const server=ref<string|null>(null)
const status=computed(()=>server.value===null?t('common.loading'):server.value
  ? t('fin.versions',{web:version,api:server.value}) : t('fin.offline'))
function reload(){ window.location.reload() }
let running=false
async function checkVersion(){
  if(running)return
  running=true
  try{
    const response=await fetch('/api/health',{cache:'no-store',signal:AbortSignal.timeout(6000)})
    server.value=response.ok?(await response.json()).version||'':''
  }catch{server.value=''}finally{running=false}
}
let timer:number

const smallScreen = window.matchMedia('(max-width: 768px)')
const mobile = ref(smallScreen.matches)
const toggle = ref<HTMLButtonElement>()
const dismiss = ref<HTMLButtonElement>()
function toggleMenu() {
  if (menuOpen.value) return closeMenu()
  menuOpen.value = true
  nextTick(() => dismiss.value?.focus())
}
function closeMenu() {
  if (!menuOpen.value) return
  menuOpen.value = false
  nextTick(() => toggle.value?.focus())
}
function onResize() {
  mobile.value = smallScreen.matches
  closeMenu()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') closeMenu()
}
const removeHook = router.afterEach(closeMenu)
onMounted(() => {
  smallScreen.addEventListener('change', onResize)
  window.addEventListener('keydown', onKey)
})
onUnmounted(() => {
  removeHook()
  smallScreen.removeEventListener('change', onResize)
  window.removeEventListener('keydown', onKey)
})

const initials = computed(() => {
  const name = auth.master?.name || ''
  return name.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase()
})

const botRunning = computed(() => auth.master?.botIsRunning)

onMounted(() => {
  refreshInbox()
  poll=window.setInterval(refreshInbox,30000)
  document.addEventListener('visibilitychange',refreshInbox)
  checkVersion()
  timer=window.setInterval(checkVersion,60000)
  window.addEventListener('focus',checkVersion)
  bookingsStore.fetchBookings()
  bookingsStore.connectSocket()
})

onUnmounted(() => {
  clearInterval(poll)
  document.removeEventListener('visibilitychange',refreshInbox)
  inbox.clear()
  clearInterval(timer)
  window.removeEventListener('focus',checkVersion)
  bookingsStore.disconnectSocket()
})
</script>

<style scoped>
.brand{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.version{font:600 11px monospace;padding:3px 6px;border-radius:6px;color:var(--gold);background:var(--warning-bg)}
.version.matched{color:var(--green);background:var(--success-bg)}
.notice{padding:10px 20px;color:var(--gold);background:var(--warning-bg)}
.notice button{cursor:pointer;background:transparent;color:inherit;border:0;text-decoration:underline}
.layout { display: flex; min-height: 100vh; background: var(--bg); color: var(--text); }

.sidebar {
  width: 262px; flex-shrink: 0;
  background: var(--surface);
  border-right: 1px solid rgba(var(--overlay),0.07);
  display: flex; flex-direction: column;
  position: sticky; top: 0; height: 100dvh;
  font-family: system-ui, sans-serif;
}

.sidebar-logo { padding: 24px 20px 16px; border-bottom: 1px solid rgba(var(--overlay),0.07); }
.logo-text { display:flex; align-items:center; gap:9px; font-size:19px; font-weight:700; letter-spacing:-.4px; }
.logo-sub { font-size: 10px; color: var(--muted); letter-spacing: 1.5px; text-transform: uppercase; }

.sidebar-master {
  padding: 16px 20px; border-bottom: 1px solid rgba(var(--overlay),0.07);
  display: flex; align-items: center; gap: 10px;
}
.avatar {
  width: 38px; height: 38px; border-radius: 50%;
  background: var(--bz-tint); color:var(--accent2);
  display: flex; align-items: center; justify-content: center;
  font-size: 14px; font-weight: 600; flex-shrink: 0;
}
.master-name { font-size: 13px; font-weight: 600; }
.master-role { font-size: 11px; color: var(--muted); }

.sidebar-nav { overflow-y:auto; padding: 12px 8px; flex: 1; display: flex; flex-direction: column; gap: 2px; }
.nav-item {
  display: flex; align-items: center; gap: 10px;
  padding: 9px 14px; border-radius: 10px;
  font-size: 13px; color: var(--light);
  text-decoration: none;
  transition: all 0.15s;
  border: 1px solid transparent;
}
.nav-item:hover { background: var(--surface2); color: var(--text); }
.nav-item.router-link-active {
  background: var(--bz-tint); box-shadow:inset 3px 0 var(--bz-accent);
  color: var(--accent2);
  border-color: rgba(124,106,255,0.2);
}
.badge {
  margin-left: auto; background:var(--accent); color: white;
  font-size: 10px; font-weight: 600; padding: 2px 7px;
  border-radius: 20px; min-width: 20px; text-align: center;
}
.mobile-header .badge{margin-right:4px;color:white;text-decoration:none;display:grid;place-items:center;min-width:36px;border-radius:10px;padding:4px}
.bot-badge { background:var(--accent);color:white; }

.sidebar-bottom { padding: 16px; border-top: 1px solid rgba(var(--overlay),0.07); }
.tg-link {
  display: flex; align-items: center; gap: 8px;
  padding: 10px 12px; border-radius: 10px;
  background: rgba(41,182,246,0.1);
  border: 1px solid rgba(41,182,246,0.2);
  color: var(--info-color); font-size: 12px; font-weight: 500; margin-bottom: 8px;
}
.btn-logout {
  width: 100%; padding: 9px; border-radius: 10px;
  background: transparent; border: 1px solid rgba(var(--overlay),0.07);
  color: var(--muted); font-size: 12px; cursor: pointer;
  transition: all 0.15s;
}
.btn-logout:hover { background: rgba(248,113,113,0.1); color: var(--red); border-color: rgba(248,113,113,0.2); }

.main-content { flex: 1; min-width: 0; overflow-y: auto; }

/* Mobile Header */
.mobile-header {
  display: none;
  position: sticky;
  top: 0;
  z-index: 100;
  background: var(--surface);
  border-bottom: 1px solid rgba(var(--overlay),0.07);
  padding: 12px 16px;
  align-items: center;
  justify-content: space-between;
}

.mobile-logo .logo-text { font-size:16px; }
.mobile-header { gap:8px; }
.mobile-logo { min-width:0; }
.mobile-header .brand { gap:2px; }
.mobile-header .version { margin-left:36px; }
.menu-toggle { flex:none; }
.sidebar .brand { gap:6px; }
.sidebar-logo { padding:16px 18px; }
.sidebar-logo .version { margin-left:36px; }
.sidebar-logo .logo-sub { display:none; }
.master-name { overflow-wrap:anywhere; }
.sidebar-bottom { display:grid; gap:8px; padding:12px; }
.sidebar-bottom .btn-logout { display:flex; align-items:center; justify-content:center; gap:8px; font-size:14px; }
.sidebar-master { padding:12px 18px; }
.nav-item { font-size:14px; padding:8px 12px; }
@media(max-width:768px){ .mobile-header .brand { flex-direction:column; align-items:flex-start; } }
@media(max-height:550px){ .sidebar .sidebar-master,.sidebar .tg-link {display:none} }

.menu-toggle {
  width: 44px;
  height: 44px;
  background: transparent;
  border: 1px solid rgba(var(--overlay),0.1);
  border-radius: 8px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 0;
  transition: all 0.2s;
}

.menu-toggle:hover {
  background: rgba(var(--overlay),0.05);
}

.menu-toggle span {
  display: block;
  width: 20px;
  height: 2px;
  background: var(--light);
  border-radius: 2px;
  transition: all 0.3s;
}

/* Mobile Responsive Styles */
@media (max-width: 768px) {
  .mobile-header {
    display: flex;
  }

  .sidebar {
    position: fixed;
    top: 0;
    left: -100%;
    width: 280px;
    height: 100vh;
    z-index: 200;
    transition: left 0.3s ease;
    box-shadow: 2px 0 20px rgba(0,0,0,0.5);
  }

  .sidebar.menu-open {
    left: 0;
  }

  .layout {
    flex-direction: column;
  }

  .main-content {
    padding-top: 0;
  }

  .sidebar-logo {
    padding: 16px 46px 16px 14px;
  }

  .sidebar { height: 100dvh; max-width: 90vw; }
  .shade { position: fixed; inset: 0; z-index: 190; background: #0009; touch-action: none; }
  .dismiss { position:absolute; right:6px; top:6px; background:transparent; color:var(--text); font-size:24px; border:none; width:44px; height:44px; }
  .sidebar-nav { overscroll-behavior:contain; }
  .sidebar-nav a { min-height:44px; }
}

@media (max-width: 480px) {
  .sidebar { width: 260px; }

  .sidebar-master {
    padding: 12px 16px;
  }

  .avatar {
    width: 34px;
    height: 34px;
    font-size: 12px;
  }

  .master-name {
    font-size: 12px;
  }

  .nav-item {
    padding: 8px 12px;
    font-size: 12px;
  }

  .btn-logout {
    font-size: 11px;
    padding: 8px;
  }
}
</style>
