<template>
  <div class="page">
    <div class="topbar">
      <h1>{{ t('bot.title') }}</h1>
    </div>

    <div class="content">

      <p style="margin-bottom:18px;color:var(--muted)">{{ t('crm.personalBot',{name:auth.master?.name}) }}</p>
      <p v-if="loading" role="status">{{t('common.loading')}}</p>
      <div v-else-if="failed" role="alert">
        <p>{{t('integrations.failed')}}</p>
        <button class="bz-button" @click="loadStatus">{{t('integrations.retry')}}</button>
      </div>
      <template v-else-if="status">
      <div class="status-card" :class="{ running: status?.isRunning }">
        <div class="status-icon"><Icon :name="status?.isRunning ? 'bot' : 'settings'" style="width:36px;height:36px" /></div>
        <div>
          <div class="status-title">
            {{ status?.isRunning ? t('bot.status.running') : t(status.configured?'integrations.stopped':'bot.status.stopped') }}
          </div>
          <div class="status-sub">
            {{ status?.isRunning
              ? `@${status.username} — ${t('bot.acceptingBookings')}`
              : t('bot.connectDescription') }}
          </div>
        </div>
        <div class="status-badge" :class="status?.isRunning ? 'on' : 'off'">
          {{ status?.isRunning ? t('bot.active') : t('bot.offline') }}
        </div>
      </div>

      <button v-if="status.configured && !status.isRunning" class="btn-danger"
        @click="disconnect" :disabled="disconnecting || connecting">{{ t('bot.actions.stop') }}</button>

      <!-- Connect form -->
      <div class="card" v-if="!status?.isRunning">
        <h2>{{ t('bot.connectTitle') }}</h2>
        <p class="hint">
          {{ t('bot.connectHint') }} <a href="https://t.me/BotFather" target="_blank">@BotFather</a>
        </p>

        <div class="steps">
          <div class="step">
            <div class="step-num">1</div>
            <div>{{ t('bot.info.step1') }}</div>
          </div>
          <div class="step">
            <div class="step-num">2</div>
            <div>{{ t('bot.info.step2') }}</div>
          </div>
          <div class="step">
            <div class="step-num">3</div>
            <div>{{ t('bot.info.step3') }}</div>
          </div>
          <div class="step">
            <div class="step-num">4</div>
            <div>{{ t('bot.info.step4') }}</div>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">{{ t('bot.form.token') }}</label>
          <input
            v-model.trim="token" type="password" autocomplete="off"
            class="form-input"
            :placeholder="t('bot.form.tokenPlaceholder')"
            :disabled="connecting"
          />
        </div>

        <div class="form-group">
          <label class="form-label">{{ t('bot.form.chatId') }}</label>
          <input
            v-model="telegramChatId"
            class="form-input"
            :placeholder="t('bot.form.chatIdPlaceholder')"
          />
          <div class="hint-small">
            {{ t('bot.form.getChatIdHint') }} <a href="https://t.me/userinfobot" target="_blank">@userinfobot</a>
          </div>
        </div>

        <button class="btn-primary" @click="connect" :disabled="!token || connecting || disconnecting">
          {{ connecting ? t('bot.connecting') : t('bot.actions.start') }}
        </button>
      </div>

      <!-- Running state -->
      <div v-else class="card">
        <h2>{{ t('bot.managementTitle') }}</h2>

        <div class="info-row">
          <span>{{ t('bot.botUsername') }}</span>
          <strong>@{{ status.username }}</strong>
        </div>
        <div class="info-row">
          <span>{{ t('bot.clientLink') }}</span>
          <a :href="`https://t.me/${status.username}`" target="_blank" class="tg-link-btn">
            t.me/{{ status.username }} <Icon name="open" />
          </a>
        </div>

        <div class="qr-hint">
          {{ t('bot.shareLink') }}
        </div>

        <div style="margin-top: 24px;">
          <button class="btn-danger" @click="disconnect" :disabled="disconnecting">
            {{ disconnecting ? t('common.loading') : t('bot.actions.stop') }}
          </button>
        </div>
      </div>

      </template>

      <!-- Bot flow preview -->
      <div class="card">
        <h2>{{ t('bot.previewTitle') }}</h2>
        <div class="bot-preview">
          <div class="phone-frame">
            <div class="phone-msg bot">
              {{ t('bot.preview.greeting') }}<br>{{ t('bot.preview.selectAction') }}
              <div class="inline-btns">
                <div class="inline-btn active">📅 {{ t('bot.preview.book') }}</div>
                <div class="inline-btn">📋 {{ t('bot.preview.myBookings') }}</div>
                <div class="inline-btn">❓ {{ t('bot.preview.help') }}</div>
              </div>
            </div>
            <div class="phone-msg user">📅 {{ t('bot.preview.book') }}</div>
            <div class="phone-msg bot">
              📅 {{ t('bot.preview.selectDate') }}
              <div class="date-grid">
                <div class="date-btn">{{ t('bot.preview.mon13') }}</div>
                <div class="date-btn">{{ t('bot.preview.tue14') }}</div>
                <div class="date-btn active">{{ t('bot.preview.thu17') }}</div>
              </div>
            </div>
            <div class="phone-msg user">{{ t('bot.preview.thu17') }}</div>
            <div class="phone-msg bot">
              🕐 {{ t('bot.preview.availableTime') }}
              <div class="time-grid">
                <div class="time-btn">10:00 (60 {{ t('bot.preview.min') }})</div>
                <div class="time-btn">11:30 (60 {{ t('bot.preview.min') }})</div>
              </div>
            </div>
          </div>
        </div>
      </div>

    </div>
  </div>
