import {defineStore} from 'pinia'
import {ref} from 'vue'
import api from '@/api'

type Notice={
  id:string;kind:string;createdAt:string;seen:boolean;orderId:string|null;title:string
  startsAt:string|null;endsAt:string|null;sku:string;name:string;balance:number;minimum:number;unit:string
}
type Preferences={minutes:number;overdue:boolean;stock:boolean}
export const useInbox=defineStore('inbox',()=>{
  const unread=ref(0)
  const items=ref<Notice[]>([])
  const settings=ref<Preferences>()
  const failed=ref(false)
  let request=0
  async function refresh(){
    const token=++request
    try{
      const {data}=await api.get('/inbox')
      if(token!==request)return
      items.value=data.items
      unread.value=data.unread
      settings.value=data.settings
      failed.value=false
    }catch{if(token===request)failed.value=true}
  }
  function clear(){
    request++
    items.value=[]
    unread.value=0
    settings.value=undefined
    failed.value=false
  }
  return {unread,items,settings,failed,refresh,clear}
})
