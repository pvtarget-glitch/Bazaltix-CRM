<script setup lang="ts">
import {ref,computed,onMounted,watch} from 'vue'
import {useI18n} from 'vue-i18n'
import api from '@/api'

type State = {
  keys:{id:string,name:string,scopes:string[],used:string|null}[]
  targets:string[]
  hooks:{id:string,url:string,paused:boolean}[]
  log:{id:string,kind:string,source:string,result:string,attempts:number,created:string,due:string|null}[]
}
const {t,locale}=useI18n()
const data=ref<State>()
const name=ref(''),url=ref(''),secret=ref(''),error=ref('')
const scopes=ref<string[]>([])
const busy=ref(false)
const notice=ref<HTMLElement>()
watch(secret,value=>{if(value)notice.value?.focus()},{flush:'post'})
const free=computed(()=>data.value?.targets.filter(u=>!data.value?.hooks.some(h=>h.url===u)) || [])
const date=(v:string)=>new Date(v).toLocaleString(locale.value)
async function run(kind?:'keys'|'hooks',id?:string) {
  if(busy.value || secret.value || (id && !confirm(t('exchange.confirm'))))return
  busy.value=true
  error.value=''
  try{
    if(kind){
      if(id)await api.delete('/v1/'+kind+'/'+id)
      else if(kind==='keys'){
        secret.value=(await api.post('/v1/keys',{name:name.value,scopes:scopes.value})).data.token
        name.value=''
        scopes.value=[]
      }else{
        secret.value=(await api.post('/v1/hooks',{url:url.value})).data.secret
      }
    }
    data.value=(await api.get<State>('/v1/integrations')).data
    url.value=free.value[0] || ''
  }catch(e:any){
    error.value=e.response?.status===409?'exchange.duplicate':'exchange.failed'
  }finally{busy.value=false}
}
onMounted(()=>run())
</script>

<template>
  <section class="exchange">
    <header>
      <h1>{{t('exchange.title')}}</h1>
      <button class="bz-button" @click="run()" :disabled="busy||!!secret">{{t('crm.refresh')}}</button>
    </header>
    <p v-if="error" role="alert" class="bz-error">{{t(error)}}</p>
    <div v-if="secret" ref="notice" tabindex="-1" class="bz-card once" role="status">
      <strong>{{t('exchange.once')}}</strong>
      <code>{{secret}}</code>
      <button class="bz-button" @click="secret=''">{{t('exchange.close')}}</button>
    </div>
    <fieldset v-if="data" :disabled="busy||!!secret">
      <article class="bz-card">
        <h2>{{t('exchange.keys')}}</h2>
        <form @submit.prevent="run('keys')">
          <label>{{t('exchange.source')}}
            <input v-model="name" class="bz-field" required pattern="[a-z0-9][a-z0-9._\-]{0,47}" maxlength="48" placeholder="my-site">
          </label>
          <label><input v-model="scopes" type="checkbox" value="orders:create"> {{t('exchange.create')}}</label>
          <label><input v-model="scopes" type="checkbox" value="orders:status"> {{t('exchange.status')}}</label>
          <label><input v-model="scopes" type="checkbox" value="orders:documents"> {{t('exchange.documents')}}</label>
          <button class="bz-button bz-primary" :disabled="!scopes.length||!name">{{t('exchange.issue')}}</button>
        </form>
        <div v-for="k in data.keys" :key="k.id" class="row">
          <div><strong>{{k.name}}</strong><small>{{k.scopes.join(' · ')}}</small>
            <small v-if="k.used">{{t('exchange.used')}} · {{date(k.used)}}</small></div>
          <button class="bz-button" @click="run('keys',k.id)">{{t('exchange.revoke')}}</button>
        </div>
      </article>
      <article class="bz-card">
        <h2>{{t('exchange.hooks')}}</h2>
        <p>{{t('exchange.hint')}}</p>
        <p v-if="!data.targets.length">{{t('exchange.setup')}}</p>
        <form v-if="free.length" @submit.prevent="run('hooks')">
          <select class="bz-field" v-model="url" aria-label="Webhook URL">
            <option v-for="item in free" :key="item">{{item}}</option>
          </select>
          <button class="bz-button bz-primary">{{t('exchange.add')}}</button>
        </form>
        <div v-for="h in data.hooks" :key="h.id" class="row">
          <div>{{h.url}}<small>{{t(h.paused||!data.targets.includes(h.url)?'exchange.paused':'exchange.active')}}</small></div>
          <button class="bz-button" @click="run('hooks',h.id)">{{t('exchange.remove')}}</button>
        </div>
      </article>
      <article class="bz-card">
        <h2>{{t('exchange.log')}}</h2>
        <p v-if="!data.log.length">{{t('exchange.empty')}}</p>
        <div v-for="j in data.log" :key="j.source+j.id" class="row">
          <div><strong>{{j.kind}}</strong> · {{j.source}}
            <small>{{date(j.created)}} · {{j.id}}</small>
            <small v-if="j.due && j.attempts">{{t('exchange.next')}} · {{date(j.due)}}</small>
          </div>
          <div>
            <strong :class="j.result.startsWith('2')?'bz-success':j.due?'bz-warning':'bz-error'">
              {{['network','queued'].includes(j.result)?t('exchange.'+j.result):'HTTP '+j.result}}
            </strong>
            <small>{{t('exchange.attempts')}} · {{j.attempts}}</small>
          </div>
        </div>
      </article>
    </fieldset>
  </section>
</template>

<style scoped>
.exchange{max-width:1120px;padding:12px clamp(16px,3vw,34px) 36px;overflow-wrap:anywhere}
header,form,.row{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
fieldset{display:grid;gap:16px;border:0;padding:0;min-width:0}
header,.once,h2{margin-bottom:16px}
h1{font-size:clamp(22px,3vw,30px)}
h2{font-size:19px}
p,small{display:block;color:var(--bz-muted);line-height:1.55;margin-top:5px}
p.bz-error{color:var(--bz-error);margin-bottom:14px}
article,.row>div,label{min-width:0}
form{margin-top:16px;font-size:14px;align-items:center}
label{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
input,select{max-width:100%;accent-color:var(--bz-accent)}
input[type=checkbox]{width:17px;height:17px}
.row{border-top:1px solid var(--bz-line);padding-top:14px;margin-top:16px;font-size:14px}
code{display:block;padding:14px;background:var(--bz-bg);margin:14px 0;user-select:all}
@media(max-width:600px){.bz-card{padding:15px}form{align-items:stretch;flex-direction:column}input.bz-field{width:100%}}
</style>