</template>

<script setup lang="ts">
import Icon from '@/components/ui/Icon.vue'
import { ref, onMounted } from 'vue'
import { botApi, mastersApi, type BotStatus } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const auth = useAuthStore()
const status = ref<BotStatus>()
const failed = ref(false)
const loading = ref(false)
const token = ref('')
const telegramChatId = ref('')
const connecting = ref(false)
const disconnecting = ref(false)

async function loadStatus() {
  loading.value = true
  failed.value = false
  try { status.value = await botApi.getStatus() }
  catch { failed.value = true }
  finally { loading.value = false }
}

async function connect() {
  if (!token.value) return
  connecting.value = true
  try {
    if (telegramChatId.value) {
      await mastersApi.updateMe({ telegramChatId: telegramChatId.value })
    }
    await botApi.connect(token.value)
    await loadStatus()
    await auth.fetchMe()
    token.value = ''
  } catch {
    alert(t('integrations.connectError'))
  } finally {
    connecting.value = false
  }
}

async function disconnect() {
  disconnecting.value = true
  try {
    await botApi.disconnect()
    await loadStatus()
    await auth.fetchMe()
  } catch {
    alert(t('integrations.disconnectError'))
  } finally {
    disconnecting.value = false
  }
}

onMounted(loadStatus)
</script>

<style scoped>
.page { min-height: 100vh; font-family: system-ui, sans-serif; }
.topbar {
  padding: 20px 32px;
  border-bottom: 1px solid rgba(var(--overlay),0.07);
  background: var(--surface);
  position: sticky; top: 0; z-index: 10;
}
.topbar h1 { font-size: 22px; font-weight: 600; }
.content { padding: 28px 32px; display: flex; flex-direction: column; gap: 20px; max-width: 720px; }

.card {
  background: var(--surface); border: 1px solid rgba(var(--overlay),0.07);
  border-radius: 16px; padding: 24px;
}
.card h2 { font-size: 17px; font-weight: 600; margin-bottom: 16px; }

.status-card {
  display: flex; align-items: center; gap: 16px;
  background: var(--surface); border: 1px solid rgba(var(--overlay),0.07);
  border-radius: 16px; padding: 20px;
}
.status-card.running { border-color: rgba(52,211,153,0.2); background: rgba(52,211,153,0.04); }
.status-icon { font-size: 36px; }
.status-title { font-size: 16px; font-weight: 600; }
.status-sub { font-size: 13px; color: var(--muted); margin-top: 2px; }
.status-badge {
  margin-left: auto; padding: 5px 12px; border-radius: 20px;
  font-size: 11px; font-weight: 700; letter-spacing: 1px;
}
.status-badge.on { background: rgba(52,211,153,0.15); color: var(--green); border: 1px solid rgba(52,211,153,0.3); }
.status-badge.off { background: rgba(var(--overlay),0.05); color: var(--muted); border: 1px solid rgba(var(--overlay),0.1); }

