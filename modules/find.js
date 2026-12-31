// Search by filename without importing results into the asset library.
const findUrl='http://127.0.0.1:47868/search'
let lastFind={q:'',kind:'',drive:'',paths:false,sort:'',desc:false}
window.addEventListener('keydown',e=>{
 if(e.ctrlKey&&e.shiftKey&&!e.altKey&&e.code==='KeyF'&&!e.repeat&&!document.querySelector('dialog[open]')){
  e.preventDefault();e.stopPropagation();findDialog(document.querySelector('header:not([inert]) .search input')?.value?.trim()||undefined)
 }
},true)
function findDialog(initial){
 if(document.querySelector('dialog.vt-find'))return
 const win=toolDialog('find','全盘搜索','find',
 '<div class="vf-body"><div class="vf-tools"><label class="vf-query">'+sym('glass')+
 '<input autofocus type="text" maxlength="220" aria-label="搜索文件名" placeholder="输入文件名、多个关键词或 *.pdf" spellcheck="false" autocomplete="off">'+
 '<button class="vf-clear" title="清空搜索" aria-label="清空搜索" hidden>'+sym('close')+'</button></label>'+
 '<select class="vf-drive" aria-label="搜索磁盘"><option value="">全部磁盘</option></select>'+
 '<select class="vf-kind" aria-label="搜索类型"><option value="">全部类型</option><option value="file">文件</option><option value="folder">文件夹</option></select>'+
 '<label class="vf-paths"><input type="checkbox">匹配路径</label>'+
 '<button class="vf-refresh" title="刷新索引 (F5)" aria-label="刷新索引">'+sym('renew')+'</button></div>'+
 '<div class="vf-info"><span class="vf-status" role="status">正在连接索引…</span><span class="vf-hints">空格分词　·　* 任意字符　·　? 单个字符</span></div>'+
 '<div class="vf-columns vf-grid"><button data-sort="name">名称</button><button data-sort="path">所在位置</button><button data-sort="size">大小</button><button data-sort="date">修改时间</button></div>'+
 '<div class="vf-list" role="listbox" aria-label="搜索结果"></div>'+
 '<div class="vf-empty">'+sym('find')+'<b>正在准备文件索引…</b><small></small></div>'+
 '<div class="vf-pager"><span class="vf-total"></span><small class="vf-ms"></small><button class="vf-prev" title="上一页" aria-label="上一页">'+sym('left')+'</button><span class="vf-page"></span><button class="vf-next" title="下一页" aria-label="下一页">'+sym('right')+'</button></div>'+
 '<div class="vf-selection"><span class="vf-picked" dir="ltr">↑ ↓ 选择　　Enter 查看</span><button class="vf-copy" title="复制完整路径 (Ctrl+C)">'+sym('copy')+'复制路径</button><button class="vf-show" title="在资源管理器中选中 (Ctrl+Enter)">'+sym('folder')+'定位</button><button class="vf-open vt-primary">预览</button></div></div>')
 const $=s=>win.querySelector(s),query=$('.vf-query input'),drive=$('.vf-drive'),kind=$('.vf-kind'),paths=$('.vf-paths input')
 const list=$('.vf-list'),empty=$('.vf-empty'),status=$('.vf-status'),picked=$('.vf-picked')
 const sorts=[...win.querySelectorAll('[data-sort]')],prev=$('.vf-prev'),next=$('.vf-next'),reload=$('.vf-refresh')
 const show=$('.vf-show'),open=$('.vf-open'),copy=$('.vf-copy'),clear=$('.vf-clear')
 let {sort,desc}=lastFind,desired=lastFind.drive
 let rows=[],index=-1,total=0,page=0,revision=-1,shown=-1,sequence=0,searching=false,queued=false,delay,check,toast,reading=false,lastDrives='',stopped=false
 // Keep the same row under the pointer for both clicks during live indexing.
 let holdUntil=0
 list.addEventListener('pointerdown',()=>{holdUntil=performance.now()+650})
 const controller=new AbortController()
 if(typeof initial==="string"){desired="";query.value=initial.slice(0,220);kind.value="";paths.checked=false}
 else{query.value=lastFind.q;kind.value=lastFind.kind;paths.checked=lastFind.paths}
 clear.hidden=!query.value
 const count=n=>n.toLocaleString('zh-CN')
 const filepath=f=>f.dir+f.name
 const remember=()=>lastFind={q:query.value,drive:drive.value,kind:kind.value,sort,desc,paths:paths.checked}
 const options=()=>({...remember(),page,action:'find'})
 async function request(data){
  // Retry read-only calls during a launcher handover, never duplicate an open.
  for(let attempt=0;;attempt++){try{
  const r=await fetch(findUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store',signal:controller.signal})
  const d=await r.json()
  if(!r.ok||d.error)throw Error(d.error||'请刷新索引')
  return d
  }catch(e){
   if(stopped||attempt>=2||!['state','find'].includes(data.action))throw e
   await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)))
  }}
 }
 function say(s){
  clearTimeout(toast);picked.textContent=s
  toast=setTimeout(selection,2600)
 }
 function selection(){
  clearTimeout(toast)
  const f=rows[index]
  picked.textContent=picked.title=f?filepath(f):'↑ ↓ 选择　　Enter 查看'
  copy.disabled=!f;show.disabled=!f||f.link;open.disabled=!f||f.link;open.hidden=!f||!f.openable
  open.textContent=f?.preview?'预览':'打开'
  show.classList.toggle('vt-primary',!!f&&!f.openable&&!f.link)
 }
 function choose(i,scroll=true){
  const target=list.children[i];if(!target)return
  list.children[index]?.setAttribute('aria-selected','false')
  index=i;target.setAttribute('aria-selected','true');selection()
  if(scroll)target.scrollIntoView({block:'nearest'})
 }
 async function use(action){
  const f=rows[index];if(!f||shown!==sequence)return
  if(action==='copy'){say(await cp(filepath(f),win)?'路径已复制':'复制失败');return}
  if(f.link){say('链接项目可复制路径');return}
  if(!f.openable)action='show'
  try{await request({action,dir:f.dir,name:f.name,folder:f.folder})}
  catch(e){say(e.message)}
 }
 function message(title,sub=''){
  empty.hidden=false;list.hidden=true
  $('.vf-empty b').textContent=title;$('.vf-empty small').textContent=sub
 }
 function failed(e){
  if(stopped)return
  status.textContent='未连接索引';status.classList.remove('ready')
  message('正在重新连接索引…',e.message==='Failed to fetch'?'连接恢复后会继续搜索，或点击刷新':e.message)
  reload.disabled=false;rows=[];total=0;index=-1;page=0;selection();summary(0);revision=-1
 }
 function progress(s){
  const signature=JSON.stringify(s.drives)
  if(lastDrives!==signature){
   let active=lastDrives?drive.value:desired;lastDrives=signature
   drive.replaceChildren(new Option('全部磁盘',''))
   for(const root of s.drives)drive.add(new Option(root.length>3?root.slice(0,-1).split('\\').pop()+':':root.slice(0,2),root))
   if(s.drives.includes(active))drive.value=active
   else if(active)page=0
  }
  const parts=[(s.working?s.loaded?'正在核对索引':'正在建立索引':'已索引')+' '+count(s.indexed)+' 项']
  if(!s.working&&s.missed)parts.push('跳过 '+count(s.missed)+' 个目录')
  if(!s.watching)parts.push('请手动刷新')
  if(!s.writing)parts.push('未写入缓存')
  status.textContent=parts.join(' · ');status.classList.toggle('ready',!s.working&&!!s.drives.length)
  status.title='只搜索当前用户可访问的本地目录，不跟随目录链接'
  reload.disabled=s.working
 }
 function summary(ms){
  $('.vf-total').textContent=(query.value.trim()?'找到 ':'共 ')+count(total)+' 项'
  $('.vf-ms').textContent=total||revision>=0?ms+' ms':''
  $('.vf-page').textContent=(total?page+1:0)+' / '+count(Math.ceil(total/60))
  prev.disabled=!page;next.disabled=(page+1)*60>=total
  for(const b of sorts){
   const selected=b.dataset.sort===sort
   b.classList.toggle('sorted',selected)
   b.dataset.direction=selected?(desc?'↓':'↑'):''
  }
 }
 function render(d,keep){
  const old=rows[index],y=keep?list.scrollTop:0
  const same=keep&&rows.length>0&&!list.hidden&&JSON.stringify(rows)===JSON.stringify(d.rows)
  rows=d.rows;total=d.total;page=d.page
  revision=d.state.revision;progress(d.state);summary(d.ms)
  if(same)return
  index=-1
  if(!rows.length){
   if(!d.state.drives.length)message('没有可用的本地磁盘','连接磁盘后刷新索引')
   else if(d.state.working)message('正在建立索引…','找到匹配项后会自动显示')
   else message('没有匹配的项目','试试缩短关键词，或勾选「匹配路径」')
   list.replaceChildren();selection();return
  }
  list.hidden=false;empty.hidden=true
  const frag=document.createDocumentFragment()
  const needle=query.value.trim().split(/\s+/).find(x=>!/[?*"\\/:]/.test(x))?.toLowerCase()
  for(const [i,f] of rows.entries()){
   const el=document.createElement('div')
   el.className='vf-row vf-grid';el.style.userSelect='none';el.setAttribute('role','option');el.setAttribute('aria-selected','false')
   el.innerHTML='<div>'+sym(f.folder?'folder':f.preview?'image':'paper')+'<span></span></div><span></span><span></span><span></span>'
   const name=el.querySelector('span'),pos=needle?f.name.toLowerCase().indexOf(needle):-1
   if(pos>=0){
    const match=document.createElement('mark');match.textContent=f.name.slice(pos,pos+needle.length)
    name.append(f.name.slice(0,pos),match,f.name.slice(pos+needle.length))
   }else name.textContent=f.name
   el.title=filepath(f)
   const parent=el.children[1],tail=document.createElement('bdi')
   parent.className='vf-dir';parent.title=f.dir
   tail.dir='ltr';tail.textContent=f.dir.slice(3)
   parent.append(f.dir.slice(0,3),tail)
   el.children[2].textContent=f.folder?'—':f.size>=1073741824?(f.size/1073741824).toFixed(2)+' GB':byteLabel(f.size)
   el.children[3].textContent=f.date
   el.onclick=()=>choose(i,false);el.ondblclick=()=>{choose(i,false);use('preview')}
   frag.append(el)
  }
  list.replaceChildren(frag);list.scrollTop=y
  const at=keep&&old?rows.findIndex(f=>filepath(f)===filepath(old)):-1
  if(at>=0)choose(at,false);else selection()
 }
 async function run(keep=false){
  if(stopped)return
  if(searching){queued=true;return}
  const ticket=sequence;searching=true
  try{
   const result=await request(options())
   if(!stopped&&ticket===sequence){if(keep&&performance.now()<holdUntil)return;shown=ticket;render(result,keep)}
  }catch(e){if(ticket===sequence)failed(e)}
  finally{searching=false;if(queued&&!stopped){queued=false;run()}}
 }
 function change(ms=0,reset=true){
  clearTimeout(delay);sequence++;clear.hidden=!query.value;copy.disabled=show.disabled=open.disabled=true
  if(reset)page=0
  delay=setTimeout(()=>{delay=0;run()},ms)
 }
 async function sync(refresh=false){
  if(stopped||reading&&!refresh||delay&&!refresh||searching&&!refresh)return
  reading=true
  try{
   const d=await request({action:refresh?'refresh':'state'})
   if(stopped||searching||delay)return
   const before=drive.value
   progress(d)
   if(refresh||before!==drive.value||revision<0)change()
   else if(!searching&&!delay&&d.revision!==revision)run(true)
  }catch(e){if(!searching&&!delay)failed(e)}
  finally{reading=false}
 }
 query.oninput=e=>{if(!e.isComposing)change(110)}
 query.oncompositionend=()=>change(110)
 clear.onclick=()=>{query.value='';query.focus();change()}
 kind.onchange=drive.onchange=paths.onchange=()=>change()
 for(const b of sorts)b.onclick=()=>{
  const key=b.dataset.sort
  if(sort===key)desc=!desc;else{sort=key;desc=key==='date'||key==='size'}
  change()
 }
 prev.onclick=()=>{if(page){page--;change(0,false)}}
 next.onclick=()=>{if((page+1)*60<total){page++;change(0,false)}}
 reload.onclick=()=>{reload.disabled=true;sync(true)}
 copy.onclick=()=>use('copy');open.onclick=()=>use('preview');show.onclick=()=>use('show')
 win.addEventListener('keydown',e=>{
  if(e.isComposing||e.target.tagName==='SELECT')return
  if(e.key==='F5'){e.preventDefault();reload.click()}
  else if(e.ctrlKey&&e.code==='KeyF'){e.preventDefault();query.focus();query.select()}
  else if(e.ctrlKey&&e.code==='KeyC'&&!(e.target===query&&query.selectionStart!==query.selectionEnd)){e.preventDefault();use('copy')}
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();choose(index<0?(e.key==='ArrowUp'?rows.length-1:0):index+(e.key==='ArrowUp'?-1:1))}
  else if(e.key==='PageDown'||e.key==='PageUp'){e.preventDefault();(e.key==='PageDown'?next:prev).click()}
  else if(e.key==='Enter'&&e.target.tagName!=='BUTTON'){
   e.preventDefault();if(!e.repeat&&shown===sequence)use(e.ctrlKey?'show':'preview')
  }
 })
 win.addEventListener('close',()=>{stopped=true;remember();controller.abort();clearTimeout(delay);clearTimeout(toast);clearInterval(check)},{once:true})
 query.focus();query.select();selection();summary(0);sync()
 check=setInterval(()=>{if(!document.hidden)sync()},1450)
}
