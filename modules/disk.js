// This view reads the shared filename index. Only an explicit open goes to the viewer.
async function diskRequest(body,signal){
 const response=await fetch(findUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal,cache:'no-store'})
 const result=await response.json()
 if(!response.ok||result.error)throw Error(result.error||'请刷新索引')
 return result
}
export const diskRefresh=()=>window.dispatchEvent(new Event('vp-scan-refresh'))
export function diskClear(){
 diskRequest({action:'clear-art'}).then(()=>window.dispatchEvent(new Event('vp-scan-cover'))).catch(()=>{})
}
export function diskLaunch(f,open){
 return f.jsxs('button',{className:'vd-launch outline',title:'全盘扫描 · 仅显示图瞳支持的格式','aria-label':'全盘扫描',onClick:open,
  children:[dsIcon(f,'drive'),f.jsx('span',{children:'全盘扫描'})]})
}
export function diskArt(file,src){
 if(!file?.path||/\.(png|jpe?g|bmp|gif)$/i.test(file.path)&&file.size<=24*1024*1024)return
 try{
  const w=src.naturalWidth||src.width,h=src.naturalHeight||src.height
  if(!w||!h)return
  const scale=Math.min(1,192/Math.max(w,h)),canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale))
  const g=canvas.getContext('2d')
  g.fillStyle=src.dataset?.paper==='charcoal'?'#27272b':'white'
  g.fillRect(0,0,canvas.width,canvas.height)
  g.drawImage(src,0,0,canvas.width,canvas.height)
  diskRequest({action:'scan-art',media:[file.path,canvas.toDataURL('image/jpeg',.85).split(',')[1]]}).catch(()=>{})
 }catch{}
}
function diskLevel(ext){
 const x=ext.toLowerCase()
 if('jpg jpeg png bmp gif webp apng jpe jfif qoi ppm pgm pbm'.split(' ').includes(x))return '完整预览'
 if('dxb plx'.split(' ').includes(x))return '仅识别格式'
 if('ard cdrt cdt indt cpt afpub zpac sl1 crw sr2 srf pef iiq 3fr fff caj cr2 cr3 nef nrw arw raf dng rw2 orf zprj'.split(' ').includes(x))return '内嵌缩略图'
 return '基础预览'
}
const diskExt=row=>row.name.slice(row.name.lastIndexOf('.')+1).toUpperCase()
const diskKey=row=>row.dir+row.name
const diskCount=n=>n.toLocaleString('zh-CN')
// Coalesce visible rows and allow a running batch to finish on fast scrolling.
const diskWaiting=[]
let diskBusy=false
function diskCover(row,signal){
 return new Promise(resolve=>{
  diskWaiting.push({row,signal,resolve})
  if(!diskBusy){diskBusy=true;setTimeout(flushCovers,18)}
 })
}
async function flushCovers(){
 while(diskWaiting.length){
  const work=[]
  while(diskWaiting.length&&work.length<8){
   const task=diskWaiting.shift()
   if(task.signal.aborted)task.resolve('')
   else work.push(task)
  }
  if(!work.length)continue
  const media=work.flatMap(t=>[t.row.dir,t.row.name])
  const r=await diskRequest({action:'scan-thumbs',media}).catch(()=>null)
  work.forEach((t,i)=>t.resolve(r?.images?.[i]||''))
 }
 diskBusy=false
}
export function diskFont(file,family,cjk){
 try{
  const canvas=document.createElement('canvas')
  canvas.width=192;canvas.height=146
  const g=canvas.getContext('2d')
  g.font='76px '+family;g.textAlign='center';g.textBaseline='middle';g.fillStyle='#202127'
  g.fillText(cjk?'字图':'Aa',96,75,175)
  diskArt(file,canvas)
 }catch{}
}
function DiskImage({R,row}){
 const h=R.createElement,ref=R.useRef(),[image,setImage]=R.useState('')
 R.useEffect(()=>{
  let visible=false,controller
  const refresh=e=>{
   if(!visible||e?.detail&&e.detail!==diskKey(row))return
   controller?.abort()
   const {signal}=controller=new AbortController()
   diskCover(row,signal).then(value=>{if(!signal.aborted)setImage(value)}).catch(()=>{})
  }
  const observer=new IntersectionObserver(entries=>{
   visible=entries[0].isIntersecting
   if(visible)refresh()
   else controller?.abort()
  },{rootMargin:'60px'})
  observer.observe(ref.current)
  window.addEventListener('vp-scan-cover',refresh)
  return ()=>{observer.disconnect();controller?.abort();window.removeEventListener('vp-scan-cover',refresh)}
 },[row.dir,row.name,row.stamp])
 return h('span',{ref,className:'vd-image','aria-hidden':true},image?h('img',{src:image,alt:'',onError:()=>setImage('')}):h('b',null,diskExt(row)))
}
function DiskPage({R,f,navigate,text,bytes,notice}){
 const h=R.createElement
 const [filters,setFilters]=R.useState({drive:'',format:'',sort:'date',page:0})
 const [grid,setGrid]=R.useState(()=>localStorage.getItem('vp.disk.mode')==='grid')
 const [data,setData]=R.useState(null),[error,setError]=R.useState(''),[busy,setBusy]=R.useState(true)
 const [picked,pick]=R.useState(''),[tip,setTip]=R.useState('')
 const list=R.useRef(),timer=R.useRef(),retries=R.useRef([]),force=R.useRef(false)
 const [reload,refresh]=R.useReducer(n=>n+1,0)
 const {drive,format,sort,page}=filters
 const change=delta=>{setFilters(prev=>({...prev,page:0,...delta}));pick('');setTip('')}
 const rebuild=()=>{force.current=true;refresh()}
 R.useEffect(()=>{
  const onFocus=()=>window.dispatchEvent(new Event('vp-scan-cover'))
  window.addEventListener('vp-scan-refresh',rebuild)
  window.addEventListener('focus',onFocus)
  return ()=>{
   window.removeEventListener('vp-scan-refresh',rebuild);window.removeEventListener('focus',onFocus)
   clearTimeout(timer.current);retries.current.forEach(clearTimeout)
  }
 },[])
 R.useEffect(()=>{if(page)change({});else pick('')},[text])
 R.useEffect(()=>{
  const ctrl=new AbortController(),signal=ctrl.signal
  let handle,revision=-1
  setBusy(true);setError('')
  const run=async first=>{
   try{
    if(first&&force.current){force.current=false;await diskRequest({action:'asset-refresh'},signal)}
    if(first||!document.hidden){
     const state=first?null:await diskRequest({action:'asset-state'},signal)
     if(!state||state.revision!==revision){
      const r=await diskRequest({action:'assets',q:text.slice(0,220),drive,format,page,sort:sort==='small'?'size':sort,desc:sort==='date'||sort==='size'},signal)
      if(signal.aborted)return
      if(drive&&!r.state.drives.includes(drive)&&!r.state.working){change({drive:''});return}
      if(r.page!==page){change({page:r.page});return}
      revision=r.state.revision
      setData(r);setError('');setBusy(false)
     }else if(state.working&&!signal.aborted){
      setData(prev=>prev&&prev.state.examined!==state.examined?{...prev,state}:prev)
     }
    }
    if(!signal.aborted)handle=setTimeout(()=>run(false),first?380:1600)
   }catch(e){
    if(!signal.aborted){setError('正在重新连接索引…');setBusy(false);revision=-1;handle=setTimeout(()=>run(false),1600)}
   }
  }
  handle=setTimeout(()=>run(true),text?170:0)
  list.current?.scrollTo(0,0)
  return ()=>{clearTimeout(handle);ctrl.abort()}
 },[text,filters,reload])
 const rows=data?.rows||[],state=data?.state,total=data?.total||0
 const selected=rows.find(r=>diskKey(r)===picked)
 const formats=Object.entries(data?.formats||{}).map(([ext,n])=>[ext.toUpperCase(),n]).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))
 if(format&&!formats.some(([ext])=>ext===format))formats.push([format,0])
 const count=formats.reduce((n,entry)=>n+entry[1],0)
 const say=msg=>{clearTimeout(timer.current);setTip(msg);timer.current=setTimeout(()=>setTip(''),3000)}
 const use=async(row,action='preview')=>{
  if(!row||busy||error)return
  try{
   await diskRequest({action,dir:row.dir,name:row.name,folder:false})
   if(action==='preview'){
    const update=()=>window.dispatchEvent(new CustomEvent('vp-scan-cover',{detail:diskKey(row)}))
    retries.current.forEach(clearTimeout)
    retries.current=[1200,3000,6500,14000].map(ms=>setTimeout(update,ms))
   }
  }catch(e){say(e.message||'无法打开，请刷新索引')}
 }
 const selection=(e,row,i)=>{
  if(e.key==='Enter'){e.preventDefault();if(!e.repeat)use(row);return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   const next=rows[i+(e.key==='ArrowDown'?1:-1)]
   if(next){e.preventDefault();pick(diskKey(next));list.current.children[i+(e.key==='ArrowDown'?1:-1)].focus()}
  }
 }
 const button=(label,fn,props={})=>h('button',{type:'button',onClick:fn,...props},label)
 const select=(label,value,set,items)=>h('select',{'aria-label':label,title:label,value,onChange:e=>set(e.target.value)},items.map(([id,name])=>h('option',{key:id,value:id},name)))
 const formatButton=(ext,n)=>button([h('span',{key:'name'},ext||'全部格式'),h('small',{key:'num'},diskCount(n))],()=>change({format:ext}),
  {key:ext,title:ext?'预计'+diskLevel(ext):'全部格式','data-format':ext,'aria-pressed':format===ext})
 const pages=Math.ceil(total/60)
 const status=busy&&state?'正在筛选…':state?.working?'扫描中 · 已检查 '+diskCount(state.examined??state.indexed)+' 项':state?'扫描完成'+(state.missed?' · 跳过 '+diskCount(state.missed)+' 个目录':''):'正在连接索引…'
 return h('main',{className:'vd-page','data-screen':'disk'},
  h('div',{className:'vd-top'},
   h('h2',null,'全盘扫描'),h('span',{className:'vd-count'},diskCount(total)),
   h('span',{className:'vd-space'}),
   select('扫描磁盘',drive,v=>change({drive:v}),[['','全部磁盘'],...(state?.drives||[]).map(root=>[root,root.length===3?root.slice(0,2):root.slice(0,-1).split('\\').pop()])]),
   select('格式筛选',format,v=>change({format:v}),[['','全部格式'],...formats.map(([ext,n])=>[ext,ext+'  ('+diskCount(n)+')'])]),
   select('排序',sort,v=>change({sort:v}),[['date','最新修改'],['name','文件名称'],['size','从大到小'],['small','从小到大']]),
   button(grid?'列表':'网格',()=>{setGrid(!grid);localStorage.setItem('vp.disk.mode',grid?'list':'grid')},{title:grid?'列表视图':'网格视图'}),
   button('返回资料库',()=>navigate('all'),{className:'vd-return'})),
  notice,
  h('div',{className:'vd-body'},
   h('div',{className:'vd-results'},
    h('div',{className:'vd-line'},
     h('span',{className:'vd-state'+(state?.working?' working':''),role:'status'},error?'扫描中断':status),
     button('重新扫描',rebuild,{disabled:!error&&(busy||state?.working),title:'刷新磁盘索引 (F5)'})),
    h('div',{className:'vd-list'+(grid?' vd-grid':''),ref:list,'aria-busy':busy},
     error||!rows.length?h('div',{className:'vd-empty'},dsIcon(f,'drive'),h('strong',null,error||(busy||state?.working?'正在查找支持的文件…':!state?.drives.length?'没有可用的本地磁盘':'没有匹配的文件')),
      error?button('重试',rebuild):format?button('清除格式筛选',()=>change({format:''})):null):
     rows.map((row,i)=>h('button',{key:diskKey(row)+'|'+row.stamp,type:'button',className:'vd-file',title:diskKey(row)+' · 预计'+diskLevel(diskExt(row)),
       'aria-pressed':diskKey(row)===picked,onClick:()=>pick(diskKey(row)),onDoubleClick:()=>use(row),onKeyDown:e=>selection(e,row,i)},
      h(DiskImage,{R,row}),h('span',{className:'vd-name'},h('strong',null,row.name),h('small',{dir:'ltr'},row.dir.length>42?row.dir.slice(0,3)+'…'+row.dir.slice(-36):row.dir)),
      h('small',{className:'vd-format'},diskExt(row)),h('small',{className:'vd-size'},bytes(row.size)),h('small',{className:'vd-date'},row.date)))),
    h('div',{className:'vd-bottom'},
     h('span',{className:'vd-picked',title:picked},tip||(selected?'预计'+diskLevel(diskExt(selected))+' · '+selected.name:'双击打开文件')),
     selected&&button('定位',()=>use(selected,'show'),{disabled:busy,title:'在文件夹中显示'}),
     selected&&button('打开',()=>use(selected),{disabled:busy,className:'primary'}),
     pages>1&&h('div',{className:'vd-pager'},button('‹',()=>change({page:page-1}),{disabled:busy||page<=0,'aria-label':'上一页'}),
      h('span',null,(page+1)+' / '+diskCount(pages)),button('›',()=>change({page:page+1}),{disabled:busy||page+1>=pages,'aria-label':'下一页'})))),
   h('aside',{className:'vd-formats','aria-label':'按格式筛选'},
    h('h3',null,'文件格式',h('small',null,formats.filter(([,n])=>n).length+' 种')),
    formatButton('',count),formats.map(([ext,n])=>formatButton(ext,n)))))
}