.hint { font-size: 13px; color: var(--muted); margin-bottom: 20px; line-height: 1.5; }
.hint a { color: var(--info-color); }
.hint-small { font-size: 11px; color: var(--muted); margin-top: 6px; }
.hint-small a { color: var(--info-color); }

.steps { display: flex; flex-direction: column; gap: 10px; margin-bottom: 20px; }
.step {
  display: flex; align-items: center; gap: 12px;
  font-size: 13px; color: var(--light);
}
.step-num {
  width: 24px; height: 24px; border-radius: 50%;
  background: rgba(124,106,255,0.2); color: var(--accent2);
  display: flex; align-items: center; justify-content: center;
  font-size: 12px; font-weight: 600; flex-shrink: 0;
}

.form-group { margin-bottom: 16px; }
.form-label { display: block; font-size: 11px; color: var(--muted); margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.6px; }
.form-input {
  width: 100%; background: var(--surface2); border: 1px solid rgba(var(--overlay),0.07);
  border-radius: 10px; padding: 11px 14px; font-size: 14px; color: var(--text);
  font-family: system-ui, sans-serif; outline: none;
  transition: border-color 0.2s;
}
.form-input:focus { border-color: var(--accent); box-shadow: 0 0 0 3px rgba(124,106,255,0.15); }
.form-input:disabled { opacity: 0.5; }

.btn-primary {
  padding: 11px 24px; border-radius: 10px;
  background:var(--accent);
  color: white; font-size: 14px; font-weight: 500;
  border: none; cursor: pointer; transition: all 0.2s;
  font-family: system-ui, sans-serif;
}
.btn-primary:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 6px 24px rgba(124,106,255,0.4); }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }

.btn-danger {
  padding: 10px 20px; border-radius: 10px;
  background: rgba(248,113,113,0.1); color: var(--red);
  border: 1px solid rgba(248,113,113,0.2); cursor: pointer;
  font-size: 13px; font-weight: 500;
  transition: all 0.2s; font-family: system-ui, sans-serif;
}
.btn-danger:hover:not(:disabled) { background: rgba(248,113,113,0.2); }
.btn-danger:disabled { opacity: 0.5; }

.info-row {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 0; border-bottom: 1px solid rgba(var(--overlay),0.07);
  font-size: 13px; color: var(--muted);
}
.info-row strong { color: var(--text); }
.tg-link-btn { color: var(--info-color); text-decoration: none; font-weight: 500; }

.qr-hint {
  margin-top: 16px; padding: 12px 14px;
  background: rgba(41,182,246,0.08); border: 1px solid rgba(41,182,246,0.15);
  border-radius: 10px; font-size: 13px; color: var(--info-color);
}

