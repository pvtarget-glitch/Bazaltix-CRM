<template>
  <div class="layout">
    <!-- Mobile Header -->
    <div class="mobile-header">
      <div class="mobile-logo">
        <div class="brand"><span class="logo-text">Bazaltix CRM</span>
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
        <div class="brand"><span class="logo-text">Bazaltix CRM</span>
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
          <span>◉</span> {{ t('inbox.title') }} <span v-if="inbox.unread" class="badge">{{inbox.unread}}</span>
        </RouterLink>
        <RouterLink to="/orders" class="nav-item">▦ {{ t('crm.orders') }}</RouterLink>
        <RouterLink to="/calendar" class="nav-item">▤ {{ t('crm.calendar') }}</RouterLink>
        <RouterLink to="/stock" class="nav-item">◫ {{ t('stock.title') }}</RouterLink>
        <RouterLink v-if="auth.master?.role==='owner'" to="/finance" class="nav-item">₽ {{ t('fin.title') }}</RouterLink>
        <RouterLink v-if="auth.master?.role==='owner'" to="/reports" class="nav-item">▥ {{ t('reports.title') }}</RouterLink>
        <RouterLink to="/team" class="nav-item">◎ {{ t('crm.team') }}</RouterLink>
        <RouterLink to="/dashboard" class="nav-item">
          <span>📅</span> {{ t('nav.dashboard') }}
        </RouterLink>
        <RouterLink to="/bookings" class="nav-item">
          <span>📋</span> {{ t('nav.bookings') }}
          <span v-if="bookingsStore.pending.length" class="badge">
            {{ bookingsStore.pending.length }}
          </span>
        </RouterLink>
        <RouterLink to="/clients" class="nav-item">
          <span>👥</span> {{ t('nav.clients') }}
        </RouterLink>
        <RouterLink to="/services" class="nav-item">
          <span>✨</span> {{ t('nav.services') }}
        </RouterLink>
        <RouterLink to="/slots" class="nav-item">
          <span>🔍</span> {{ t('nav.slots') }}
        </RouterLink>
        <RouterLink to="/schedule" class="nav-item">
          <span>⚙️</span> {{ t('nav.schedule') }}
        </RouterLink>
        <RouterLink to="/bot" class="nav-item">
          <span>🤖</span> {{ t('nav.bot') }}
          <span v-if="botRunning" class="badge bot-badge">ON</span>
        </RouterLink>
        <RouterLink v-if="auth.master?.role==='owner'" to="/cms" class="nav-item">◈ Bazaltix CMS</RouterLink>
        <RouterLink to="/settings" class="nav-item">
          <span>🔧</span> {{ t('nav.settings') }}
        </RouterLink>
      </nav>

      <div class="sidebar-bottom">
        <div v-if="botRunning" class="tg-link">
          <span>✈️</span>
          @{{ auth.master?.telegramBotUsername }}
        </div>
        <button class="btn-logout" @click="auth.logout()">{{ t('auth.logout') }}</button>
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
.version{font:600 11px monospace;padding:3px 6px;border-radius:6px;color:#ffcf80;background:#47371e}
.version.matched{color:#74e4bc;background:#16332f}
.notice{padding:10px 20px;color:#ffcf80;background:#392c18}
.notice button{cursor:pointer;background:transparent;color:inherit;border:0;text-decoration:underline}
.layout { display: flex; min-height: 100vh; background: #0d0f14; color: #f0f0f5; }

.sidebar {
  width: 256px; flex-shrink: 0;
  background: #14171f;
  border-right: 1px solid rgba(255,255,255,0.07);
  display: flex; flex-direction: column;
  position: sticky; top: 0; height: 100vh;
  font-family: 'DM Sans', sans-serif;
}

.sidebar-logo { padding: 24px 20px 16px; border-bottom: 1px solid rgba(255,255,255,0.07); }
.logo-text {
  display: block; font-size: 22px; font-weight: 700;
  background: linear-gradient(135deg, #a78bfa, #f5c04a);
  -webkit-background-clip: text; -webkit-text-fill-color: transparent;
}
.logo-sub { font-size: 10px; color: #7a7f94; letter-spacing: 1.5px; text-transform: uppercase; }

.sidebar-master {
  padding: 16px 20px; border-bottom: 1px solid rgba(255,255,255,0.07);
  display: flex; align-items: center; gap: 10px;
}
.avatar {
  width: 38px; height: 38px; border-radius: 50%;
  background: linear-gradient(135deg, #7c6aff, #f5c04a);
  display: flex; align-items: center; justify-content: center;
  font-size: 14px; font-weight: 600; flex-shrink: 0;
}
.master-name { font-size: 13px; font-weight: 600; }
.master-role { font-size: 11px; color: #7a7f94; }

.sidebar-nav { overflow-y:auto; padding: 12px 8px; flex: 1; display: flex; flex-direction: column; gap: 2px; }
.nav-item {
  display: flex; align-items: center; gap: 10px;
  padding: 9px 14px; border-radius: 10px;
  font-size: 13px; color: #c2c5d6;
  text-decoration: none;
  transition: all 0.15s;
  border: 1px solid transparent;
}
.nav-item:hover { background: #1a1e28; color: #f0f0f5; }
.nav-item.router-link-active {
  background: rgba(124,106,255,0.15);
  color: #a78bfa;
  border-color: rgba(124,106,255,0.2);
}
.badge {
  margin-left: auto; background: #7c6aff; color: white;
  font-size: 10px; font-weight: 600; padding: 2px 7px;
  border-radius: 20px; min-width: 20px; text-align: center;
}
.mobile-header .badge{margin-right:8px;color:white;text-decoration:none;text-align:center;padding:6px}
.bot-badge { background: #229ed9; }

.sidebar-bottom { padding: 16px; border-top: 1px solid rgba(255,255,255,0.07); }
.tg-link {
  display: flex; align-items: center; gap: 8px;
  padding: 10px 12px; border-radius: 10px;
  background: rgba(41,182,246,0.1);
  border: 1px solid rgba(41,182,246,0.2);
  color: #29b6f6; font-size: 12px; font-weight: 500; margin-bottom: 8px;
}
.btn-logout {
  width: 100%; padding: 9px; border-radius: 10px;
  background: transparent; border: 1px solid rgba(255,255,255,0.07);
  color: #7a7f94; font-size: 12px; cursor: pointer;
  transition: all 0.15s;
}
.btn-logout:hover { background: rgba(248,113,113,0.1); color: #f87171; border-color: rgba(248,113,113,0.2); }

.main-content { flex: 1; min-width: 0; overflow-y: auto; }

/* Mobile Header */
.mobile-header {
  display: none;
  position: sticky;
  top: 0;
  z-index: 100;
  background: #14171f;
  border-bottom: 1px solid rgba(255,255,255,0.07);
  padding: 12px 16px;
  align-items: center;
  justify-content: space-between;
}

.mobile-logo .logo-text {
  font-size: 20px;
  font-weight: 700;
  background: linear-gradient(135deg, #a78bfa, #f5c04a);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

.menu-toggle {
  width: 40px;
  height: 40px;
  background: transparent;
  border: 1px solid rgba(255,255,255,0.1);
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
  background: rgba(255,255,255,0.05);
}

.menu-toggle span {
  display: block;
  width: 20px;
  height: 2px;
  background: #c2c5d6;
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
    padding: 20px;
  }

  .sidebar { height: 100dvh; max-width: 90vw; }
  .shade { position: fixed; inset: 0; z-index: 190; background: #0009; touch-action: none; }
  .dismiss { position:absolute; right:6px; top:6px; background:transparent; color:white; font-size:24px; border:none; width:44px; height:44px; }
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
