<script setup lang="ts">
import {computed,onMounted,ref} from 'vue'
import {format,startOfMonth,subDays} from 'date-fns'
import {useI18n} from 'vue-i18n'
import api from '@/api'
import {aggregate,cash,label,metrics,type Snapshot,type Metric} from '@/reports'
import {money} from '@/finance'
const {t,locale}=useI18n()
const iso=(d:Date)=>format(d,'yyyy-MM-dd')
const from=ref(iso(startOfMonth(new Date())))
const to=ref(iso(new Date()))
const person=ref('')
const snapshot=ref<Snapshot>()
const pending=ref(false)
const error=ref('')
const exporting=ref(false)
const all=computed(()=>snapshot.value&&aggregate(snapshot.value,''))
const report=computed(()=>person.value&&snapshot.value?aggregate(snapshot.value,person.value):all.value)
const scale=computed(()=>Math.max(1,...(report.value?.daily.map(d=>d.count)??[])))
const shown=ref(14)
const daily=computed(()=>report.value?.daily.slice(-shown.value).reverse())
const kpis:Metric[]=['count','paid','expenses','net']
const display=(n:number,k:Metric)=>cash(k)?money(n,locale.value):n
let seq=0
function invalidate(){
  seq++
  pending.value=false
  snapshot.value=undefined
  error.value=''
}
async function load(){
  const request=++seq
  pending.value=true
  error.value=''
  try{
    const {data}=await api.get<Snapshot>('/finance/reports',{params:{from:from.value,to:to.value}})
    if(request!==seq)return
    snapshot.value=data
    shown.value=14
    if(!all.value?.team.some(m=>m.id===person.value))person.value=''
  }catch(e:any){
    if(request===seq)error.value=e.response?.status===400?'reports.limit':'crm.error'
  }finally{if(request===seq)pending.value=false}
}
function preset(days:number){
  const now=new Date()
  from.value=iso(days?subDays(now,days-1):startOfMonth(now))
  to.value=iso(now)
  invalidate()
  load()
}
async function excel(){
  if(!report.value||exporting.value)return
  const current=report.value
  const scope=person.value?current.team[0].name:t('crm.allPeople')
  exporting.value=true
  error.value=''
  try{
    const {download}=await import('@/workbook')
    download(current,k=>t(k),scope)
  }catch{error.value='reports.failed'}
  finally{exporting.value=false}
}
onMounted(load)
</script>
<template>
  <div class="reports">
    <header>
      <h1>{{t('reports.title')}}</h1>
      <button class="excel" :disabled="!report||pending||exporting" @click="excel">↓ {{t('reports.export')}}</button>
    </header>
    <div class="controls">
      <nav><button v-for="d in [0,7,30,90]" :key="d" @click="preset(d)">{{d?t('reports.last',{n:d}):t('reports.month')}}</button></nav>
      <form @submit.prevent="load" @input="invalidate">
        <label>{{t('fin.from')}}<input type="date" v-model="from" :max="to" required></label>
        <label>{{t('fin.to')}}<input type="date" v-model="to" :min="from" required></label>
        <button class="apply" :disabled="pending">{{t('fin.show')}}</button>
      </form>
    </div>
    <p v-if="error" role="alert">{{t(error)}}</p>
    <p v-if="pending">{{t('common.loading')}}</p>
    <template v-else-if="report">
      <div class="filters">
        <select v-model="person" :aria-label="t('crm.assignee')">
          <option value="">{{t('crm.allPeople')}}</option>
          <option v-for="m in all?.team" :key="m.id" :value="m.id">{{m.name}} · {{m.id.slice(0,6)}}</option>
        </select>
        <small>{{report.from}} — {{report.to}} · {{report.zone}}</small>
      </div>
      <div class="metrics">
        <div v-for="k in kpis" :key="k">{{t(label(k))}}
          <strong :class="{loss:report.total[k]<0}">{{display(report.total[k],k)}}</strong>
        </div>
      </div>
      <p>{{t('reports.basis')}}</p>
      <p v-if="!report.team.length">{{t('reports.empty')}}</p>
      <template v-else>
        <section>
          <h2>{{t('reports.byTeam')}}</h2>
          <div class="scroll"><table>
            <thead><tr><th>{{t('crm.assignee')}}</th><th v-for="k in metrics" :key="k">{{t(label(k))}}</th></tr></thead>
            <tbody><tr v-for="m in report.team" :key="m.id">
              <td><button @click="person=person?'':m.id">{{m.name}} · {{m.id.slice(0,6)}}</button></td>
              <td v-for="k in metrics" :key="k">{{display(m[k],k)}}</td>
            </tr></tbody>
          </table></div>
        </section>
        <section>
          <h2>{{t('reports.days')}}</h2>
          <div class="scroll"><table>
            <thead><tr><th>{{t('reports.date')}}</th><th>{{t('reports.created')}}</th><th v-for="k in kpis.slice(1)" :key="k">{{t(label(k))}}</th></tr></thead>
            <tbody><tr v-for="d in daily" :key="d.day">
              <td>{{d.day}}</td>
              <td><div class="bar"><i :style="{width:(d.count/scale*100)+'%'}"></i><b>{{d.count}}</b></div></td>
              <td v-for="k in kpis.slice(1)" :key="k" :class="{loss:d[k]<0}">{{display(d[k],k)}}</td>
            </tr></tbody>
          </table></div>
          <button v-if="shown<report.daily.length" @click="shown=report.daily.length">{{t('reports.more')}}</button>
        </section>
      </template>
    </template>
  </div>
</template>
<style scoped>
.reports{padding:clamp(14px,3vw,36px);max-width:1450px;margin:auto;font-variant-numeric:tabular-nums}
header,.controls,form,nav,.filters{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
header,.controls,.filters{justify-content:space-between;margin-bottom:20px}
h1{font-size:clamp(23px,3vw,30px)}h2{font-size:17px;margin-bottom:14px}
input,select,button{font:inherit;font-size:14px;cursor:pointer;color:inherit;background:var(--surface2);border:1px solid var(--border);border-radius:9px;padding:10px;max-width:100%}
button:disabled{opacity:.55;cursor:default}button:enabled:hover{border-color:var(--accent2)}
.excel{color:var(--green);background:var(--success-bg);border-color:var(--border)}.apply{background:var(--accent);color:white}
label,small,p{font-size:13px;color:var(--muted)}input{display:block;margin-top:5px}form{align-items:flex-end}
.metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
section,.metrics div{background:var(--surface);padding:18px;border:1px solid var(--border);border-radius:15px}
.metrics div{font-size:14px;color:var(--muted);display:flex;flex-direction:column;justify-content:space-between}
strong{font-size:clamp(19px,1.7vw,27px);margin-top:12px;overflow-wrap:anywhere;color:var(--text)}
.metrics div:last-child strong{color:var(--green)}.reports .loss,[role=alert]{color:var(--red)}
p{margin:14px 0 22px;line-height:1.55}section{margin-bottom:20px}.scroll{overflow:auto}
table{width:100%;border-collapse:collapse;white-space:nowrap;font-size:14px}
td,th{padding:11px;text-align:right;border-top:1px solid var(--border)}
th{font-size:12px;color:var(--muted)}td:first-child,th:first-child{text-align:left}
td button{color:var(--accent2);padding:6px}.bar{position:relative;min-width:120px;padding:3px 8px}
.bar i{position:absolute;inset:0;background:#7763db66;border-radius:5px}.bar b{position:relative}
@media(max-width:1100px){.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:540px){section,.metrics div{padding:11px}.metrics{gap:8px}nav{gap:5px}nav button{padding:7px}}
</style>
