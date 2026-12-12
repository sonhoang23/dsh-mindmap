import { createElement as h, useEffect, useState } from 'react'
import type { NodeSourceMap } from './node-source-map.ts'
import { relationDefaults,recoveryCandidates } from './relations.ts'
import type { RelationAppearance, RelationCommand, RelationState } from './relations.ts'

export function RelationEditor(p:{map?:NodeSourceMap;state:RelationState;selected?:string;edgeId?:string;busy:boolean;onClose():void;onEdge(id?:string):void;onCommit(command:RelationCommand):boolean}){
  const [from,setFrom]=useState(p.selected??''),[to,setTo]=useState('')
  const [appearance,setAppearance]=useState<RelationAppearance>({...relationDefaults})
  const [error,setError]=useState('')
  const [recover,setRecover]=useState(false)
  const [bindings,setBindings]=useState<Record<string,string>>({})
  const edge=p.state.links.find(e=>e.id===p.edgeId)
  useEffect(()=>{
    if(edge){setFrom(edge.source);setTo(edge.target);setAppearance({style:edge.style,arrow:edge.arrow,color:edge.color,label:edge.label})}
    setError('');setRecover(false);setBindings({})
  },[p.edgeId,p.map?.revision])
  const nodes=p.map?.nodes.filter(n=>n.label)??[]
  const name=(id:string)=>p.map?.byId.get(id)?.rawLabel??id
  const btn=(text:string,onClick:()=>void,disabled=false)=>h('button',{type:'button',onClick,disabled:p.busy||disabled},text)
  const resetForm=()=>{p.onEdge(undefined);setFrom(p.selected??'');setTo('');setAppearance({...relationDefaults});setError('')}
  const commit=(command:RelationCommand)=>{
    if(p.onCommit(command)){resetForm();return}
    setError('Không thể áp dụng. Kiểm tra thông báo hoặc chọn lại node.')
  }
  const picker=(label:string,value:string,set:(s:string)=>void)=>h('label',null,label,
    h('select',{value,onChange:(e:{target:{value:string}})=>set(e.target.value),disabled:p.busy},
      h('option',{value:''},'Chọn node'),...nodes.map(n=>h('option',{key:n.ref.id,value:n.ref.id},'　'.repeat(Math.min(8,n.path.length))+(n.rawLabel??n.kind)))),
    btn('Dùng node đang chọn',()=>set(p.selected??''),!p.selected||!p.map?.byId.get(p.selected)?.label))
  const options=(label:string,field:'style'|'arrow',items:[string,string][])=>h('label',null,label,
    h('select',{value:appearance[field],disabled:p.busy,onChange:(e:{target:{value:string}})=>setAppearance(a=>({...a,[field]:e.target.value}))},
      ...items.map(([value,text])=>h('option',{key:value,value},text))))
  return h('section',{className:'dsh-mm-relations-panel',role:'region','aria-label':'Liên kết giữa node'},
    h('div',{className:'dsh-mm-relations-heading'},h('strong',null,'Liên kết node'),btn('Đóng',p.onClose)),
    p.state.warning?h('div',{role:'alert'},h('p',null,p.state.warning),
      p.state.graph&&p.map?btn(recover?'Hủy khôi phục':'Khôi phục liên kết',()=>{setRecover(v=>!v);setBindings(recoveryCandidates(p.map!,p.state.graph!))}):null,
      recover&&p.state.graph?h('div',{className:'dsh-mm-relations-fields'},
        h('small',null,'Kiểm tra từng đầu mút. Gợi ý không phải bằng chứng định danh; xác nhận đúng node trước khi áp dụng.'),
        ...Object.entries(p.state.graph.anchors).map(([id,a])=>h('label',{key:id},a.label+' · vị trí cũ '+(a.path.map(i=>i+1).join('.')||'gốc'),
          h('select',{value:bindings[id]??'',disabled:p.busy,onChange:(e:{target:{value:string}})=>setBindings(b=>({...b,[id]:e.target.value}))},
            h('option',{value:''},'Chọn node hiện tại'),...nodes.map(n=>h('option',{key:n.ref.id,value:n.ref.id},(n.path.map(i=>i+1).join('.')||'gốc')+' · '+(n.rawLabel??n.kind)))))),
        btn('Xác nhận khôi phục',()=>{if(window.confirm('Áp dụng các đầu mút đã chọn cho toàn bộ liên kết? Có thể hoàn tác.'))commit({kind:'recover',bindings})},Object.keys(p.state.graph.anchors).some(id=>!bindings[id])||new Set(Object.values(bindings)).size!==Object.keys(p.state.graph.anchors).length)):null,
      btn('Xóa cấu hình liên kết',()=>{if(window.confirm('Xóa tất cả dữ liệu liên kết? Có thể hoàn tác.'))commit({kind:'reset'})}),
      error?h('small',{role:'alert'},error):null):
    h('div',{className:'dsh-mm-relations-fields'},
      h('label',null,'Liên kết hiện có ('+p.state.links.length+')',
        h('select',{value:p.edgeId??'',onChange:(e:{target:{value:string}})=>{if(e.target.value)p.onEdge(e.target.value);else resetForm()},disabled:p.busy},
          h('option',{value:''},'Tạo liên kết mới'),...p.state.links.map(e=>h('option',{key:e.id,value:e.id},name(e.source)+' → '+name(e.target)+(e.label?' · '+e.label:''))))),
      picker('Node nguồn',from,setFrom),picker('Node đích',to,setTo),
      h('div',{className:'dsh-mm-relations-row'},options('Đường nối','style',[['dashed','Nét đứt'],['solid','Nét liền'],['dotted','Chấm']]),options('Mũi tên','arrow',[['one','Một chiều'],['both','Hai chiều'],['none','Không']])),
      h('label',null,'Màu',h('input',{type:'color',value:appearance.color,disabled:p.busy,onChange:(e:{target:{value:string}})=>setAppearance(a=>({...a,color:e.target.value}))})),
      h('label',null,'Nhãn liên kết',h('input',{value:appearance.label,maxLength:120,placeholder:'Ví dụ: phụ thuộc',disabled:p.busy,onChange:(e:{target:{value:string}})=>setAppearance(a=>({...a,label:e.target.value}))})),
      h('div',{className:'dsh-mm-relations-row'},btn(edge?'Cập nhật':'Tạo liên kết',()=>commit({kind:'upsert',id:edge?.id,from,to,appearance}),!from||!to||from===to),
        edge?btn('Xóa đường nối',()=>commit({kind:'delete',id:edge.id})):null,edge?btn('Tạo mới',resetForm):null),
      h('small',null,'Chọn node trên sơ đồ rồi dùng nút tương ứng, hoặc chọn trong danh sách. Nhiều nguồn có thể cùng nối một đích.'),
      error?h('small',{role:'alert'},error):null))
}
