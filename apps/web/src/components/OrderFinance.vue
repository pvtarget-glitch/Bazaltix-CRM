<script setup lang="ts">
import {computed,onMounted,ref} from 'vue'
import {format} from 'date-fns'
import {useI18n} from 'vue-i18n'
import api from '@/api'
import {kopecks,money,type Entry,type Kind,type Totals} from '@/finance'

const props=defineProps<{id:string;cancelled:boolean}>()
const emit=defineEmits(['changed'])
const {t,locale}=useI18n()
const data=ref<Totals & {price:number;revision:number;entries:Entry[]}>()
const kind=ref<Kind>('price')
const amount=ref('')
const day=ref(format(new Date(),'yyyy-MM-dd'))
const note=ref('')
const busy=ref(false)
const error=ref('')
const saved=ref(false)
const url='/finance/orders/'+props.id
const due=computed(()=>data.value?data.value.price-data.value.paid:0)
async function load(){
  try{
    data.value=(await api.get(url)).data
    if(due.value>0&&!props.cancelled)kind.value='payment'
  }catch{error.value=t('crm.error')}
}
onMounted(load)
async function submit(){
  if(busy.value||!data.value)return
  saved.value=false
  const value=kopecks(amount.value)
  if(value===null||value>2000000000||(!value&&kind.value!=='price')){
    error.value=t('fin.invalid')
    return
  }
  busy.value=true
  error.value=''
  try{
    data.value=(await api.post(url,{kind:kind.value,amount:value,day:day.value,note:note.value,revision:data.value.revision})).data
    saved.value=true
    amount.value=note.value=''
    if(kind.value==='price'&&!props.cancelled)kind.value='payment'
    emit('changed')
  }catch(e:any){
    error.value=t(e.response?.status===409?'fin.conflict':e.response?.status===400?'fin.invalid':'crm.error')
  }finally{busy.value=false}
}
</script>
<template>
  <details>
    <summary>{{t('fin.title')}} <span v-if="data">{{money(data.paid,locale)}} / {{money(data.price,locale)}}</span></summary>
    <template v-if="data">
      <dl>
        <template v-for="k in (['price','paid','expenses','net'] as const)" :key="k">
          <dt>{{t('fin.'+k)}}</dt><dd>{{money(data[k],locale)}}</dd>
        </template>
        <dt>{{t(cancelled?'fin.return':'fin.due')}}</dt><dd>{{money(cancelled?data.paid:due,locale)}}</dd>
      </dl>
      <form @submit.prevent="submit" @input="saved=false;error=''">
        <label>{{t('fin.kind')}}<select v-model="kind">
          <option v-for="k in ['price','payment','expense','refund','recovery']" :key="k" :value="k" :disabled="k==='payment'&&cancelled">{{t('fin.'+k)}}</option>
        </select></label>
        <label>{{t('fin.amount')}}<input v-model="amount" inputmode="decimal" placeholder="0,00" required maxlength="11"></label>
        <label v-if="kind!=='price'">{{t('fin.date')}}<input type="date" v-model="day" required></label>
        <label>{{t('fin.note')}}<input v-model.trim="note" maxlength="240"></label>
        <small>{{t('fin.independent')}}</small>
        <button :disabled="busy">{{t(kind==='price'?'fin.set':'fin.record')}}</button>
        <span v-if="saved" role="status">{{t('fin.saved')}}</span>
      </form>
    </template>
    <p v-if="error" role="alert">{{error}}</p>
    <article v-for="e in data?.entries" :key="e.revision">
      <b>{{t('fin.'+e.kind)}} · {{money(e.amount,locale)}}</b>
      <small>{{e.day}} {{e.note}}</small>
    </article>
  </details>
</template>
<style scoped>
details{margin-top:20px;padding:14px;background:var(--lane);border-radius:12px;border:1px solid var(--border);font-size:14px}
summary{cursor:pointer;font-weight:600}span{color:var(--green)}summary span{margin-left:8px}
dl{display:grid;grid-template-columns:1fr auto;gap:8px;margin:18px 0}dd{text-align:right;font-variant-numeric:tabular-nums}
form{display:flex;flex-wrap:wrap;gap:12px}label{flex:1 1 165px;min-width:0}
input,select,button{background:var(--surface2);color:inherit;border:1px solid var(--border);width:100%;min-width:0;margin-top:5px;border-radius:8px;font:inherit;padding:10px}
button{background:var(--accent);color:white;cursor:pointer}small{display:block;color:var(--muted);margin-top:5px}
article{margin-top:14px;padding-top:12px;border-top:1px solid var(--border)}p{color:var(--red)}
</style>
