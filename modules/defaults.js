// The list reports effective Windows defaults, never the registration list alone.
export function defaultsDialog(){
 if(document.querySelector('.vt-defaults'))return
 const win=toolDialog('defaults','默认打开方式','paper',
 '<div class="va-summary"><div><b>双击文件时使用图瞳</b><small></small></div><button class="va-restore" disabled>一键恢复</button><button class="va-set vt-primary" disabled>一键设置</button></div>'+
 '<div class="va-tools"><label>'+sym('glass')+'<input placeholder="搜索格式或应用" aria-label="搜索格式或应用"></label><select aria-label="筛选格式"><option value="">全部格式</option><option value="mine">图瞳已默认</option><option value="pending">待恢复</option></select><button class="va-refresh" title="刷新默认应用" aria-label="刷新默认应用">'+sym('renew')+'</button></div>'+
 '<div class="va-line va-head"><span>格式</span><span>类别</span><span>当前默认应用</span><span>设置前的应用</span></div><div class="va-list"></div>'+
 '<div class="va-foot" role="status">正在读取 Windows 默认应用…</div>')
 const $=q=>win.querySelector(q),action=$('.va-set'),restore=$('.va-restore'),refresh=$('.va-refresh'),search=$('input'),filter=$('select'),list=$('.va-list'),note=$('.va-foot')
 let data=null,busy=false,timer=0
 function render(){
  if(!data)return
  const val=filter.value,term=search.value.trim().toLowerCase()
  const rows=data.rows.filter(r=>(!val||(val==='mine'?r.current.mine:val==='pending'?r.pending:val===r.group))&&[r.ext,r.group,r.current.label,r.previous?.label].some(v=>v?.toLowerCase().includes(term)))
  const frag=document.createDocumentFragment()
  for(const r of rows){
   const row=document.createElement('div')
   row.className='va-line'+(r.current.mine?' va-active':'')+(r.pending&&data.restoring?' va-pending':'')
   for(const text of [r.ext,r.group,r.current.label,r.previous?.label||'—']){
    const cell=document.createElement('span');cell.textContent=text;cell.title=text;row.append(cell)
   }
   frag.append(row)
  }
  list.replaceChildren(frag)
  if(!rows.length)list.textContent='没有符合条件的格式'
  $('.va-summary small').textContent='已默认 '+data.rows.filter(r=>r.current.mine).length+' / '+data.rows.length+' 个格式'+(data.registered?'　·　已保存原设置':'')
  restore.textContent=data.restoring?'继续恢复':'一键恢复'
  action.textContent=data.registered&&!data.restoring?'打开系统设置':'一键设置'
 }
 async function request(op){
  if(busy||!win.open)return
  busy=true;action.disabled=restore.disabled=refresh.disabled=true
  if(op==='set')note.textContent='正在保存原应用并登记打开方式…'
  if(op==='restore')note.textContent='正在核对需要恢复的格式…'
  try{
   const res=await fetch(findUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'defaults-'+op})})
   const state=await res.json()
   if(!res.ok||!state.rows)throw Error(state.error||'读取失败，请重试。')
   if(!win.open)return
   if(!data)for(const g of new Set(state.rows.map(r=>r.group)))filter.add(new Option(g,g))
   data=state
   const count=data.rows.filter(r=>r.pending).length
   if(op==='restore'||op==='set'||data.removed){
    filter.value=data.restoring?'pending':'';search.value='';list.scrollTop=0
   }
   if(data.restoring&&op==='status'){
    filter.value='pending'
    if(!count){clearTimeout(timer);timer=setTimeout(check,0)}
   }
   render()
   note.textContent=data.error||(data.removed?'已撤销图瞳的格式登记。原来未设置的格式由 Windows 决定打开方式。':
    data.restoring?'还有 '+count+' 项。请在 Windows 中按最后一列改回，返回此处自动核对。':
    data.elsewhere?'另一份图瞳已登记。点击「一键设置」将改用当前程序路径。':
    data.registered?'在 Windows 默认应用中选择要交给图瞳的格式。切回此窗口可查看结果。':
    '一键登记全部支持的格式并备份原应用。默认打开方式需在 Windows 中确认。')
  }catch(err){note.textContent=err.message==='Failed to fetch'?'请从根目录的「万创·图瞳.exe」打开，关闭其他版本后重试。':err.message}
  finally{busy=false;action.disabled=!data;restore.disabled=!data?.owner;refresh.disabled=false}
 }
 action.onclick=()=>request(data.registered&&!data.restoring?'open':'set')
 restore.onclick=()=>request('restore')
 const check=()=>request(data?.restoring?'check':'status')
 refresh.onclick=check
 search.oninput=filter.onchange=()=>{list.scrollTop=0;render()}
 const focus=()=>{clearTimeout(timer);timer=setTimeout(check,320)}
 window.addEventListener('focus',focus)
 win.addEventListener('close',()=>{clearTimeout(timer);window.removeEventListener('focus',focus)},{once:true})
 request('status')
}
