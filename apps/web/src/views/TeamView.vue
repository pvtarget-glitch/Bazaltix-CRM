<script setup lang="ts">
import Icon from '@/components/ui/Icon.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import api from '@/api'
import PlanningFields from '@/components/PlanningFields.vue'
import CrmCard from '@/components/CrmCard.vue'
const card = ref<InstanceType<typeof CrmCard>>()

type Person = {id:string; name:string; isActive:boolean; role:'owner'|'staff'}
type Customer = {id:string; firstName:string; lastName?:string; phone?:string}
type Order = {cmsRequestId:string|null; startsAt:string|null; bookingId:string|null; id:string; title:string; stage:string; revision:number; clientId:string; assigneeId:string}
const { t } = useI18n()
const route = useRoute()
const me = useAuthStore().master
const team = computed(() => route.path === '/team')
const members = ref<Person[]>([])
const clients = ref<Customer[]>([])
const orders = ref<Order[]>([])
const org = ref('')
const error = ref('')
const search = ref('')
const busy = ref(false)
const modal = ref<HTMLDialogElement>()
const stages = ['new','active','done','cancelled']
const blank = () => ({start:'',duration:60,name:'',phone:'',title:'',clientId:'',assigneeId:me.id,email:'',password:''})
const form = ref(blank())
const names = computed(() => new Map(members.value.map(m => [m.id,m.name])))
const people = computed(() => new Map(clients.value.map(c => [c.id,c])))
const label = (c?:Customer) => c ? [c.firstName,c.lastName,c.phone].filter(Boolean).join(' ') : ''
const visible = computed(() => orders.value.filter(o =>
  [o.title,o.cmsRequestId,label(people.value.get(o.clientId)),names.value.get(o.assigneeId)].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())
))
async function load() {
  const [{data}, customers] = await Promise.all([api.get('/team'),api.get('/clients')])
  org.value = data.organization.name
  orders.value = data.orders
  members.value = data.members
  clients.value = customers.data
}
async function run(action?:()=>Promise<unknown>) {
  busy.value = true
  error.value = ''
  try {
    await action?.()
    modal.value?.close()
    await load()
  } catch (e:any) {
    if(e.response?.status===409) { error.value=t(e.response.data?.message==="TIME_BUSY"?"crm.busyTime":"crm.conflict"); await load(); return }
    error.value = e.response?.data?.message || t('crm.error')
  } finally { busy.value = false }
}
function create() {
  const {start,duration,name,email,password,title,phone,assigneeId,clientId} = form.value
  return run(() => team.value ? api.post('/team/members',{name,email,password})
    : api.post('/team/orders',{title,assigneeId,...(start?{startsAt:new Date(start).toISOString(),durationMinutes:duration}:{}),...(clientId ? {clientId} : {name,phone})}))
}
function move(o:Order, event:Event) {
  const el=event.target as HTMLSelectElement
  const stage=el.value
  el.value=o.stage
  run(() => api.patch('/team/orders/'+o.id,{stage,revision:o.revision}))
}
function disable(id:string) {
  if (confirm(t('crm.confirm'))) run(() => api.patch('/team/members/'+id+'/disable'))
}
onMounted(async()=>{
  await run()
  if (!team.value && route.hash==='#new-order' && !error.value) modal.value?.showModal()
  const client = /^#client=([a-f0-9-]{36})$/.exec(route.hash)?.[1]
  if (client && clients.value.some(c=>c.id===client)) card.value?.open('client',client)
  const id = /^#order=([a-f0-9-]{36})$/.exec(route.hash)?.[1]
  if (id && orders.value.some(o=>o.id===id)) card.value?.open('order',id)
})
watch(team,()=>{ search.value=''; modal.value?.close(); run() })
</script>

