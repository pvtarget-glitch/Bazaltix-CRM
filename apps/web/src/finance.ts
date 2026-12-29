export type Kind='price'|'payment'|'refund'|'expense'|'recovery'
export type Entry={revision:number;amount:number;day:string;kind:Kind;note:string}
export type Totals={paid:number;expenses:number;net:number}
export function money(value:number,locale:string){
  return new Intl.NumberFormat(locale,{style:'currency',currency:'RUB'}).format(value/100)
}
export function kopecks(text:string) {
  const match=/^(\d{1,8})(?:[,.](\d{1,2}))?$/.exec(text.trim())
  if(!match)return null
  return Number(match[1])*100+Number((match[2]||'').padEnd(2,'0'))
}
