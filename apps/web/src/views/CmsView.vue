<script setup lang="ts">
import {ref,onMounted} from 'vue'
import {useI18n} from 'vue-i18n'
import {useAuthStore} from '@/stores/auth'
import api from '@/api'

type Status={link:{assignee:string;since:string;lastCheck:string|null}|null;members:{id:string;name:string}[];imported:number}
const {t,locale}=useI18n()
const me=useAuthStore().master
const state=ref<Status>()
const assignee=ref(me.id)
const busy=ref(false)
const failed=ref(false)
const token=ref('')
const copied=ref(false)
const origin=window.location.origin
async function refresh(){
  const {data}=await api.get<Status>('/cms')
  state.value=data
  assignee.value=data.members.some(m=>m.id===data.link?.assignee)?data.link?.assignee:me.id
}
async function run(action:'connect'|'disconnect'|'refresh'){
  if(busy.value)return
  if(action!=='refresh'&&state.value?.link&&!confirm(t('cms.confirm')))return
  busy.value=true
  failed.value=false
  try{
    if(action==='connect'){
      token.value=(await api.post('/cms/connect',{assignee:assignee.value})).data.token
      copied.value=false
    }
    if(action==='disconnect'){
      await api.delete('/cms')
      token.value=''
    }
    await refresh()
  }catch{failed.value=true}
  finally{busy.value=false}
}
async function copy(){
  try{await navigator.clipboard.writeText(token.value);copied.value=true}
  catch{document.querySelector<HTMLInputElement>('#cms-token')?.select()}
}
onMounted(()=>run('refresh'))
</script>
<template>
  <div class="cms">
    <header><h1>Bazaltix CMS</h1><button @click="run('refresh')" :disabled="busy">{{t('crm.refresh')}}</button></header>
    <p>{{t('cms.intro')}}</p>
    <p v-if="failed" role="alert">{{t('crm.error')}}</p>
    <section v-if="state">
      <header>
        <h2 :class="{active:state.link}">{{t(state.link?'cms.enabled':'cms.disabled')}}</h2>
        <span>{{t('cms.count')}} · {{state.imported}}</span>
      </header>
      <p v-if="state.link">{{t('cms.check')}} · {{state.link.lastCheck?new Date(state.link.lastCheck).toLocaleString(locale):t('cms.wait')}}</p>
      <label>{{t('crm.assignee')}}
        <select v-model="assignee" :disabled="busy">
          <option v-for="m in state.members" :key="m.id" :value="m.id">{{m.name}} · {{m.id.slice(0,6)}}</option>
        </select>
      </label>
      <p>{{t('cms.routing')}}</p>
      <div class="actions">
        <button class="primary" @click="run('connect')" :disabled="busy">{{t(state.link?'cms.rotate':'cms.connect')}}</button>
        <button v-if="state.link" @click="run('disconnect')" :disabled="busy">{{t('cms.revoke')}}</button>
      </div>
    </section>
    <section v-if="token">
      <h2>{{t('cms.once')}}</h2>
      <input id="cms-token" readonly :value="token" @focus="($event.target as HTMLInputElement).select()" :aria-label="t('cms.once')">
      <div class="actions"><button @click="copy">{{t(copied?'cms.copied':'cms.copy')}}</button>
        <button @click="token=''">{{t('common.close')}}</button></div>
    </section>
    <section>
      <h2>{{t('cms.setup')}}</h2>
      <ol>
        <li>{{t('cms.place')}}</li>
        <li>{{t('cms.configure')}} <code>python3 integrations/bazaltix_cms.py --setup</code>
          <small>{{t('cms.address')}} · {{origin}}</small></li>
        <li>{{t('cms.test')}} <code>python3 integrations/bazaltix_cms.py --check</code></li>
        <li>{{t('cms.run')}} <code>python3 integrations/bazaltix_cms.py</code></li>
      </ol>
      <p>{{t('cms.retention')}}</p>
      <RouterLink to="/orders">{{t('crm.orders')}} →</RouterLink>
    </section>
  </div>
</template>
<style scoped>
.cms{max-width:900px;margin:auto;padding:clamp(16px,3vw,34px);overflow-wrap:anywhere}
header,.actions{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.actions{justify-content:flex-start;margin-top:16px}
h1{font-size:26px}h2{font-size:18px}.active{color:var(--green)}p,small,span{color:var(--muted);line-height:1.55;font-size:14px}
p,li{margin:14px 0}ol{padding-left:20px}section{background:var(--surface);padding:20px;border:1px solid var(--border);border-radius:16px;margin:18px 0}
input,button,select,code{padding:10px 12px;border:1px solid var(--border);color:inherit;background:var(--surface2);border-radius:9px;font-size:14px;max-width:100%}
button,select{cursor:pointer}select,input,code{display:block;width:100%;margin-top:8px}code{color:var(--info-color);background:var(--bg)}
.primary{background:var(--accent);color:white}button:hover{border-color:var(--accent2)}a{color:var(--accent2)}p[role=alert]{color:var(--red)}
</style>
