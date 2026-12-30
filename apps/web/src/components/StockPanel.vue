<script setup lang="ts">
import {computed,onMounted,ref} from 'vue'
import {useRoute} from 'vue-router'
import {useI18n} from 'vue-i18n'
import {useAuthStore} from '@/stores/auth'
import api from '@/api'

type Unit='pcs'|'kg'|'m'|'l'
type Item={id:string;name:string;sku:string;unit:Unit;balance:number;minimum:number;revision:number;used:number}
type Movement=Pick<Item,'name'|'sku'|'unit'|'revision'> & {
  item:string;actor:string;kind:string;delta:number;title:string;note:string;createdAt:string
}
const props=defineProps<{orderId?:string;editable?:boolean;cancelled?:boolean}>()
const owner=useAuthStore().master.role==='owner'
const {t,locale}=useI18n()
const items=ref<Item[]>([])
const moves=ref<Movement[]>([])
const low=ref(false)
const route=useRoute()
const search=ref(!props.orderId && typeof route.query.sku==='string'?route.query.sku:'')
const busy=ref(false)
const message=ref('')
const error=ref('')
const mode=ref<''|'new'|'edit'|'move'>('')
const selected=ref('')
const current=computed(()=>items.value.find(i=>i.id===selected.value))
const lowItems=computed(()=>items.value.filter(i=>i.balance<=i.minimum))
const used=computed(()=>items.value.filter(i=>i.used>0))
const visible=computed(()=>(low.value?lowItems.value:items.value).filter(i=>
  (i.sku+' '+i.name).toLowerCase().includes(search.value.trim().toLowerCase())))
const visibleMoves=computed(()=>moves.value.filter(m=>props.orderId||!selected.value||m.item===selected.value))
const quantity=ref('')
const note=ref('')
const kind=ref('receive')
const blank=()=>({name:'',sku:'',minimum:'0',unit:'pcs' as Unit})
const draft=ref(blank())
const format=(n:number,u:Unit)=>(n/1000).toLocaleString(locale.value)+' '+t('stock.'+u)
function parse(text:string,unit:Unit){
  const match=/^(\d{1,7})(?:[,.](\d{1,3}))?$/.exec(text.trim())
  if(!match)return null
  const n=Number(match[1])*1000+Number((match[2]||'').padEnd(3,'0'))
  return n>2000000000||unit==='pcs'&&n%1000?null:n
}
async function load(){
  busy.value=true
  error.value=''
  try{
    const {data}=await api.get('/stock',{params:{orderId:props.orderId}})
    items.value=data.items
    moves.value=data.moves
    if(!current.value)selected.value=''
  }catch{error.value=t('crm.error')}
  finally{busy.value=false}
}
onMounted(load)
function choose(item?:Item,edit=false){
  selected.value=item?.id||''
  draft.value=item?{name:item.name,sku:item.sku,minimum:String(item.minimum/1000),unit:item.unit}:blank()
  mode.value=!item?'new':edit?'edit':'move'
  kind.value=props.orderId?(props.cancelled?'return':'issue'):'receive'
  error.value=message.value=note.value=quantity.value=''
}
async function save(){
  if(busy.value)return
  const item=current.value
  busy.value=true
  error.value=message.value=''
  try{
    if(mode.value==='new'||mode.value==='edit'){
      const {name,sku,unit}=draft.value
      const minimum=parse(draft.value.minimum,unit)
      if(minimum===null){error.value=t('stock.invalid');return}
      if(mode.value==='edit'&&item)await api.patch('/stock/'+item.id,{name,sku,minimum,revision:item.revision})
      else selected.value=(await api.post('/stock',{name,sku,unit,minimum})).data.id
      low.value=false
      search.value=''
    }else{
      if(!item)return
      const n=parse(quantity.value,item.unit)
      if(!n){error.value=t('stock.invalid');return}
      await api.post('/stock/'+item.id+'/moves',{
        kind:kind.value,quantity:n,note:note.value,revision:item.revision,orderId:props.orderId
      })
    }
    message.value=t('stock.saved')
    mode.value=''
    await load()
  }catch(e:any){
    const code=e.response?.data?.message
    const known=['DUPLICATE_SKU','STOCK_LIMIT','EXCESS_RETURN','STALE_STOCK','CANCELLED']
    error.value=known.includes(code)?t('stock.'+code):t('crm.error')
  }finally{busy.value=false}
}
function refresh(){
  mode.value=''
  message.value=''
  load()
}
</script>

