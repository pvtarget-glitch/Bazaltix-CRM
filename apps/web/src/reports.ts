import {eachDayOfInterval,format,parseISO} from 'date-fns'

type Base={assigneeId:string;assignee:string;title:string;customer:string;day:string}
type Order=Base & {id:string;stage:'new'|'active'|'done'|'cancelled'}
type Transaction=Base & {orderId:string;kind:'payment'|'refund'|'expense'|'recovery';amount:number;note:string}
export type Snapshot={from:string;to:string;zone:string;orders:Order[];entries:Transaction[]}
function counters(){
  return {count:0,new:0,active:0,done:0,cancelled:0,paid:0,expenses:0,net:0}
}
export const metrics=['count','new','active','done','cancelled','paid','expenses','net'] as const
export type Metric=typeof metrics[number]
export const cash=(key:Metric)=>['paid','expenses','net'].includes(key)
export const label=(key:Metric)=>cash(key)?'fin.'+key:key==='count'?'crm.orders':'crm.'+key
export function aggregate(data:Snapshot,id:string){
  const total=counters()
  const team=new Map<string,ReturnType<typeof counters> & {name:string;id:string}>()
  const daily=new Map(eachDayOfInterval({start:parseISO(data.from),end:parseISO(data.to)})
    .map(d=>[format(d,'yyyy-MM-dd'),counters()]))
  const orders=data.orders.filter(o=>!id||id===o.assigneeId)
  const entries=data.entries.filter(e=>!id||id===e.assigneeId)
  function groups(row:Base){
    if(!team.has(row.assigneeId))team.set(row.assigneeId,{...counters(),name:row.assignee,id:row.assigneeId})
    return [total,team.get(row.assigneeId)!,daily.get(row.day)!]
  }
  for(const order of orders)for(const g of groups(order)){
    g.count++
    g[order.stage]++
  }
  for(const e of entries)for(const g of groups(e)){
    if(e.kind==='payment'||e.kind==='refund')g.paid+=e.kind==='refund'?-e.amount:e.amount
    else g.expenses+=e.kind==='recovery'?-e.amount:e.amount
    g.net=g.paid-g.expenses
  }
  return {...data,orders,entries,total,team:[...team.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name)),
    daily:[...daily].map(([day,values])=>({day,...values}))}
}
export type Report=ReturnType<typeof aggregate>
