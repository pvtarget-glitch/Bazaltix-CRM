<script setup lang="ts">
import {computed,ref,watch,onMounted,onUnmounted} from 'vue'
import {addDays,format,startOfWeek,startOfDay} from 'date-fns'
import CrmCard from '@/components/CrmCard.vue'
import {useI18n} from 'vue-i18n'
import api from '@/api'

type Member={id:string;name:string;isActive:boolean}
type Item={id:string;assigneeId:string;startsAt:string;endsAt:string;title:string;customer:string;booking:string|null;stage:string}
const {t,locale}=useI18n()
const card=ref<InstanceType<typeof CrmCard>>()
const day=ref(startOfDay(new Date()))
const week=computed(()=>startOfWeek(day.value,{weekStartsOn:1}))
const days=computed(()=>Array.from({length:7},(_,i)=>addDays(week.value,i)))
const selected=ref('')
const members=ref<Member[]>([])
const events=ref<Item[]>([])
const busy=ref(false)
const failed=ref(false)
const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
let request=0
async function load(){
  const current=++request
  busy.value=true
  failed.value=false
  try{
    const params={from:week.value.toISOString(),to:addDays(week.value,7).toISOString()}
    const {data}=await api.get('/team/calendar',{params})
    if(current!==request)return
    members.value=data.members.filter((m:Member)=>m.isActive||data.events.some((e:Item)=>e.assigneeId===m.id))
    events.value=data.events
    if(!members.value.some(m=>m.id===selected.value))selected.value=''
  }catch{if(current===request)failed.value=true}
  finally{if(current===request)busy.value=false}
}
watch(()=>+week.value,()=>{events.value=[];load()},{immediate:true})
onMounted(()=>window.addEventListener('focus',load))
onUnmounted(()=>window.removeEventListener('focus',load))
const filtered=computed(()=>events.value.filter(e=>!selected.value||selected.value===e.assigneeId))
const names=computed(()=>new Map(members.value.map(m=>[m.id,m.name])))
function items(date:Date){
  const next=+addDays(date,1)
  return filtered.value.filter(e=>Date.parse(e.startsAt)<next&&Date.parse(e.endsAt)>+date)
}
function minutes(id:string){
  const end=+addDays(week.value,7)
  return Math.round(events.value.filter(e=>e.assigneeId===id&&e.stage!=='blocked')
    .reduce((n,e)=>n+Math.min(end,Date.parse(e.endsAt))-Math.max(+week.value,Date.parse(e.startsAt)),0)/60000)
}
const totals=computed(()=>members.value.map(m=>({...m,total:minutes(m.id)})))
const maximum=computed(()=>Math.max(1,...totals.value.map(m=>m.total)))
function time(iso:string){
  const d=new Date(iso)
  return format(d,+startOfDay(d)===+day.value?'HH:mm':'dd.MM HH:mm')
}
function pick(event:Event){
  const input=event.target as HTMLInputElement
  if(input.value&&input.validity.valid)day.value=new Date(input.value+'T00:00:00')
}
</script>

