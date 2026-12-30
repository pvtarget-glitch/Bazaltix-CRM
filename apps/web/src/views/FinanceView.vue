<script setup lang="ts">
import {computed,onMounted,ref} from 'vue'
import {format,startOfMonth} from 'date-fns'
import {useI18n} from 'vue-i18n'
import CrmCard from '@/components/CrmCard.vue'
import {money,type Entry,type Totals} from '@/finance'
import api from '@/api'

type Order={orderId:string;title:string;customer:string}
type Report=Totals & {entries:(Entry & Order)[];balances:(Order & {due:number})[]}
const {t,locale}=useI18n()
const card=ref<InstanceType<typeof CrmCard>>()
const report=ref<Report>()
const from=ref(format(startOfMonth(new Date()),'yyyy-MM-dd'))
const to=ref(format(new Date(),'yyyy-MM-dd'))
const loading=ref(false)
const failed=ref(false)
const debt=computed(()=>report.value?.balances.reduce((n,b)=>n+Math.max(0,b.due),0)??0)
let seq=0
async function load(){
  const request=++seq
  loading.value=true
  failed.value=false
  try{
    const {data}=await api.get('/finance',{params:{from:from.value,to:to.value}})
    if(request===seq)report.value=data
  }catch{if(request===seq)failed.value=true}
  finally{if(request===seq)loading.value=false}
}
onMounted(load)
</script>
<template>
  <div class="finance">
    <CrmCard ref="card" @saved="load" @financial="load" />
    <header>
      <h1>{{t('fin.title')}}</h1>
      <form @submit.prevent="load" @input="report=undefined;seq++;loading=false">
        <label>{{t('fin.from')}}<input type="date" v-model="from" required :max="to"></label>
        <label>{{t('fin.to')}}<input type="date" v-model="to" required :min="from"></label>
        <button :disabled="loading">{{t('fin.show')}}</button>
      </form>
    </header>
    <p v-if="failed" role="alert">{{t('crm.error')}}</p>
    <p v-else-if="loading">{{t('common.loading')}}</p>
    <template v-else-if="report">
      <div class="metrics">
        <div v-for="k in (['paid','expenses','net'] as const)" :key="k">
          {{t('fin.'+k)}}<strong :class="{red:report[k]<0}">{{money(report[k],locale)}}</strong>
        </div>
      </div>
      <p>{{t('fin.formula')}}</p>
      <div class="columns">
        <section>
          <h2>{{t('fin.journal')}}</h2>
          <p v-if="!report.entries.length">{{t('fin.empty')}} <RouterLink to="/orders">{{t('crm.orders')}} →</RouterLink></p>
          <button v-for="e in report.entries" :key="e.orderId+e.revision" @click="card?.open('order',e.orderId)">
            <span>{{e.title}} · {{e.customer}}<small>{{e.day}} · {{t('fin.'+e.kind)}} {{e.note}}</small></span>
            <b :class="{red:['expense','refund'].includes(e.kind)}">{{['expense','refund'].includes(e.kind)?'−':'+'}}{{money(e.amount,locale)}}</b>
          </button>
        </section>
        <section>
          <h2>{{t('fin.balances')}}</h2>
          <strong>{{money(debt,locale)}}</strong>
          <p>{{t('fin.all')}}</p>
          <button v-for="b in report.balances" :key="b.orderId" @click="card?.open('order',b.orderId)">
            <span>{{b.customer}}<small>{{b.title}} · {{t(b.due<0?'fin.return':'fin.due')}}</small></span>
            <b :class="{red:b.due<0}">{{money(Math.abs(b.due),locale)}}</b>
          </button>
        </section>
      </div>
    </template>
    <button v-else-if="failed" @click="load">{{t('crm.refresh')}}</button>
  </div>
</template>
<style scoped>
.finance{padding:clamp(14px,3vw,36px);max-width:1480px;margin:auto;overflow-wrap:anywhere}
header,form,section button{display:flex;align-items:end;gap:12px;flex-wrap:wrap}
header,section button{justify-content:space-between}header{margin-bottom:26px}
input,button{display:block;color:inherit;padding:10px 13px;font:inherit;border:1px solid var(--border);border-radius:8px;background:var(--surface2);cursor:pointer}
form button{background:var(--accent);color:white}label,small,p{font-size:13px;color:var(--muted)}input,small{display:block;margin-top:5px}
.metrics,.columns{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
.metrics div,section{background:var(--surface);padding:20px;border-radius:16px;border:1px solid var(--border)}
strong{display:block;font-size:clamp(20px,2vw,28px);margin-top:8px;letter-spacing:-.03em}
.columns{grid-template-columns:minmax(0,3fr) minmax(0,2fr)}
p{margin:14px 0 22px}h2{font-size:18px;margin-bottom:12px}
section button{margin-top:10px;align-items:center;text-align:left;width:100%;font-size:14px}
button:hover{border-color:var(--accent2)}a{color:var(--accent2)}b,.metrics div:last-child strong{color:var(--green)}.finance .red{color:var(--red)}
@media(max-width:950px){.metrics,.columns{grid-template-columns:minmax(0,1fr)}.metrics div{padding:14px}}
</style>
