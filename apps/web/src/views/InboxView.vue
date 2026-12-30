<script setup lang="ts">
import {computed,ref,onMounted} from 'vue'
import {useI18n} from 'vue-i18n'
import {useRouter} from 'vue-router'
import {useInbox} from '@/stores/inbox'
import {useAuthStore} from '@/stores/auth'
import api from '@/api'
import CrmCard from '@/components/CrmCard.vue'

const inbox=useInbox()
const owner=useAuthStore().master.role==='owner'
const router=useRouter()
const {t,locale}=useI18n()
const card=ref<InstanceType<typeof CrmCard>>()
const unreadOnly=ref(false)
const busy=ref(false)
const error=ref(false)
const prefs=ref<{minutes:number;overdue:boolean;stock:boolean}>()
const rows=computed(()=>inbox.items.filter(n=>!unreadOnly.value||!n.seen))
const date=(v:string)=>new Date(v).toLocaleString(locale.value,{dateStyle:'short',timeStyle:'short'})
onMounted(()=>inbox.refresh())
async function change(path:string,body:object={}){
  if(busy.value)return false
  error.value=false
  busy.value=true
  try{
    await api.patch('/inbox/'+path,body)
    await inbox.refresh()
    return true
  }catch{error.value=true;return false}
  finally{busy.value=false}
}
async function open(n:typeof inbox.items[number]){
  if(!n.seen&&!await change(n.id+'/read'))return
  if(n.orderId)card.value?.open('order',n.orderId)
  else router.push({path:'/stock',query:{sku:n.sku}})
}
async function save(){
  if(prefs.value&&await change('settings',prefs.value))prefs.value=undefined
}
</script>
<template>
  <div class="page">
    <CrmCard ref="card" @saved="inbox.refresh()" />
    <header>
      <h1>{{t('inbox.title')}} <span>{{inbox.unread}}</span></h1>
      <button v-if="inbox.settings" @click="prefs=prefs?undefined:{...inbox.settings}">{{t('inbox.settings')}}</button>
    </header>
    <form v-if="prefs" @submit.prevent="save">
      <label>{{t('inbox.before')}}
        <select v-model="prefs.minutes">
          <option v-for="m in [0,15,30,60,120]" :key="m" :value="m">{{m?m+' '+t('bookings.min'):t('inbox.off')}}</option>
        </select>
      </label>
      <label><input type="checkbox" v-model="prefs.overdue"> {{t('inbox.overdue')}}</label>
      <label v-if="owner"><input type="checkbox" v-model="prefs.stock"> {{t('inbox.low')}}</label>
      <button class="primary" :disabled="busy">{{t('common.save')}}</button>
    </form>
    <nav>
      <button :aria-pressed="!unreadOnly" @click="unreadOnly=false">{{t('inbox.all')}}</button>
      <button :aria-pressed="unreadOnly" @click="unreadOnly=true">{{t('inbox.unread')}}</button>
      <button :disabled="!inbox.unread||busy" @click="change('read')">{{t('inbox.readAll')}}</button>
      <button @click="inbox.refresh()">{{t('crm.refresh')}}</button>
    </nav>
    <p v-if="error||inbox.failed" role="alert">{{t('crm.error')}}</p>
    <p v-if="!inbox.settings&&!inbox.failed">{{t('common.loading')}}</p>
    <p v-else-if="!rows.length&&!inbox.failed">{{t('inbox.empty')}}</p>
    <article v-for="n in rows" :key="n.id" :class="{fresh:!n.seen}">
      <button class="detail" :disabled="busy" @click="open(n)">
        <span :class="n.kind">{{t('inbox.'+n.kind)}}</span>
        <strong>{{n.orderId?n.title:n.name+' · '+n.sku}}</strong>
        <small v-if="n.kind==='low'">{{n.balance/1000}} {{t('stock.'+n.unit)}} · {{t('stock.min')}} {{n.minimum/1000}} {{t('stock.'+n.unit)}}</small>
        <small v-else-if="n.startsAt&&n.kind!=='released'">{{t('crm.start')}} · {{date(n.startsAt)}}</small>
      </button>
      <div class="actions">
        <time>{{date(n.createdAt)}}</time>
        <button v-if="!n.seen" :disabled="busy" @click="change(n.id+'/read')">{{t('inbox.read')}}</button>
      </div>
    </article>
    <small v-if="inbox.items.length===100">{{t('inbox.limit')}}</small>
  </div>
</template>
<style scoped>
.page{padding:clamp(16px,3vw,36px);max-width:1050px;margin:auto;overflow-wrap:anywhere}
header,nav,article,.actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:space-between}
header,nav{margin-bottom:20px}nav{justify-content:flex-start}h1{font-size:clamp(21px,3vw,29px)}
span{color:var(--accent2)}button,select{background:var(--surface2);color:inherit;border:1px solid var(--border);font:inherit;border-radius:9px;padding:10px;cursor:pointer;font-size:14px}
button:disabled{opacity:.55;cursor:default}button:enabled:hover,button[aria-pressed=true],.primary{background:var(--bz-tint);border-color:var(--accent2)}
article,form,p{background:var(--surface);padding:16px;border:1px solid var(--border);border-radius:14px;margin-bottom:12px}
.fresh{border-left:4px solid var(--accent2)}.detail{flex:1 1 270px;min-width:0;background:transparent;text-align:left;border:0}
strong,small,label{display:block;margin-top:8px}strong{font-size:16px}label{margin-bottom:14px}
time,small{font-size:13px;color:var(--muted)}.low,.soon{color:var(--gold)}.cancelled,.late,p[role=alert]{color:var(--red)}
@media(max-width:720px){.actions{width:100%}article{padding:12px}.detail{padding:4px}}
</style>
