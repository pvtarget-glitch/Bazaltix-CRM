import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'Login',
      component: () => import('@/views/LoginView.vue'),
      meta: { public: true },
    },
    {
      path: '/register',
      name: 'Register',
      component: () => import('@/views/RegisterView.vue'),
      meta: { public: true },
    },
    {
      path: '/',
      component: () => import('@/views/DashboardLayout.vue'),
      meta: { requiresAuth: true },
      children: [
        { path: 'inbox', component: () => import('@/views/InboxView.vue') },
        { path: 'orders', component: () => import('@/views/TeamView.vue') },
        { path: 'calendar', component: () => import('@/views/CalendarView.vue') },
        { path: 'stock', component: () => import('@/components/StockPanel.vue') },
        { path: 'cms', component: () => import('@/views/CmsView.vue') },
        { path: 'reports', component: () => import('@/views/ReportsView.vue') },
        { path: 'finance', component: () => import('@/views/FinanceView.vue') },
        { path: 'team', component: () => import('@/views/TeamView.vue') },
        { path: '', redirect: '/orders' },
        { path: 'dashboard', name: 'Dashboard', component: () => import('@/views/DashboardView.vue') },
        { path: 'schedule', name: 'Schedule', component: () => import('@/views/ScheduleView.vue') },
        { path: 'bookings', name: 'Bookings', component: () => import('@/views/BookingsView.vue') },
        { path: 'slots', name: 'Slots', component: () => import('@/views/SlotsView.vue') },
        { path: 'clients', name: 'Clients', component: () => import('@/views/ClientsView.vue') },
        { path: 'services', name: 'Services', component: () => import('@/views/ServicesView.vue') },
        { path: 'bot', name: 'Bot', component: () => import('@/views/BotSettingsView.vue') },
        { path: 'settings', name: 'Settings', component: () => import('@/views/SettingsView.vue') },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()

  if (!to.meta.public && !auth.isAuthenticated) {
    await auth.fetchMe()
    if (!auth.isAuthenticated) return '/login'
  }

  if (['/cms','/reports','/finance'].includes(to.path) && auth.master?.role!=='owner') return '/orders'
  if (to.meta.public && auth.isAuthenticated) {
    return '/dashboard'
  }
})

export default router