<template>
  <section class="workspace">
    <CrmCard ref="card" @saved="run()" />
    <header>
      <div><small>{{org}}</small><h1>{{ t(team?'crm.team':'crm.orders') }}</h1></div>
      <button v-if="!team || me.role==='owner'" :disabled="busy" @click="error=''; modal?.showModal()">
        + {{ t(team?'crm.addStaff':'crm.addOrder') }}
      </button>
    </header>
    <p role="alert" v-if="error">{{error}}</p>
    <template v-if="team">
      <article v-for="m in members" :key="m.id" class="person">
        <b>{{m.name}}</b><span>{{ t('crm.'+m.role) }}</span>
        <small v-if="!m.isActive">{{t('crm.disabled')}}</small>
        <button class="outline" v-else-if="me.role==='owner' && m.role==='staff'" :disabled="busy" @click="disable(m.id)">{{t('crm.disable')}}</button>
      </article>
    </template>
    <template v-else>
      <input v-model="search" type="search" :placeholder="t('crm.search')" :aria-label="t('crm.search')" />
      <div class="board">
        <section v-for="stage in stages" :key="stage">
          <h3>{{t('crm.'+stage)}} · {{visible.filter(o=>o.stage===stage).length}}</h3>
          <article v-for="o in visible.filter(x=>x.stage===stage)" :key="o.id">
            <small class="source" v-if="o.cmsRequestId">Bazaltix CMS · {{o.cmsRequestId}}</small>
            <button class="details" @click="card?.open('order',o.id)">{{o.title}} <Icon name="open" /></button>
            <p>{{ label(people.get(o.clientId)) }}</p>
            <small>{{ names.get(o.assigneeId) }}</small>
            <p v-if="o.startsAt"><small>{{o.bookingId?'Telegram · ':''}}{{new Date(o.startsAt).toLocaleString($i18n.locale,{dateStyle:'short',timeStyle:'short'})}}</small></p>
            <select :value="o.stage"  :aria-label="o.title" :disabled="busy || (me.role!=='owner' && o.assigneeId!==me.id)" @change="move(o,$event)">
              <option v-for="s in stages.filter(x=>!o.bookingId || x!=='cancelled')" :key="s" :value="s">{{t('crm.'+s)}}</option>
            </select>
          </article>
          <small v-if="!visible.some(o=>o.stage===stage)">{{ t('crm.empty') }}</small>
        </section>
      </div>
    </template>
    <dialog ref="modal" @close="form=blank()">
      <form @submit.prevent="create">
        <h2>{{ t(team?'crm.addStaff':'crm.addOrder') }}</h2>
        <template v-if="team">
          <label>{{t('auth.name')}}<input v-model.trim="form.name" required minlength="2" maxlength="50"></label>
          <label>{{t('auth.email')}}<input type="email" v-model.trim="form.email" autocomplete="off" required></label>
          <label>{{t('auth.password')}}<input type="password" v-model="form.password" minlength="8" maxlength="72" autocomplete="new-password" required></label>
        </template>
        <template v-else>
          <label>{{t('crm.title')}}<input v-model.trim="form.title" maxlength="150" required></label>
          <label>{{t('crm.customer')}}<select v-model="form.clientId"><option value="">{{t('crm.newClient')}}</option>
            <option v-for="c in clients" :key="c.id" :value="c.id">{{label(c)}}</option></select></label>
          <template v-if="!form.clientId">
            <label>{{t('auth.name')}}<input v-model.trim="form.name" required maxlength="80"></label>
            <label>{{t('crm.phone')}}<input v-model.trim="form.phone" type="tel" maxlength="32"></label>
          </template>
          <label>{{t('crm.assignee')}}<select v-model="form.assigneeId" required>
            <option v-for="m in members.filter(x=>x.isActive)" :key="m.id" :value="m.id">{{m.name}}</option>
          </select></label>
          <PlanningFields v-model:start="form.start" v-model:duration="form.duration" />
        </template>
        <p v-if="error" role="alert">{{error}}</p>
        <footer><button type="button" class="outline" @click="modal?.close()">{{t('common.cancel')}}</button>
          <button :disabled="busy">{{t('crm.create')}}</button></footer>
      </form>
    </dialog>
  </section>
</template>

<style scoped>
.workspace{padding:clamp(16px,3vw,38px);max-width:1500px;margin:auto;overflow-wrap:anywhere}
header,footer,.person{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
header{margin-bottom:24px} h1{font-size:30px;margin-top:6px}
small,p,.person span{color:var(--light)} p{margin:10px 0} p[role=alert]{color:var(--red)}
input,select,button{padding:11px 14px;border:1px solid var(--border);border-radius:9px;color:var(--text);font:inherit;background:var(--bg);width:100%;min-width:0}
input[type=search]{max-width:410px;background:var(--surface)}
button{cursor:pointer;background:var(--accent);color:white;border-color:transparent;width:auto;font-weight:600}
.outline{color:var(--text);background:var(--surface2);border-color:var(--border)}
button:disabled,select:disabled{opacity:.6;cursor:default}
button:hover{border-color:var(--accent2)}
.board{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-top:26px}
.board section{--dot:var(--accent2);background:var(--lane);padding:15px;border-radius:14px;min-height:180px}
.board section:nth-child(2){--dot:var(--gold)}.board section:nth-child(3){--dot:var(--green)}.board section:last-child{--dot:var(--muted)}
h3{font-size:15px;margin-bottom:18px}h3:before{content:'';display:inline-block;background:var(--dot);border-radius:50%;width:9px;height:9px;margin-right:8px}
article,dialog{padding:16px;background:var(--surface2);border:1px solid var(--border);border-radius:12px;color:var(--text);margin-bottom:12px}
button.details{background:transparent;padding:3px 0;text-align:left;width:100%;overflow-wrap:anywhere;color:var(--accent2)}
.source{display:block;color:var(--green);font-size:12px;margin-bottom:6px}
article select{margin-top:16px;font-size:13px}
dialog{margin:auto;width:min(94vw,445px);padding:24px}
dialog::backdrop{background:#000a}label{display:block;margin:16px 0}label input,label select{display:block;margin-top:6px}
@media(max-width:1180px){.board{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:640px){.board{grid-template-columns:minmax(0,1fr)}.board section{min-height:110px}}
</style>