<template>
  <main class="calendar">
    <CrmCard ref="card" @saved="load" />
    <header>
      <div><h1>{{t('crm.calendar')}}</h1><small>{{t('crm.localTime')}} · {{zone}}</small></div>
      <select v-model="selected" :aria-label="t('crm.assignee')">
        <option value="">{{t('crm.allPeople')}}</option>
        <option v-for="m in members" :key="m.id" :value="m.id">{{m.name}}</option>
      </select>
    </header>
    <div class="tools">
      <button :aria-label="t('crm.previous')" @click="day=addDays(day,-7)">←</button>
      <button @click="day=startOfDay(new Date())">{{t('dashboard.today')}}</button>
      <button :aria-label="t('crm.nextWeek')" @click="day=addDays(day,7)">→</button>
      <input type="date" min="1900-01-01" max="9998-12-31" :aria-label="t('crm.start')" :value="format(day,'yyyy-MM-dd')" @change="pick">
      <button @click="load" :disabled="busy">{{t('crm.refresh')}}</button>
    </div>
    <p v-if="failed" role="alert">{{t('crm.error')}}</p>
    <template v-else>
      <div class="days">
        <button v-for="d in days" :key="+d" :aria-pressed="+day===+d" @click="day=d">
          <small>{{d.toLocaleDateString(locale,{weekday:'short'})}}</small>
          <strong>{{d.getDate()}}</strong>
          <span>{{items(d).length || '·'}}</span>
        </button>
      </div>
      <div class="layout" :aria-busy="busy">
        <section>
          <h2>{{day.toLocaleDateString(locale,{dateStyle:'long'})}}</h2>
          <p v-if="busy">{{t('common.loading')}}</p>
          <template v-else>
            <button v-for="e in items(day)" :key="e.id" class="entry" :class="e.stage"
              :disabled="e.stage==='blocked'" @click="card?.open('order',e.id)">
              <b>{{time(e.startsAt)}} – {{time(e.endsAt)}}</b>
              <span><strong>{{e.title||t('crm.blocked')}}</strong>
                <small>{{names.get(e.assigneeId)}} {{e.customer?' · '+e.customer:''}}</small></span>
              <span v-if="e.stage!=='blocked'">{{t('crm.'+e.stage)}}<small v-if="e.booking">Telegram · {{t('bookings.statuses.'+e.booking)}}</small></span>
            </button>
            <p v-if="!items(day).length">{{t('crm.noEventsDay')}}</p>
            <small>{{t('crm.plan')}}</small>
            <RouterLink to="/orders">{{t('crm.orders')}} →</RouterLink>
          </template>
        </section>
        <aside>
          <h2>{{t('crm.workload')}}</h2>
          <button v-for="m in totals" :key="m.id" class="person" :aria-pressed="selected===m.id" @click="selected=selected===m.id?'':m.id">
            <span>{{m.name}} {{m.isActive?'':t('crm.disabled')}}</span>
            <b>{{Math.floor(m.total/60)}}:{{String(m.total%60).padStart(2,'0')}}</b>
            <i><i :style="{width:100*m.total/maximum+'%'}"></i></i>
          </button>
        </aside>
      </div>
    </template>
  </main>
</template>

<style scoped>
.calendar{padding:clamp(14px,3vw,36px);max-width:1380px;margin:auto;overflow-wrap:anywhere}
header,.tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:22px}
header{justify-content:space-between}h1{font-size:clamp(21px,3vw,29px)}h2{font-size:17px;margin-bottom:18px}
small,p{display:block;color:var(--muted);margin:6px 0;font-size:13px}a{display:inline-block;margin-top:8px;color:var(--accent2)}
button,input,select{cursor:pointer;min-width:0;max-width:100%;border-radius:10px;padding:10px 13px;background:var(--surface2);border:1px solid var(--border);color:inherit;font:inherit;font-size:14px}
button:enabled:hover{border-color:var(--accent2)}button:disabled{cursor:default}
.days,.layout{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:10px;margin-bottom:18px}
.days button{padding:6px 0}.days strong{display:block;font-size:21px;margin-bottom:5px}.days span{color:var(--accent2)}
button[aria-pressed=true]{background:var(--bz-tint);border-color:var(--accent2)}
.layout{grid-template-columns:minmax(0,1fr) minmax(230px,28%);align-items:start;gap:18px}
section,aside{background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:18px}
.entry,.person{display:grid;grid-template-columns:auto 1fr auto;text-align:left;align-items:center;gap:14px;width:100%;margin-bottom:12px}
.entry{border-left:3px solid var(--accent2)}.entry.active{border-left-color:var(--gold)}.entry.done{border-left-color:var(--green)}.entry.blocked{border-left-color:var(--muted);color:var(--muted)}
.person{grid-template-columns:1fr auto;gap:8px}
i{grid-column:1/-1;background:var(--border);border-radius:4px;display:block;height:5px}i i{background:var(--accent2)}
@media(max-width:980px){.layout{grid-template-columns:minmax(0,1fr)}.entry{grid-template-columns:minmax(0,1fr);gap:5px}.days{gap:4px}.tools{gap:6px}}
</style>
