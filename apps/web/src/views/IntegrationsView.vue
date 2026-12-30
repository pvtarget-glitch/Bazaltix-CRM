<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { botApi, cmsStatus, type BotStatus, type CmsStatus } from '@/api'
import BzButton from '@/foundation/BzButton.vue'
import Icon from '@/components/ui/Icon.vue'

const { t, locale } = useI18n()
const auth = useAuthStore()
const owner = computed(() => auth.master?.role === 'owner')
const bot = ref<BotStatus | null>()
const cms = ref<CmsStatus | null>()
const busy = ref(false)
const assignee = computed(() => cms.value?.members.find(m => m.id === cms.value?.link?.assignee))
const checked = computed(() => cms.value?.link?.lastCheck
  ? new Date(cms.value.link.lastCheck).toLocaleString(locale.value)
  : t('cms.wait'))

async function refresh() {
  if (busy.value) return
  busy.value = true
  bot.value = cms.value = undefined
  try {
    await Promise.all([
      botApi.getStatus().then(data => bot.value = data, () => bot.value = null),
      owner.value && cmsStatus().then(data => cms.value = data, () => cms.value = null)
    ])
  } finally { busy.value = false }
}
onMounted(refresh)
</script>

<template>
  <section class="hub">
    <header>
      <h1>{{ t('integrations.title') }}</h1>
      <BzButton :disabled="busy" @click="refresh">{{ t(busy?'common.loading':'crm.refresh') }}</BzButton>
    </header>
    <p>{{ t(owner?'integrations.overview':'integrations.personal') }}</p>
    <div class="connections" :aria-busy="busy">
      <article class="bz-card telegram">
        <div class="heading">
          <span class="mark"><Icon name="bot" /></span>
          <div><h2>Telegram</h2><small>{{ t('integrations.account') }} · {{ auth.master?.name }}</small></div>
        </div>
        <p>{{ t('integrations.telegram') }}</p>
        <div role="status">
          <span v-if="bot === undefined">{{t('common.loading')}}</span>
          <span v-else-if="bot === null" class="bz-error">{{t('integrations.failed')}}</span>
          <span v-else-if="bot.isRunning" class="bz-success">{{t('integrations.running')}} · @{{bot.username}}</span>
          <span v-else-if="bot.configured" class="bz-warning">{{t('integrations.stopped')}}</span>
          <span v-else>{{t('integrations.off')}}</span>
        </div>
        <RouterLink class="bz-button" to="/integrations/telegram">{{t('integrations.manage')}}</RouterLink>
      </article>
      <article v-if="owner" class="bz-card website">
        <div class="heading">
          <span class="mark"><Icon name="cms" /></span>
          <div><h2>Bazaltix CMS</h2><small>{{t('integrations.company')}}</small></div>
        </div>
        <p>{{ t('integrations.website') }}</p>
        <div role="status">
          <span v-if="cms === undefined">{{t('common.loading')}}</span>
          <span v-else-if="cms === null" class="bz-error">{{t('integrations.failed')}}</span>
          <template v-else>
            <span :class="{'bz-success':cms.link}">{{t(cms.link?'cms.enabled':'cms.disabled')}}</span>
            <small v-if="cms.link">{{ t('cms.check') }} · {{checked}}</small>
            <small v-if="cms.link">{{t('crm.assignee')}} · {{assignee?.name || t('crm.owner')}}</small>
            <small>{{t('cms.count')}} · {{cms.imported}}</small>
          </template>
        </div>
        <RouterLink class="bz-button" to="/integrations/cms">{{t('integrations.manage')}}</RouterLink>
      </article>
    </div>
    <aside v-if="owner" class="bz-card"><div><h2>{{t("exchange.title")}}</h2><small>{{t("exchange.intro")}}</small></div><RouterLink class="bz-button" to="/integrations/api">{{t("integrations.manage")}}</RouterLink></aside>
    <details class="bz-card" v-if="owner">
      <summary>{{t('integrations.api')}}</summary>
      <p>{{t('integrations.scope')}}</p>
      <code>POST /api/cms/pending</code><p>{{t('integrations.pending')}}</p>
      <code>POST /api/cms/requests</code><p>{{t('integrations.requests')}}</p>
      <RouterLink to="/integrations/cms">{{t('integrations.key')}}</RouterLink>
    </details>
  </section>
</template>

<style scoped>
.hub{max-width:1120px;padding:clamp(16px,3vw,38px);overflow-wrap:anywhere}
header,.heading{display:flex;align-items:center;gap:14px}
header{justify-content:space-between;flex-wrap:wrap}
h1{font-size:clamp(22px,3vw,30px)}
h2{font-size:20px}
p,small{color:var(--muted);font-size:14px;line-height:1.55}
p{margin:12px 0 20px}
small{display:block;margin-top:4px;font-weight:400}
.connections{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:16px}
article{display:flex;flex-direction:column;min-width:0}
article:only-child{max-width:520px}
.mark{display:grid;place-items:center;flex:none;width:46px;height:46px;border-radius:12px;background:var(--bz-tint);color:var(--accent2)}
.telegram .mark{background:rgba(41,182,246,.13);color:var(--info-color)}
.mark svg{width:26px;height:26px}
[role=status]{font-size:14px;font-weight:600;margin-bottom:20px}
.bz-button{font-size:14px}
article a{align-self:flex-start;text-decoration:none;margin-top:auto}
aside{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-top:20px}aside a{text-decoration:none}
details{margin-top:20px}
summary{cursor:pointer;font-weight:600}
details a{color:var(--accent2)}
@media(max-width:540px){.bz-card{padding:16px}article a{width:100%;text-align:center}}
</style>
