<script setup lang="ts">
import Icon from '@/components/ui/Icon.vue'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import StockPanel from './StockPanel.vue'
import DeskPanel from './DeskPanel.vue'
import OrderDocuments from './OrderDocuments.vue'
import OrderFinance from './OrderFinance.vue'
import PlanningFields from './PlanningFields.vue'
import { format } from 'date-fns'
import api from '@/api'
import { useAuthStore } from '@/stores/auth'

type Kind = 'order' | 'client'
type Contact = {deskEnabled?:boolean;id:string;firstName:string;lastName:string;phone:string;notes:string}
type Summary = {id:string;title:string;stage:string;createdAt:string}
type Entry = {id:string;createdAt:string;actor:string;changes:Record<string,string>}
type Order = Summary & {
  deskEnabled:boolean
  docsEnabled:boolean
  cmsRequestId:string|null
  startsAt:string|null; endsAt:string|null; bookingId:string|null; client:Contact; revision:number; description:string; assigneeId:string
  members:{id:string;name:string;isActive:boolean}[]; history:Entry[]
}
const emit = defineEmits(['saved','financial'])
const {t,locale} = useI18n()
const me = useAuthStore().master
const modal = ref<HTMLDialogElement>()
const order = ref<Order>()
const client = ref<Contact & {orders:Summary[]}>()
const docsUrl = ref(localStorage.getItem('bazaltix.docs') || 'http://127.0.0.1:8100')
const docsLink = computed(() => {
  try {
    const url = new URL(docsUrl.value)
    if (!order.value || url.username || url.password || url.search || url.hash || url.pathname !== '/') return ''
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname))) return ''
    return url.origin + '/#order=' + order.value.id
  } catch { return '' }
})
function rememberDocs() {
  if (docsLink.value) localStorage.setItem('bazaltix.docs', docsUrl.value)
}
const busy = ref(false)
const error = ref('')
const editable = ref(false)
const date = (value:string) => new Date(value).toLocaleString(locale.value,{dateStyle:'medium',timeStyle:'short'})
const heading = computed(()=>t(order.value?'crm.order':'crm.customer'))
const start=ref('')
const duration=ref(60)
let original = ''
let initialStart = ''
let initialDuration = 60
function fields() {
  if (order.value) {
    const {title,description,stage,assigneeId,revision} = order.value
    const changed = start.value!==initialStart || duration.value!==initialDuration
    const plan = !changed || order.value.bookingId ? {} : start.value ?
      {startsAt:new Date(start.value).toISOString(),durationMinutes:duration.value} : {startsAt:null}
    return {title,description,stage,revision,...plan,...(me.role==='owner'?{assigneeId}:{})}
  }
  if (client.value) {
    const {firstName,lastName,phone,notes} = client.value
    return {firstName,lastName:lastName||'',phone:phone||'',notes:notes||''}
  }
}
function discard() {
  return !busy.value && (original===JSON.stringify(fields()) || confirm(t('crm.discard')))
}
async function open(kind:Kind,id:string) {
  if (modal.value?.open && !discard()) return
  busy.value=true
  error.value=''
  order.value=undefined
  client.value=undefined
  modal.value?.showModal()
  modal.value?.scrollTo(0,0)
  try {
    if (kind==='order') {
      const {data} = await api.get<Order>('/team/orders/'+id)
      initialStart=start.value=data.startsAt?format(new Date(data.startsAt),"yyyy-MM-dd'T'HH:mm"):''
      initialDuration=duration.value=data.startsAt && data.endsAt?Math.round((Date.parse(data.endsAt)-Date.parse(data.startsAt))/60000):60
      order.value=data
      editable.value=me.role==='owner'||data.assigneeId===me.id
    } else {
      client.value=(await api.get('/clients/'+id)).data
      editable.value=true
    }
  } catch { error.value=t('crm.error') }
  finally { original=JSON.stringify(fields()); busy.value=false }
}
async function save() {
  if (busy.value || !editable.value) return
  busy.value=true
  try {
    await api.patch(order.value?'/team/orders/'+order.value.id:'/clients/'+client.value!.id,fields())
    modal.value?.close()
    emit('saved')
  } catch(e:any) {
    error.value=t(e.response?.data?.message==='TIME_BUSY'?'crm.busyTime':e.response?.status===409?'crm.conflict':'crm.error')
  } finally { busy.value=false }
}
defineExpose({open})
</script>

