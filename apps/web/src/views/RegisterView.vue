<template>
  <div class="auth-page">
    <div class="auth-card bz-card">
      <ThemeSwitch class="auth-theme" />
      <div class="logo"><img width="34" height="34" alt="" src="/favicon.svg">Bazaltix CRM</div>
      <form class="auth-form" @submit.prevent="advance">
        <h1 aria-live="polite">{{ step }} / 3 · {{ t('setup.step'+step) }}</h1>
        <progress :value="step" max="3"></progress>
        <template v-if="step===1">
          <label>{{ t('setup.lang') }}
            <select class="form-input" v-model="locale">
              <option value="ru">Русский</option><option value="en">English</option>
            </select>
          </label>
          <label>{{ t('crm.organization') }}
            <input v-model.trim="organization" autocomplete="organization" class="form-input" required minlength="2" maxlength="80">
          </label>
          <p>{{ t('setup.team') }}</p>
        </template>
        <template v-else-if="step===2">
          <label>{{ t('auth.name') }}
            <input class="form-input" v-model.trim="name" autocomplete="name" required minlength="2" maxlength="50">
          </label>
          <label>{{ t('auth.email') }}
            <input class="form-input" v-model.trim="email" type="email" autocomplete="email" required>
          </label>
          <label>{{ t('auth.password') }}
            <input class="form-input" v-model="password" type="password" autocomplete="new-password" required minlength="8" :placeholder="t('auth.passwordMinLength')">
          </label>
        </template>
        <template v-else>
          <p>{{ organization }} · {{ name }}<br>{{ email }}</p>
          <label class="check"><input type="checkbox" v-model="add">{{ t('setup.add') }}</label>
          <template v-if="add">
            <label>{{ t('setup.service') }}
              <input v-model.trim="service.name" class="form-input" required minlength="2" maxlength="100">
            </label>
            <label>{{ t('setup.minutes') }}
              <input v-model.number="service.durationMinutes" class="form-input" type="number" min="15" max="480" required>
            </label>
            <label>{{ t('setup.price') }}
              <input v-model.number="service.price" class="form-input" type="number" min="0" max="99999999" required>
            </label>
          </template>
          <p v-else>{{ t('setup.later') }}</p>
        </template>
        <div v-if="error" class="error" role="alert">{{ error }}</div>
        <button type="submit" class="btn-primary" :disabled="auth.loading">
          {{ auth.loading ? t('common.loading') : step===3 ? t('auth.createAccount') : t('setup.next') }}
        </button>
        <button v-if="step>1" type="button" class="back" :disabled="auth.loading" @click="step--; error=''">{{ t('setup.back') }}</button>
      </form>
      <div class="auth-footer" v-if="!firstRun">
        {{ t('auth.haveAccount') }} <RouterLink to="/login">{{ t('auth.signIn') }}</RouterLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import ThemeSwitch from '@/components/ui/ThemeSwitch.vue'
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { authApi } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useI18n } from 'vue-i18n'

const { t, locale } = useI18n({useScope:'global'})
const auth = useAuthStore()
const router = useRouter()
const firstRun = ref(false)
const step = ref(1)
const organization = ref('')
const name = ref('')
const email = ref('')
const password = ref('')
const error = ref('')
const add = ref(false)
const service = reactive({ name:'', durationMinutes:60, price:0 })

async function checkSetup() {
  const status = await authApi.setup()
  firstRun.value = status.firstRun
  if (!status.registrationOpen && router.currentRoute.value.path === '/register') await router.replace('/login')
}
checkSetup().catch(() => { error.value=t('setup.unavailable') })

async function advance() {
  if (auth.loading) return
  error.value = ''
  if (step.value===2 && new TextEncoder().encode(password.value).length>72) {
    error.value=t('setup.long')
    return
  }
  if (step.value<3) {
    step.value++
    return
  }
  try {
    await auth.register({
      organization:organization.value, name:name.value, email:email.value,
      password:password.value, language:locale.value, service:add.value ? service : undefined
    })
  } catch (e: any) {
    error.value = e.response?.data?.message === 'Email already registered' ? t('setup.used') : t('auth.errors.registrationFailed')
    if (e.response?.status===409) await checkSetup().catch(() => {})
  }
}
</script>
<style scoped>
h1 { font-size:18px; margin:18px 0 0; color:var(--text); }
progress { width:100%; accent-color:var(--accent2); height:6px; }
label { display:grid; gap:7px; color:var(--text); font-size:14px; }
.check { display:flex; align-items:center; min-height:44px; }
p { color:var(--muted); font-size:14px; overflow-wrap:anywhere; }
.back { background:transparent; color:var(--accent2); cursor:pointer; border:none; min-height:44px; }
.auth-form .form-input { min-width:0; width:100%; font-size:16px; }
@media(max-width:480px){ .auth-page .auth-card { padding:24px; } }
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
