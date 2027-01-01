<script setup lang="ts">
import {computed,ref} from 'vue'
import {useI18n} from 'vue-i18n'
import api from '@/api'

type Template={id:number;rev:number;title:string;keys:string[]}
type Doc={id:number;number:string;title:string;created:string}
type Context={templates:Template[];items:Doc[];values:Record<string,string>;snapshot:string}
const props=defineProps<{id:string}>()
const {t,locale}=useI18n()
const context=ref<Context>()
const current=ref<Template>()
const values=ref<Record<string,string>>({})
const busy=ref(false)
const issued=ref(false)
const message=ref('')
const path='/team/orders/'+props.id+'/documents'
const keys:Record<string,string[]> = {
  'company.name':['Исполнитель','Company'],'company.details':['Реквизиты','Company details'],
  'company.phone':['Телефон исполнителя','Company phone'],'client.name':['Заказчик','Customer'],
  'client.phone':['Телефон клиента','Customer phone'],'client.details':['Реквизиты клиента','Customer details'],
  'order.title':['Работа или услуга','Service'],'order.total':['Стоимость','Price'],
  'order.description':['Описание заказа','Order description'],'order.stage':['Статус','Stage'],
  'order.number':['ID заказа','Order ID'],terms:['Условия','Terms'],notes:['Примечание','Notes'],warranty:['Гарантия','Warranty']
}
let previous='',request=''
const ready=computed(()=>!!current.value&&!busy.value&&!issued.value)
function choose(template?:Template){
  issued.value=false
  current.value=template
  values.value=Object.fromEntries((template?.keys||[]).map(k=>[k,context.value?.values[k]??'']))
  message.value=''
}
async function load(){
  if(busy.value)return
  busy.value=true
  message.value=''
  try{
    const {data}=await api.get<Context>(path)
    context.value=data
    choose(data.templates.find(x=>x.id===current.value?.id)||data.templates[0])
  }catch{message.value=t('crm.docsOffline')}
  finally{busy.value=false}
}
function toggle(e:Event){
  if((e.target as HTMLDetailsElement).open&&!context.value)load()
}
async function issue(){
  if(!ready.value||!current.value||!context.value)return
  busy.value=true
  message.value=''
  try{
    const payload={template:current.value.id,rev:current.value.rev,values:values.value,snapshot:context.value.snapshot}
    const fingerprint=JSON.stringify(payload)
    if(previous!==fingerprint){request=crypto.randomUUID();previous=fingerprint}
    const {data}=await api.post<Doc>(path,{...payload,request})
    context.value.items=[data,...context.value.items.filter(d=>d.id!==data.id)].slice(0,50)
    message.value=t('crm.docsIssued')+' '+data.number
    previous=''
    issued.value=true
  }catch(e:any){
    const status=e.response?.status
    message.value=t(status===409?'crm.docsStale':status===400?'crm.docsFields':'crm.docsOffline')
  }finally{busy.value=false}
}
async function download(doc:Doc,format:string){
  busy.value=true
  try{
    const {data}=await api.get(path+'/'+doc.id+'/'+format,{responseType:'blob'})
    const link=document.createElement('a')
    link.href=URL.createObjectURL(data)
    link.download=doc.number+'.'+format
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }catch{message.value=t('crm.docsOffline')}
  finally{busy.value=false}
}
</script>

<template>
  <details class="documents" @toggle="toggle">
    <summary>Bazaltix Docs</summary>
    <p>{{t('crm.docsSaved')}}</p>
    <button type="button" :disabled="busy" @click="load">{{busy?t('common.loading'):t('crm.docsReload')}}</button>
    <form @input="issued=false" v-if="context && current" @submit.prevent="issue">
      <fieldset :disabled="busy">
        <label>{{t('crm.docsTemplate')}}
          <select :value="current.id" @change="choose(context.templates.find(x=>x.id===Number(($event.target as HTMLSelectElement).value)))">
            <option v-for="item in context.templates" :key="item.id" :value="item.id">{{item.title}}</option>
          </select>
        </label>
        <label v-for="key in current.keys" :key="key">
          {{keys[key]?.[locale==='ru'?0:1]||key}}
          <textarea v-model="values[key]" :rows="values[key].length>60?3:1" maxlength="4000" required/>
        </label>
        <button class="issue" :disabled="!ready">{{t('crm.docsIssue')}}</button>
      </fieldset>
    </form>
    <p v-else-if="context">{{t('crm.docsNoTemplates')}}</p>
    <p role="status" v-if="message">{{message}}</p>
    <section v-if="context?.items.length">
      <h3>{{t('crm.docsHistory')}}</h3>
      <article v-for="doc in context.items" :key="doc.id">
        <strong>{{doc.title}} · {{doc.number}}</strong>
        <small>{{new Date(doc.created).toLocaleString(locale)}}</small>
        <button v-for="fmt in ['pdf','docx']" :key="fmt" type="button" :disabled="busy"
          @click="download(doc,fmt)">{{fmt.toUpperCase()}} ↓</button>
      </article>
    </section>
  </details>
</template>

<style scoped>
.documents{margin-top:16px;padding:14px;background:var(--lane);border:1px solid var(--border);border-radius:12px;font-size:14px}
summary{font-weight:600;cursor:pointer}fieldset{border:0;min-width:0;padding:0;margin:0}
label,p,small{display:block;color:var(--muted);margin:10px 0 5px}
button,select,textarea{font:inherit;color:var(--text);background:var(--surface2);border:1px solid var(--border);border-radius:9px;padding:9px}
select,textarea,.issue{display:block;width:100%;margin-top:5px;resize:vertical}
button{cursor:pointer;margin:6px 6px 0 0}button:disabled{opacity:.55;cursor:wait}
button:hover{border-color:var(--accent)}.issue{background:var(--accent);color:white;font-weight:600;margin-top:12px}
h3,article{margin-top:14px}article{padding-top:10px;border-top:1px solid var(--border)}[role=status]{color:var(--text)}
</style>