<template>
  <dialog ref="modal" aria-labelledby="card-heading" @cancel.prevent="discard() && modal?.close()">
    <header>
      <h2 id="card-heading">{{busy && !fields()?t('common.loading'):heading}}</h2>
      <button type="button" :aria-label="t('common.close')" @click="discard() && modal?.close()">×</button>
    </header>
    <form @submit.prevent="save">
      <template v-if="order">
        <small>{{date(order.createdAt)}}</small>
        <small v-if="order.cmsRequestId">Bazaltix CMS · {{order.cmsRequestId}}</small>
        <button type="button" class="link" @click="open('client',order.client.id)">
          {{order.client.firstName}} {{order.client.lastName}} {{order.client.phone}} <Icon name="open" />
        </button>
        <fieldset :disabled="busy || !editable">
          <label>{{t('crm.title')}}<input v-model.trim="order.title" required maxlength="150"></label>
          <label>{{t('crm.description')}}<textarea v-model.trim="order.description" rows="3" maxlength="4000"/></label>
          <div class="pair">
            <label>{{t('crm.assignee')}}<select v-model="order.assigneeId" :disabled="!!order.bookingId || me.role!=='owner'">
              <option v-for="m in order.members" :key="m.id" :value="m.id" :disabled="!m.isActive">{{m.name}} {{m.isActive?'':t('crm.disabled')}}</option>
            </select></label>
            <label>{{t('crm.status')}}<select v-model="order.stage">
              <option v-for="s in order.bookingId?['new','active','done']:['new','active','done','cancelled']" :key="s" :value="s">{{t('crm.'+s)}}</option>
            </select></label>
          </div>
          <PlanningFields v-if="!order.bookingId" v-model:start="start" v-model:duration="duration" />
          <small v-else>{{date(order.startsAt!)}} – {{date(order.endsAt!)}} · {{t('crm.linked')}}</small>
        </fieldset>
        <small v-if="!editable">{{t('crm.readOnly')}}</small>
      </template>
      <fieldset v-if="client" :disabled="busy">
        <div class="pair">
          <label>{{t('auth.name')}}<input v-model.trim="client.firstName" maxlength="80" required></label>
          <label>{{t('crm.lastName')}}<input v-model.trim="client.lastName" maxlength="80"></label>
        </div>
        <label>{{t('crm.phone')}}<input type="tel" v-model.trim="client.phone" maxlength="32"></label>
        <label>{{t('crm.notes')}}<textarea v-model.trim="client.notes" rows="3" maxlength="4000"/></label>
      </fieldset>
      <p v-if="error" role="alert">{{error}}</p>
      <button class="save" v-if="editable && fields()" :disabled="busy">{{t('common.save')}}</button>
    </form>
    <DeskPanel v-if="client?.deskEnabled" :key="'desk-client-'+client.id" kind="clients" :id="client.id" @order="open('order',$event)"/>
    <DeskPanel v-if="order?.deskEnabled" :key="'desk-order-'+order.id" kind="orders" :id="order.id"/>
    <details v-if="order && me.role==='owner'" class="materials">
      <summary>{{t('desk.link')}}</summary>
      <small>{{t('desk.linkHelp')}}</small>
      <input readonly :value="order.id" :aria-label="t('desk.link')" @focus="($event.target as HTMLInputElement).select()"/>
    </details>
    <OrderDocuments v-if="order?.docsEnabled" :id="order.id" :key="order.id"/>
    <details v-else-if="order" class="materials">
      <summary>Bazaltix Docs</summary>
      <label>{{t('crm.docsAddress')}}<input v-model.trim="docsUrl" type="url" /></label>
      <small>{{t('crm.docsHelp')}}</small>
      <a v-if="docsLink" :href="docsLink" target="_blank" rel="noopener noreferrer"
         class="docs-link" @click="rememberDocs">{{t('crm.docsOpen')}} ↗</a>
      <p v-else role="alert">{{t('crm.docsInvalid')}}</p>
    </details>
    <details v-if="order" class="materials"><summary>{{t("stock.materials")}}</summary>
      <StockPanel :key="order.id" :order-id="order.id" :editable="editable" :cancelled="order.stage==='cancelled'" />
    </details>
    <OrderFinance v-if="order && me.role==='owner'" :key="order.id" :id="order.id"
      :cancelled="order.stage==='cancelled'" @changed="emit('financial')" />
    <section v-if="client">
      <h3>{{t('crm.orders')}} · {{client.orders.length}}</h3>
      <button class="link" v-for="o in client.orders" :key="o.id" @click="open('order',o.id)">
        {{o.title}} <Icon name="open" /> <small>{{t('crm.'+o.stage)}} · {{date(o.createdAt)}}</small>
      </button>
    </section>
    <section v-if="order">
      <h3>{{t('crm.history')}}</h3>
      <small v-if="!order.history.length">{{t('crm.noEvents')}}</small>
      <article v-for="item in order.history" :key="item.id">
        <small>{{item.actor}} · {{date(item.createdAt)}}</small>
        <div v-if="item.changes.created">{{t('crm.created')}}</div>
        <div v-if="item.changes.title">{{item.changes.title}}</div>
        <div v-if="item.changes.description">{{t('crm.edited')}}</div>
        <div v-if="item.changes.assignee">{{t('crm.assignee')}} — {{item.changes.assignee}}</div>
        <div v-if="item.changes.startsAt">{{date(item.changes.startsAt)}}<span v-if="item.changes.endsAt"> – {{date(item.changes.endsAt)}}</span></div>
        <div v-if="item.changes.startsAt===''">{{t('crm.removedTime')}}</div>
        <div v-if="item.changes.stage" >{{t('crm.status')}} — {{t('crm.'+item.changes.stage)}}</div>
      </article>
    </section>
  </dialog>
