<script setup lang="ts">
import {ref} from 'vue'
import {useI18n} from 'vue-i18n'
import api from '@/api'

type Ticket={id:number;subject:string;status:string;updated:number;orderId:string;title:string}
type Message={id:number;kind:'client'|'reply';author:string;created:number;body:string;attachment:boolean}
const props=defineProps<{kind:'orders'|'clients';id:string}>()
const emit=defineEmits<{order:[id:string]}>()
const {t,locale}=useI18n()
const pending=ref(false)
const loaded=ref(false)
const error=ref('')
const tickets=ref<Ticket[]>([])
const selected=ref<Ticket>()
const messages=ref<Message[]>([])
const earlier=ref(false)
const more=ref(false)
let group=0,offset=0
const date=(v:number)=>new Date(v*1000).toLocaleString(locale.value,{dateStyle:'short',timeStyle:'short'})

async function list(reset=true){
  if(pending.value)return
  pending.value=true
  error.value=''
  const g=reset?0:group,n=reset?0:offset
  try{
    const {data}=await api.get('/desk/'+props.kind+'/'+props.id,{params:{group:g,offset:n}})
    const map=new Map((reset?[]:tickets.value).map(ticket=>[ticket.id,ticket]))
    for(const ticket of data.items)map.set(ticket.id,ticket)
    tickets.value=[...map.values()]
    more.value=data.more||data.nextGroup
    offset=data.more?n+40:0
    group=data.more?g:g+1
    loaded.value=true
    selected.value=undefined
  }catch{error.value=t('desk.error')}
  finally{pending.value=false}
}
async function thread(ticket:Ticket,older=false){
  if(pending.value)return
  pending.value=true
  error.value=''
  try{
    const before=older?messages.value[0].id:0
    const {data}=await api.get('/desk/orders/'+ticket.orderId+'/tickets/'+ticket.id,{params:{before}})
    messages.value=older?[...data.items,...messages.value]:data.items
    earlier.value=data.more
    selected.value=ticket
  }catch{error.value=t('desk.error')}
  finally{pending.value=false}
}
function toggle(e:Event){
  if((e.target as HTMLDetailsElement).open&&!loaded.value)list()
}
</script>

<template>
  <details class="desk-panel" @toggle="toggle">
    <summary>Bazaltix Desk · {{t('desk.tickets')}}</summary>
    <div class="tools">
      <button v-if="selected" :disabled="pending" @click="selected=undefined;error=''">← {{t('desk.tickets')}}</button>
      <button :disabled="pending" @click="selected?thread(selected):list()">{{t('crm.refresh')}}</button>
    </div>
    <p v-if="pending" role="status">{{t('common.loading')}}</p>
    <p v-if="error" role="alert">{{error}}</p>
    <template v-if="selected">
      <strong>#{{selected.id}} · {{selected.subject}}</strong>
      <p>{{t('desk.public')}}</p>
      <button v-if="earlier" :disabled="pending" @click="thread(selected,true)">{{t('desk.older')}}</button>
      <article v-for="m in messages" :key="m.id" :class="m.kind">
        <small>{{m.author}} · {{date(m.created)}}</small>
        <div>{{m.body}}</div>
        <small v-if="m.attachment">{{t('desk.file')}}</small>
      </article>
    </template>
    <template v-else>
      <p v-if="!tickets.length && loaded && !more">{{t('desk.empty')}}</p>
      <article v-for="ticket in tickets" :key="ticket.id">
        <small>{{t('desk.'+ticket.status)}} · {{date(ticket.updated)}}</small>
        <button class="ticket" :disabled="pending" @click="thread(ticket)">#{{ticket.id}} · {{ticket.subject}}</button>
        <button v-if="kind==='clients'" class="order" @click="emit('order',ticket.orderId)">{{t('crm.order')}} · {{ticket.title}} →</button>
      </article>
      <button v-if="more" :disabled="pending" @click="list(false)">{{t('desk.more')}}</button>
    </template>
  </details>
</template>

<style scoped>
.desk-panel{margin-top:16px;padding:14px;background:var(--lane);border:1px solid var(--border);border-radius:12px;font-size:14px;overflow-wrap:anywhere}
summary{font-weight:600;cursor:pointer}
.tools{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:12px 0}
button{color:var(--text);font:inherit;background:var(--surface2);border:1px solid var(--border);border-radius:9px;padding:7px 10px;cursor:pointer}
button:hover{border-color:var(--accent2)}button:disabled{opacity:.55}
.ticket,.order{background:none;text-align:left;border:0;display:block;padding:5px 0;font-weight:600;max-width:100%;overflow-wrap:anywhere}
.order{color:var(--accent2);font-weight:400}
article{border-top:1px solid var(--border);padding:10px 0}
article.client,article.reply{background:var(--surface);padding:12px;border-radius:12px;border:0;margin:10px 20px 0 0}
article.reply{margin:10px 0 0 20px;border-left:3px solid #06b6d4}
article div{white-space:pre-wrap;line-height:1.55}
p,small{display:block;color:var(--muted);margin:5px 0}
[role=alert]{color:var(--red)}
</style>