<template>
  <div class="stock" :class="{compact:orderId}">
    <template v-if="!orderId">
      <header>
        <h1>{{t('stock.title')}}</h1>
        <button class="primary" v-if="owner" :disabled="busy" @click="choose()">+ {{t('stock.add')}}</button>
      </header>
      <div class="tools">
        <input v-model="search" type="search" :placeholder="t('stock.search')" :aria-label="t('stock.search')">
        <button :aria-pressed="!low" @click="low=false">{{t('stock.all')}} · {{items.length}}</button>
        <button :aria-pressed="low" @click="low=true">{{t('stock.low')}} · {{lowItems.length}}</button>
        <button :disabled="busy" @click="refresh">{{t('crm.refresh')}}</button>
      </div>
    </template>
    <template v-else>
      <div v-for="i in used" :key="i.id" class="row"><span>{{i.name}} · {{i.sku}}</span><b>{{format(i.used,i.unit)}}</b></div>
      <p v-if="!used.length">{{t('stock.noUsage')}}</p>
      <label v-if="editable">{{t('stock.pick')}}
        <select :value="selected" :disabled="busy" @change="choose(items.find(i=>i.id===($event.target as HTMLSelectElement).value))">
          <option value="" disabled>{{t('stock.pick')}}</option>
          <option v-for="i in items" :key="i.id" :value="i.id">{{i.sku}} · {{i.name}} · {{format(i.balance,i.unit)}}</option>
        </select>
      </label>
      <button v-if="editable && current && !mode" @click="choose(current)">{{t('stock.again')}}</button>
    </template>
    <div class="grid">
      <div class="list" v-if="!orderId">
        <p v-if="!visible.length && !busy">{{t('stock.empty')}}</p>
        <button v-for="i in visible" :key="i.id" :disabled="busy" :aria-pressed="selected===i.id"
          @click="choose(i)" class="row item">
          <span>{{i.name}}<small>{{i.sku}}</small></span>
          <span class="qty" :class="{warn:i.balance<=i.minimum}">{{format(i.balance,i.unit)}}
            <small>{{t('stock.min')}} · {{format(i.minimum,i.unit)}}</small>
          </span>
        </button>
      </div>
      <div class="panel">
        <p role="status" v-if="message">{{message}}</p>
        <p role="alert" v-if="error">{{error}} <button :disabled="busy" @click="refresh">{{t('crm.refresh')}}</button></p>
        <form v-if="!orderId && owner && (mode==='new'||mode==='edit')" @submit.prevent="save">
          <h3>{{t(mode==='new'?'stock.add':'common.edit')}}</h3>
          <label>{{t('stock.name')}}<input v-model.trim="draft.name" maxlength="120" required></label>
          <label>{{t('stock.sku')}}<input v-model.trim="draft.sku" maxlength="48" required></label>
          <label>{{t('stock.unit')}}<select v-model="draft.unit" :disabled="mode==='edit'">
            <option v-for="u in ['pcs','kg','m','l']" :key="u" :value="u">{{t('stock.'+u)}}</option>
          </select></label>
          <label>{{t('stock.min')}}<input v-model="draft.minimum" inputmode="decimal" required></label>
          <button :disabled="busy" class="primary">{{t('common.save')}}</button>
          <button type="button" @click="mode=''" :disabled="busy">{{t('common.cancel')}}</button>
        </form>
        <template v-else-if="current">
          <h3>{{current.name}} · {{format(current.balance,current.unit)}}</h3>
          <button v-if="!orderId && owner" @click="choose(current,true)" :disabled="busy">{{t('common.edit')}}</button>
          <form v-if="orderId?editable && mode==='move':owner" @submit.prevent="save">
            <label>{{t('stock.action')}}<select v-model="kind">
              <option v-for="k in orderId?['issue','return']:['receive','loss']" :key="k" :value="k"
                :disabled="k==='issue'&&cancelled||k==='return'&&!current.used">{{t('stock.'+k)}}</option>
            </select></label>
            <label>{{t('stock.quantity')}} · {{t('stock.'+current.unit)}}<input v-model="quantity" inputmode="decimal" required></label>
            <label>{{t('fin.note')}}<input v-model.trim="note" maxlength="200"></label>
            <small>{{t('stock.manual')}}</small>
            <button class="primary" :disabled="busy||kind==='return'&&!current.used||kind==='issue'&&cancelled">{{t('stock.'+kind)}}</button>
          </form>
        </template>
        <p v-else-if="!orderId">{{t('stock.hint')}}</p>
        <button v-if="!orderId && current" @click="selected='';mode='';message=error=''" :disabled="busy">{{t('stock.reset')}}</button>
        <h3>{{t('stock.history')}}</h3>
        <small>{{t('stock.limit')}}</small>
        <div v-for="m in visibleMoves" :key="m.item+m.revision" class="movement">
          <div class="row"><span>{{t('stock.'+m.kind)}} · {{m.name}}</span>
            <b :class="{warn:m.delta<0}">{{m.delta>0?'+':''}}{{format(m.delta,m.unit)}}</b></div>
          <small>{{m.sku}} · {{m.actor}} · {{new Date(m.createdAt).toLocaleString(locale)}}</small>
          <small v-if="m.title">{{m.title}}</small>
          <small v-if="m.note">{{m.note}}</small>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.stock{padding:clamp(14px,3vw,34px);max-width:1450px;margin:auto;overflow-wrap:anywhere;font-size:14px}
header,.tools,.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between}
header,.tools{margin-bottom:20px}.tools{justify-content:flex-start}.tools input{flex:1 1 200px;max-width:400px}
.grid{display:grid;grid-template-columns:1.2fr 1fr;gap:20px;align-items:start}
.panel,.list{min-width:0;border:1px solid var(--border);border-radius:16px;background:var(--surface);padding:16px}
input,button,select{background:var(--surface2);color:inherit;border:1px solid var(--border);font:inherit;border-radius:9px;padding:10px;max-width:100%;min-width:0}
button{cursor:pointer;margin:4px 4px 4px 0}button:hover,button[aria-pressed=true]{border-color:var(--accent2);background:var(--bz-tint)}
button:disabled{opacity:.55;cursor:default}.primary{background:var(--accent);color:white}
.item{width:100%;text-align:left;padding:14px}.qty{text-align:right;font-weight:600}
label,input,select,small{display:block;width:100%;margin:7px 0}label{margin-top:14px}
h3{margin:14px 0 6px}small,p{color:var(--muted);font-weight:400}p{margin:12px 0}
b,[role=status]{color:var(--green)}.warn{color:var(--gold)}[role=alert]{color:var(--red)}
.movement{border-top:1px solid var(--border);margin-top:12px;padding-top:12px}
.compact,.compact .panel{padding:0;border:0;background:none}.compact .grid{display:block}
.compact{margin-top:14px}.compact .row{margin-bottom:6px}
@media(max-width:940px){.grid{grid-template-columns:minmax(0,1fr)}.list{max-height:34vh;overflow:auto}}
</style>