</template>

<style scoped>
.docs-link{display:block;color:var(--text);font-weight:600;margin-top:12px}
.materials{margin-top:16px;padding:14px;background:var(--lane);border:1px solid var(--border);border-radius:12px;font-size:14px}.materials summary{cursor:pointer;font-weight:600}
dialog{margin:auto;padding:24px;width:min(94vw,540px);max-height:90dvh;overflow:auto;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:18px;overflow-wrap:anywhere}
dialog::backdrop{background:#060611bf}
header,.pair{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
fieldset{border:0;padding:0;min-width:0}
label{display:block;flex:1 1 155px;min-width:0;margin-top:14px;font-size:14px}
input,select,textarea,button{display:block;color:inherit;font:inherit;width:100%;border:1px solid var(--border);background:var(--surface2);border-radius:9px;padding:10px;margin-top:6px;resize:vertical}
button{cursor:pointer}header button{width:38px;margin:0;font-size:21px;padding:4px}
button:hover{border-color:var(--accent2)}
.link{text-align:left;color:var(--accent2);margin-top:14px;overflow-wrap:anywhere}
.save{background:var(--accent);color:white;margin-top:18px;font-weight:600}
section{margin-top:22px;border-top:1px solid var(--border);padding-top:16px}
article{border-left:2px solid var(--accent2);padding-left:12px;margin-top:16px;font-size:14px;line-height:1.55}
small{display:block;color:var(--muted);margin:6px 0}
p{color:var(--red);margin-top:12px}
</style>
