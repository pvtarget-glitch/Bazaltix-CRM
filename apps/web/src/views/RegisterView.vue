<template>
  <div class="auth-page">
    <div class="auth-card">
      <div class="logo">Bazaltix CRM</div>
      <div class="logo-sub">{{ t('auth.registerSubtitle') }}</div>

      <form @submit.prevent="handleRegister" class="auth-form">
        <label class="form-group"><span class="form-label">{{ t("crm.organization") }}</span><input v-model.trim="organization" class="form-input" required minlength="2" maxlength="80" /></label>
        <div class="form-group">
          <label class="form-label">{{ t('auth.name') }}</label>
          <input v-model="name" type="text" class="form-input" :placeholder="t('auth.namePlaceholder')" required />
        </div>
        <div class="form-group">
          <label class="form-label">{{ t('auth.email') }}</label>
          <input v-model="email" type="email" class="form-input" :placeholder="t('auth.emailPlaceholder')" required />
        </div>
        <div class="form-group">
          <label class="form-label">{{ t('auth.password') }}</label>
          <input v-model="password" type="password" class="form-input" :placeholder="t('auth.passwordMinLength')" required minlength="8" />
        </div>
        <div v-if="error" class="error">{{ error }}</div>
        <button type="submit" class="btn-primary" :disabled="auth.loading">
          {{ auth.loading ? '⏳...' : t('auth.createAccount') }}
        </button>
      </form>

      <div class="auth-footer">
        {{ t('auth.haveAccount') }} <RouterLink to="/login">{{ t('auth.signIn') }}</RouterLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const auth = useAuthStore()
const organization = ref('')
const name = ref('')
const email = ref('')
const password = ref('')
const error = ref('')

async function handleRegister() {
  error.value = ''
  try {
    await auth.register(organization.value, name.value, email.value, password.value)
  } catch (e: any) {
    error.value = e.response?.data?.message || t('auth.errors.registrationFailed')
  }
}
</script>

<style scoped>
/* Same styles as Login - reuse via shared CSS or copy */
.auth-page {
  min-height: 100vh; display: flex; align-items: center; justify-content: center;
  background: #0d0f14;
  background-image: linear-gradient(rgba(124,106,255,0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(124,106,255,0.03) 1px, transparent 1px);
  background-size: 40px 40px;
}
.auth-card {
  width: min(94vw, 410px); background: #14171f; border: 1px solid rgba(255,255,255,0.07);
  border-radius: 20px; padding: 40px; box-shadow: 0 20px 60px rgba(0,0,0,0.5);
}
.logo {
  font-size: 28px; font-weight: 700; text-align: center;
  background: linear-gradient(135deg, #a78bfa, #f5c04a);
  -webkit-background-clip: text; -webkit-text-fill-color: transparent; margin-bottom: 4px;
}
.logo-sub { text-align: center; font-size: 13px; color: #7a7f94; margin-bottom: 28px; }
.auth-form { display: flex; flex-direction: column; gap: 14px; }
.form-group { display: flex; flex-direction: column; gap: 6px; }
.form-label { font-size: 11px; color: #7a7f94; text-transform: uppercase; letter-spacing: 0.6px; }
.form-input {
  background: #1a1e28; border: 1px solid rgba(255,255,255,0.07); border-radius: 10px;
  padding: 11px 14px; font-size: 14px; color: #f0f0f5;
  font-family: 'DM Sans', sans-serif; outline: none; transition: border-color 0.2s;
}
.form-input:focus { border-color: #7c6aff; box-shadow: 0 0 0 3px rgba(124,106,255,0.15); }
.error { font-size: 12px; color: #f87171; padding: 8px 12px; background: rgba(248,113,113,0.1); border-radius: 8px; }
.btn-primary {
  padding: 12px; border-radius: 10px; background: linear-gradient(135deg, #7c6aff, #6d5ce7);
  color: white; font-size: 14px; font-weight: 500; border: none; cursor: pointer;
  transition: all 0.2s; font-family: 'DM Sans', sans-serif; margin-top: 4px;
}
.btn-primary:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 6px 24px rgba(124,106,255,0.4); }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
.auth-footer { text-align: center; font-size: 13px; color: #7a7f94; margin-top: 20px; }
.auth-footer a { color: #a78bfa; text-decoration: none; }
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
