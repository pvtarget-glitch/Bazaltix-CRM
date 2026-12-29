import {strToU8,zipSync} from 'fflate'
import {cash,label,metrics,type Report} from './reports'

type Cell=string|number
type Sheet={name:string;rows:Cell[][];widths:number[];money:number[]}
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const type='application/vnd.openxmlformats-officedocument.spreadsheetml'
function escapeXml(s:string){
  return s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replace(/&/g,'&amp;')
    .replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
}
// All user data is stored as inline text, including strings beginning with '='.
function worksheet(sheet:Sheet){
  const cols=sheet.widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')
  const rows=sheet.rows.map((row,i)=>{
    const cells=row.map((v,j)=>{
      const ref=String.fromCharCode(65+j)+(i+1)
      if(typeof v==='number')return `<c r="${ref}" s="${sheet.money.includes(j)?2:0}"><v>${v}</v></c>`
      return `<c r="${ref}" s="${i===0?1:0}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(v)}</t></is></c>`
    }).join('')
    return `<row r="${i+1}" ht="${i===0?26:19}" customHeight="1">${cells}</row>`
  }).join('')
  return `<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${rows}</sheetData><autoFilter ref="A1:${String.fromCharCode(64+sheet.widths.length)}${sheet.rows.length}"/></worksheet>`
}
const styles=`<styleSheet xmlns="${ns}">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF534198"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf xfId="0" numFmtId="4" applyNumberFormat="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`

export function download(report:Report,t:(key:string)=>string,scope:string){
  const headers=metrics.map(k=>t(label(k))+(cash(k)?' (₽)':''))
  const values=(r:Report['total'])=>metrics.map(k=>cash(k)?r[k]/100:r[k])
  const widths=[28,14,14,14,14,16,40,22,28]
  const sheets:Sheet[]=[
    {name:t('reports.summary'),widths,money:[6,7,8],rows:[
      [t('reports.period'),...headers],[report.from+' — '+report.to,...values(report.total)],
      [t('crm.assignee'),scope],[t('reports.zone'),report.zone],[t('reports.basis')]]},
    {name:t('crm.team'),widths:[...widths,40],money:[6,7,8],rows:[
      [t('crm.assignee'),...headers,'ID'],...report.team.map(m=>[m.name,...values(m),m.id])]},
    {name:t('reports.days'),widths,money:[6,7,8],rows:[
      [t('reports.date'),...headers],...report.daily.map(d=>[d.day,...values(d)])]},
    {name:t('crm.orders'),widths:[18,42,30,28,18,40],money:[],rows:[
      [t('reports.date'),t('crm.order'),t('crm.customer'),t('crm.assignee'),t('crm.status'),'ID'],
      ...report.orders.map(o=>[o.day,o.title,o.customer,o.assignee,t('crm.'+o.stage),o.id])]},
    {name:t('fin.title'),widths:[22,42,28,28,28,20,45,40],money:[5],rows:[
      [t('fin.date'),t('crm.order'),t('crm.customer'),t('crm.assignee'),t('fin.kind'),t('fin.amount'),t('fin.note'),'ID'],
      ...report.entries.map(e=>[e.day,e.title,e.customer,e.assignee,t('fin.'+e.kind),
        (['refund','expense'].includes(e.kind)?-1:1)*e.amount/100,e.note,e.orderId])]}
  ]
  const files:Record<string,Uint8Array>={}
  function put(path:string,xml:string){files[path]=strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+xml)}
  const links=(s:string)=>`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${s}</Relationships>`
  const link=(id:number,kind:string,path:string)=>`<Relationship Id="rId${id}" Type="${rel}/${kind}" Target="${path}"/>`
  put('_rels/.rels',links(link(1,'officeDocument','xl/workbook.xml')))
  put('xl/styles.xml',styles)
  put('xl/workbook.xml',`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>`+
    sheets.map((s,i)=>`<sheet name="${escapeXml(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')+'</sheets></workbook>')
  put('xl/_rels/workbook.xml.rels',links(sheets.map((_,i)=>link(i+1,'worksheet',`worksheets/sheet${i+1}.xml`)).join('')+link(6,'styles','styles.xml')))
  put('[Content_Types].xml',`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/>
    <Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>`+
    sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="${type}.worksheet+xml"/>`).join('')+'</Types>')
  sheets.forEach((s,i)=>put(`xl/worksheets/sheet${i+1}.xml`,worksheet(s)))
  const blob=new Blob([new Uint8Array(zipSync(files,{level:3}))],{type:type+'.sheet'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download='Bazaltix-'+report.from+'_'+report.to+'.xlsx'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
