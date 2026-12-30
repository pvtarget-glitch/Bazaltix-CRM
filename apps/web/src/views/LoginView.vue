<template>
  <div class="auth-page">
    <div class="auth-card bz-card">
      <ThemeSwitch class="auth-theme" />
      <div class="logo"><img width="34" height="34" alt="" src="/favicon.svg">Bazaltix CRM</div>
      <div class="logo-sub">{{ t('auth.loginSubtitle') }}</div>

      <form @submit.prevent="handleLogin" class="auth-form">
        <div class="form-group">
          <label class="form-label">{{ t('auth.email') }}</label>
          <input v-model="email" type="email" class="form-input" :placeholder="t('auth.emailPlaceholder')" required />
        </div>
        <div class="form-group">
          <label class="form-label">{{ t('auth.password') }}</label>
          <input v-model="password" type="password" class="form-input" :placeholder="t('auth.passwordPlaceholder')" required />
        </div>
        <div v-if="error" class="error">{{ error }}</div>
        <button type="submit" class="btn-primary" :disabled="auth.loading">
          {{ auth.loading ? t('auth.loggingIn') : t('auth.signIn') }}
        </button>
      </form>

      <div v-if="open" class="auth-footer">
        {{ t('auth.noAccount') }} <RouterLink to="/register">{{ t('auth.signUp') }}</RouterLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import ThemeSwitch from '@/components/ui/ThemeSwitch.vue'
import { authApi } from '@/api'
import { useRouter } from 'vue-router'
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const auth = useAuthStore()
const open = ref(false)
const router = useRouter()
authApi.setup().then(status => {
  open.value = status.registrationOpen
  if (status.firstRun && open.value && router.currentRoute.value.path === '/login') {
    router.replace('/register')
  }
}).catch(() => { open.value = true })
const email = ref('')
const password = ref('')
const error = ref('')

async function handleLogin() {
  error.value = ''
  try {
    await auth.login(email.value, password.value)
  } catch (e: any) {
    error.value = e.response?.data?.message || t('auth.errors.invalidCredentials')
  }
}
</script>

<style scoped>
.auth-page {
  min-height: 100vh; display: flex; align-items: center; justify-content: center;
  background: var(--bg);
  background-image: linear-gradient(rgba(124,106,255,0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(124,106,255,0.03) 1px, transparent 1px);
  background-size: 40px 40px;
}
.auth-card {
  width: min(94vw, 410px); background: var(--surface); border: 1px solid rgba(var(--overlay),0.07);
  border-radius: 20px; padding: 40px; box-shadow: 0 20px 60px rgba(0,0,0,0.5);
}
.auth-theme { margin:0 auto 20px; }
.logo { display:flex; gap:10px; align-items:center; justify-content:center; font-size:24px; font-weight:700; margin-bottom:8px; }
.logo-sub { text-align: center; font-size: 13px; color: var(--muted); margin-bottom: 28px; }
.auth-form { display: flex; flex-direction: column; gap: 14px; }
.form-group { display: flex; flex-direction: column; gap: 6px; }
.form-label { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.6px; }
.form-input {
  background: var(--surface2); border: 1px solid rgba(var(--overlay),0.07); border-radius: 10px;
  padding: 11px 14px; font-size: 14px; color: var(--text);
  font-family: system-ui, sans-serif; outline: none; transition: border-color 0.2s;
}
.form-input:focus { border-color: var(--accent); box-shadow: 0 0 0 3px rgba(124,106,255,0.15); }
.error { font-size: 12px; color: var(--red); padding: 8px 12px; background: rgba(248,113,113,0.1); border-radius: 8px; }
.btn-primary {
  padding: 12px; border-radius: 10px; background:var(--accent);
  color: white; font-size: 14px; font-weight: 500; border: none; cursor: pointer;
  transition: all 0.2s; font-family: system-ui, sans-serif; margin-top: 4px;
}
.btn-primary:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 6px 24px rgba(124,106,255,0.4); }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
.auth-footer { text-align: center; font-size: 13px; color: var(--muted); margin-top: 20px; }
.auth-footer a { color: var(--accent2); text-decoration: none; }
.auth-footer a:hover { text-decoration: underline; }

/* Mobile Responsive */
@media (max-width: 768px) {
  .auth-page {
    padding: 20px;
    background-size: 30px 30px;
  }

  .auth-card {
    width: 100%;
    max-width: 400px;
    padding: 32px 28px;
  }

  .logo {
    font-size: 26px;
  }

  .logo-sub {
    font-size: 12px;
    margin-bottom: 24px;
  }

  .auth-form {
    gap: 12px;
  }

  .form-input {
    padding: 10px 13px;
    font-size: 13px;
  }

  .btn-primary {
    padding: 11px;
    font-size: 13px;
  }

  .auth-footer {
    font-size: 12px;
    margin-top: 18px;
  }
}

/* Small Mobile */
@media (max-width: 480px) {
  .auth-page {
    padding: 16px;
    background-size: 25px 25px;
  }

  .auth-card {
    padding: 28px 20px;
    border-radius: 16px;
  }

  .logo {
    font-size: 24px;
  }

  .logo-sub {
    font-size: 11px;
    margin-bottom: 20px;
  }

  .auth-form {
    gap: 10px;
  }

  .form-label {
    font-size: 10px;
  }

  .form-input {
    padding: 9px 12px;
    font-size: 13px;
    border-radius: 8px;
  }

  .error {
    font-size: 11px;
    padding: 7px 10px;
  }

  .btn-primary {
    padding: 10px;
    font-size: 13px;
    border-radius: 8px;
  }

  .auth-footer {
    font-size: 11px;
    margin-top: 16px;
  }
}
</style>