/* Bot preview */
.bot-preview { display: flex; justify-content: center; padding: 16px 0; }
.phone-frame {
  width: 280px; background: var(--surface); border-radius: 16px;
  padding: 16px; display: flex; flex-direction: column; gap: 8px;
  border: 1px solid rgba(var(--overlay),0.07);
}
.phone-msg {
  padding: 10px 12px; border-radius: 12px;
  font-size: 12px; line-height: 1.4; max-width: 220px;
}
.phone-msg.bot { background: var(--surface2); color: var(--light); align-self: flex-start; border-radius: 4px 12px 12px 12px; }
.phone-msg.user { background:var(--accent); color: white; align-self: flex-end; border-radius: 12px 4px 12px 12px; }
.inline-btns { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.inline-btn {
  padding: 5px 10px; border-radius: 8px; font-size: 11px;
  background: rgba(var(--overlay),0.08); color: var(--accent2); cursor: pointer;
  border: 1px solid rgba(124,106,255,0.2);
}
.inline-btn.active { background: rgba(124,106,255,0.2); }
.date-grid, .time-grid { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
.date-btn, .time-btn {
  padding: 5px 9px; border-radius: 7px; font-size: 11px;
  background: rgba(var(--overlay),0.05); color: var(--light);
  border: 1px solid rgba(var(--overlay),0.08);
}
.date-btn.active { background: rgba(124,106,255,0.25); color: var(--accent2); border-color: rgba(124,106,255,0.3); }

/* Tablet Responsive */
@media (max-width: 1024px) {
  .topbar {
    padding: 16px 24px;
  }

  .content {
    padding: 24px;
    max-width: 100%;
  }

  .phone-frame {
    width: 260px;
  }
}

/* Mobile Responsive */
@media (max-width: 768px) {
  .topbar {
    padding: 16px 20px;
  }

  .topbar h1 {
    font-size: 20px;
  }

  .content {
    padding: 20px 16px;
    gap: 16px;
  }

  .card {
    padding: 20px;
  }

  .card h2 {
    font-size: 16px;
    margin-bottom: 14px;
  }

  .status-card {
    flex-wrap: wrap;
    padding: 18px;
    gap: 12px;
  }

  .status-icon {
    font-size: 32px;
  }

  .status-title {
    font-size: 15px;
  }

  .status-sub {
    font-size: 12px;
  }

  .status-badge {
    width: 100%;
    text-align: center;
    margin-left: 0;
  }

  .hint {
    font-size: 12px;
    margin-bottom: 16px;
  }

  .steps {
    gap: 8px;
    margin-bottom: 16px;
  }

  .step {
    font-size: 12px;
    gap: 10px;
  }

  .step-num {
    width: 22px;
    height: 22px;
    font-size: 11px;
  }

  .form-input {
    padding: 10px 13px;
    font-size: 13px;
  }

  .btn-primary {
    width: 100%;
    padding: 10px 20px;
    font-size: 13px;
    justify-content: center;
  }

  .btn-danger {
    width: 100%;
    padding: 9px 18px;
    font-size: 12px;
    justify-content: center;
  }

  .info-row {
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    padding: 10px 0;
  }

  .qr-hint {
    margin-top: 14px;
    padding: 10px 12px;
    font-size: 12px;
  }

  .phone-frame {
    width: 100%;
    max-width: 300px;
  }

  .phone-msg {
    font-size: 11px;
    padding: 9px 11px;
  }

  .inline-btn {
    font-size: 10px;
    padding: 4px 9px;
  }

  .date-btn,
  .time-btn {
    font-size: 10px;
    padding: 4px 8px;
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

  .content {
    padding: 16px 12px;
    gap: 14px;
  }

  .card {
    padding: 18px;
    border-radius: 12px;
  }

  .card h2 {
    font-size: 15px;
    margin-bottom: 12px;
  }

  .status-card {
    padding: 16px;
    gap: 10px;
  }

  .status-icon {
    font-size: 28px;
  }

  .status-title {
    font-size: 14px;
  }

  .status-sub {
    font-size: 11px;
  }

  .status-badge {
    padding: 4px 10px;
    font-size: 10px;
  }

  .hint {
    font-size: 11px;
    margin-bottom: 14px;
  }

  .hint-small {
    font-size: 10px;
  }

  .steps {
    gap: 7px;
    margin-bottom: 14px;
  }

  .step {
    font-size: 11px;
  }

  .step-num {
    width: 20px;
    height: 20px;
    font-size: 10px;
  }

  .form-group {
    margin-bottom: 14px;
  }

  .form-label {
    font-size: 10px;
    margin-bottom: 7px;
  }

  .form-input {
    padding: 9px 12px;
    font-size: 13px;
    border-radius: 8px;
  }

  .btn-primary {
    padding: 9px 18px;
    font-size: 13px;
    border-radius: 8px;
  }

  .btn-danger {
    padding: 8px 16px;
    font-size: 12px;
    border-radius: 8px;
  }

  .info-row {
    font-size: 12px;
    padding: 9px 0;
  }

  .qr-hint {
    padding: 9px 11px;
    font-size: 11px;
  }

  .bot-preview {
    padding: 12px 0;
  }

  .phone-frame {
    padding: 14px;
    gap: 7px;
  }

  .phone-msg {
    font-size: 10px;
    padding: 8px 10px;
  }

  .inline-btns {
    gap: 5px;
    margin-top: 7px;
  }

  .inline-btn {
    font-size: 9px;
    padding: 4px 8px;
  }

  .date-grid,
  .time-grid {
    gap: 4px;
    margin-top: 7px;
  }

  .date-btn,
  .time-btn {
    font-size: 9px;
    padding: 4px 7px;
  }
}
</style>
