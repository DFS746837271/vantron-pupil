// The two workspace pages share the viewer's navigation stack. The home
// timeline is a live history query, and typing searches the entire library.
const dsLabels={disk:'全盘扫描',home:'首页',toolbox:'工具箱',history:'最近打开',star:'收藏夹',all:'全部文件',selection:'本次打开',images:'图片',videos:'视频与工程',pdf:'PDF 文档'}
export const deskIsPage=scope=>scope==='home'||scope==='toolbox'
export const deskScope=scope=>scope==='disk'||deskIsPage(scope)?'all':scope
export function deskQuery(query){
 if(!deskIsPage(query.scope))return query
 return {...query,scope:query.text||query.kind?'all':'history'}
}
export function deskTitle(scope,filtered,names,base){
 return filtered&&deskIsPage(scope)?'资料库':dsLabels[scope]||names[scope]||base(scope)
}
export function deskPlaceholder(scope,names,base){
 if(scope==='disk')return '搜索扫描结果中的文件'
 return scope==='all'||deskIsPage(scope)?'搜索资料库中的文件':'搜索「'+deskTitle(scope,false,names,base)+'」'
}
const dsIcons={
 home:'M3 10.5 12 3l9 7.5v9a1.5 1.5 0 0 1-1.5 1.5H15v-7H9v7H4.5A1.5 1.5 0 0 1 3 19.5z',
 toolbox:'M3 4.5A1.5 1.5 0 0 1 4.5 3h4A1.5 1.5 0 0 1 10 4.5v4A1.5 1.5 0 0 1 8.5 10h-4A1.5 1.5 0 0 1 3 8.5zM14 4.5A1.5 1.5 0 0 1 15.5 3h4A1.5 1.5 0 0 1 21 4.5v4a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 14 8.5zM3 15.5A1.5 1.5 0 0 1 4.5 14h4a1.5 1.5 0 0 1 1.5 1.5v4A1.5 1.5 0 0 1 8.5 21h-4A1.5 1.5 0 0 1 3 19.5zM17.5 14v7M14 17.5h7',
 scan:'M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M2 12h20M7 8h10M7 16h6',
 swap:'M3 8h16l-4.5-4.5M21 16H5l4.5 4.5',
 inspect:'M13 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h8l5 5v2M12 3v6h6M8 12h2m-2 4h1M20 15.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1 3 3 3',
 cinema:'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 8h18M9 4 7 8m8-4-2 4M10.5 11.5l4.5 2.75-4.5 2.5z',
 recent:'M3 10a9 9 0 1 1 2.1 8M3 4v6h6m3-3v5l3.5 2',
 pin:'m14 3 7 7m-2-2-6 7v4l-8-8h4l7-6M9 15l-6 6',
 down:'m6 9 6 6 6-6',go:'M4 12h16m-6-6 6 6-6 6',
 model:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
 drive:'M5 18H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h15a2 2 0 0 1 2 2v5M7 21h5M9 18v3M2 8h19M20 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM19 19l3 3'
}
function dsIcon(f,key,solid=false){
 return f.jsx('svg',{viewBox:'0 0 24 24',width:20,height:20,'aria-hidden':true,fill:solid?'currentColor':'none',stroke:'currentColor',strokeWidth:1.65,strokeLinecap:'round',strokeLinejoin:'round',children:f.jsx('path',{d:dsIcons[key]||paths[key]})})
}
const dsFind=text=>findDialog(typeof text==='string'&&text.trim()?text:undefined)
export function deskFind(f,text){
 return f.jsxs('button',{className:'ds-find',title:(text?'在电脑中查找「'+text+'」':'全盘搜索')+'  Ctrl + Shift + F','aria-label':'全盘搜索',onClick:()=>dsFind(text),children:[dsIcon(f,'drive'),f.jsx('span',{children:'全盘搜索'})]})
}
export function deskEmpty(f,text,clear){
 return f.jsxs('div',{className:'ds-empty-actions',children:[
  f.jsx('button',{className:'outline',onClick:clear,children:'清除筛选'}),
  text?.trim()?f.jsx('button',{className:'primary',onClick:()=>dsFind(text),children:'改用全盘搜索'}):null]})
}
function dsSaved(key,initial){
 try{return JSON.parse(localStorage.getItem('vp.desk.'+key))??initial}catch{return initial}
}
function dsSave(key,value){try{localStorage.setItem('vp.desk.'+key,JSON.stringify(value))}catch{}}
export function DeskRail({f,R,current,navigate,names,icons}){
 const [folds,setFolds]=R.useState(()=>dsSaved('folds',{design:true,models:true}))
 const toggle=key=>{
  const next={...folds,[key]:!folds[key]}
  setFolds(next);dsSave('folds',next)
 }
 const types=Object.keys(names).filter(k=>!['history','all','star'].includes(k))
 const design=['psd','vector','corel'],models=['models','projects']
 R.useEffect(()=>{
  const next={...folds}
  if(types.includes(current))next.types=false
  if(design.includes(current))next.design=false
  if(models.includes(current))next.models=false
  if(Object.keys(next).some(k=>!!next[k]!==!!folds[k]))setFolds(next)
 },[current])
 const item=key=>{
  const selected=current===key||current==="disk"&&key==="all",icon=icons[Object.keys(names).indexOf(key)]
  return f.jsxs('button',{'data-library':key,'aria-current':selected?'page':undefined,
   ref:selected?studioMark:null,className:selected?'active':'',onClick:()=>navigate(key),
   children:[icon?f.jsx(icon,{}):dsIcon(f,key),dsLabels[key]||names[key]]},key)
 }
 const group=(key,label,icon,items)=>{
  const expanded=!folds[key]
  return [f.jsxs('button',{className:'ds-branch'+(!expanded&&items.includes(current)?' active':''),'aria-expanded':expanded,onClick:()=>toggle(key),
    children:[dsIcon(f,icon),label,dsIcon(f,'down')]},key),
   expanded?f.jsx('div',{className:'ds-children',children:items.map(item)},key+'-items'):null]
 }
 return f.jsxs('aside',{className:'nav ds-nav','aria-label':'主导航',children:[
  item('home'),item('toolbox'),f.jsx('h4',{children:'资料库'}),item('history'),item('star'),item('all'),
  f.jsx('h4',{children:f.jsxs('button',{className:'ds-group','aria-expanded':!folds.types,onClick:()=>toggle('types'),children:['文件类型',dsIcon(f,'down')]})}),
  ...folds.types?[]:[item('images'),...group('design','设计源文件','paper',design),item('pdf'),item('cad'),...group('models','三维文件','model',models),item('videos'),item('fonts')],
 ]})
}

const dsCatalog={
 scan:['合同扫描','校正照片、增强文字，合并导出 PDF'],
 swap:['格式转换','批量转换图片与设计文件'],
 inspect:['格式识别','检查文件内容和真实格式'],
 cinema:['视频预览','播放原片，查看 PR / AE 可用预览'],
 eye:['屏幕取色','拾取颜色，右键查看取色记录'],
 drive:['全盘搜索','按文件名和路径查找本机文件']
}
const dsInitialPins=['scan','swap','inspect','cinema']
function dsLoadPins(){
 const saved=dsSaved('pins',null)
 return Array.isArray(saved)?[...new Set(saved)].filter(x=>Object.hasOwn(dsCatalog,x)).slice(0,4):dsInitialPins
}
function dsCard(f,id,run){
 const [name,desc]=dsCatalog[id]
 return f.jsxs('button',{className:'ds-launch','aria-label':name,'data-tool':id,title:desc+(id==='eye'?'  Alt + C':id==='drive'?'  Ctrl + Shift + F':''),
  onClick:run[id],onContextMenu:id==='eye'?e=>{e.preventDefault();palette()}:undefined,
  children:[f.jsx('span',{className:'ds-symbol',children:dsIcon(f,id)}),
    f.jsxs('span',{className:'ds-caption',children:[f.jsx('strong',{children:name}),f.jsx('small',{children:desc})]}),dsIcon(f,'right')]})
}
function dsHeading(f,title,label,click){
 return f.jsxs('div',{className:'ds-heading',children:[f.jsx('h2',{children:title}),
 label?f.jsxs('button',{onClick:click,children:[label,dsIcon(f,'right')]}):null]})
}
function DeskTools({f,R,run}){
 const [pins,setPins]=R.useState(dsLoadPins)
 const [replace,setReplace]=R.useState(null)
 const save=value=>{dsSave('pins',value);setPins(value);setReplace(null)}
 const pin=id=>{
  if(pins.includes(id))save(pins.filter(k=>k!==id))
  else if(pins.length<4)save([...pins,id])
  else setReplace(id)
 }
 const group=(name,keys)=>f.jsxs(f.Fragment,{children:[dsHeading(f,name),
  f.jsx('div',{className:'ds-kit',children:keys.map(id=>{
   const active=pins.includes(id),label=active?'从首页移除':'固定到首页'
   return f.jsxs('div',{className:'ds-kit-item',children:[dsCard(f,id,run),
    f.jsx('button',{className:'ds-pin',onClick:()=>pin(id),title:label,'aria-label':label+' · '+dsCatalog[id][0],'aria-pressed':active,children:dsIcon(f,'pin',active)})]},id)
  })})]})
 return f.jsxs('div',{className:'ds-tools-page',children:[
  f.jsxs('div',{className:'ds-pinbar',children:[dsIcon(f,'pin'),f.jsx('span',{children:'固定在首页'}),f.jsx('small',{children:pins.length+' / 4'}),
   f.jsx('button',{onClick:()=>save(dsInitialPins),disabled:pins.join()===dsInitialPins.join(),children:'恢复默认'})]}),
  replace?f.jsxs('div',{className:'ds-replace',role:'group','aria-label':'选择要替换的工具',children:[f.jsx('span',{children:'用「'+dsCatalog[replace][0]+'」替换'}),
   pins.map(id=>f.jsx('button',{onClick:()=>save(pins.map(k=>k===id?replace:k)),children:dsCatalog[id][0]},id)),
   f.jsx('button',{onClick:()=>setReplace(null),children:'取消'})]}):null,
  group('文件处理',['scan','swap','inspect']),group('预览与查找',['cinema','eye','drive'])
 ]})
}
function DeskRecent({ctx}){
 const {f,files,Thumb,Star,bytes,open,api,redraw,fail,navigate}=ctx
 const nameFor=file=>{
  const matches=files.slice(0,6).filter(x=>x.id!==file.id&&x.name===file.name)
  const parts=x=>(x.path||'').split(/[\\/]/).slice(0,-1)
  const own=parts(file)
  let parent=''
  if(matches.length){
   for(let depth=1;depth<=own.length;depth++){
    parent=own.slice(-depth).join(' / ')
    if(matches.every(x=>parts(x).slice(-depth).join(' / ')!==parent))break
   }
  }
  return f.jsxs('span',{className:'ds-name',children:[f.jsx('strong',{children:file.name}),parent?f.jsx('span',{children:parent}):null]})
 }
 const star=file=>api.mark(file.id,!file.star).then(()=>redraw()).catch(e=>fail(String(e)))
 return f.jsxs('div',{className:'ds-recents',children:[
  dsHeading(f,'最近打开',files.length?'查看全部':null,()=>navigate('history')),
  files.length?f.jsx('div',{className:'ds-table',children:files.slice(0,6).map(file=>
   f.jsxs('div',{className:'ds-entry',children:[
    f.jsxs('button',{className:'ds-reopen',title:file.path,onClick:()=>open(file),children:[
     f.jsx('span',{className:'thumb checks',children:deskMovie(file)?dsIcon(f,'cinema'):f.jsx(Thumb,{file},file.id+':'+file.revision)}),
     nameFor(file),f.jsx('small',{children:deskKind(file)}),f.jsx('small',{children:bytes(file.size)})]}),
    f.jsx(Star,{file,toggle:()=>star(file)})]},file.id))}):
  f.jsxs('div',{className:'ds-quiet',children:[dsIcon(f,'recent'),f.jsx('span',{children:'预览过的文件会显示在这里'})]})
 ]})
}
export function DeskPage(ctx){
 if(ctx.scope==="disk")return ctx.f.jsx(DiskPage,ctx)
 const {f,R,scope,navigate,actions,api,render,decode,notice,busy}=ctx
 const theme=R.useSyncExternalStore(subscribeTheme,getTheme)
 const [pins]=R.useState(()=>scope==='home'?dsLoadPins():[])
 const run={scan:()=>openScan(),swap:()=>convert(api,render,decode),inspect:inspectDialog,eye:()=>pick(),cinema:()=>playMovie(),drive:()=>findDialog()}
 return f.jsxs('main',{className:'ds-page','data-screen':scope,children:[notice,
  f.jsx('div',{className:'ds-scroll',children:f.jsx('div',{className:'ds-content',children:scope==='toolbox'?f.jsx(DeskTools,{f,R,run}):
   f.jsxs(f.Fragment,{children:[
    f.jsxs('div',{className:'ds-hero',children:[
     f.jsx('canvas',{ref:dsTerrain,'aria-hidden':true,width:1600,height:620},theme),
     f.jsxs('div',{className:'ds-intro',children:[
      f.jsx('h1',{children:busy?'正在读取文件…':'拖入文件即可预览'}),
      f.jsx('p',{children:'图片、设计源文件、PDF、三维模型与视频'}),
      f.jsx('div',{className:'ds-actions',children:actions})]})]}),
    f.jsxs('div',{className:'ds-shortcuts',children:[
     dsHeading(f,'常用工具','全部工具',()=>navigate('toolbox')),
     pins.length?f.jsx('div',{className:'ds-quick',style:{'--pins':pins.length},children:pins.map(id=>f.jsx('div',{children:dsCard(f,id,run)},id))}):
     f.jsx('button',{className:'ds-add-tool',onClick:()=>navigate('toolbox'),children:'＋ 选择常用工具'})]}),
    f.jsx(DeskRecent,{ctx})]})})})]})
}

// Static, deterministic silver landscape, cached after first use. The
// surface is independent of the file library, network and user thumbnails.
const dsScenes=new Map()
// Render the other palette in small idle slices. If a click arrives early,
// finish the same drawing synchronously before starting the reveal.
const pendingTerrain=new Map()
function dsScene(theme,idle){
 if(dsScenes.has(theme))return dsScenes.get(theme)
 let job=pendingTerrain.get(theme)
 if(!job){
  const surface=document.createElement('canvas')
  surface.width=1600;surface.height=620
  const g=surface.getContext('2d')
  if(!g)return
  job={surface,draw:dsDrawTerrain(g,theme==='light')}
  pendingTerrain.set(theme,job)
 }
 const start=performance.now()
 while(!job.draw.next().done){
  if(idle&&(idle.timeRemaining()<2||performance.now()-start>5)){
   requestIdleCallback(deadline=>dsScene(theme,deadline))
   return
  }
 }
 dsScenes.set(theme,job.surface)
 pendingTerrain.delete(theme)
 return job.surface
}
function dsTerrain(canvas){
 if(!canvas||canvas.dataset.ready)return
 const g=canvas.getContext('2d')
 if(!g)return
 const theme=getTheme(),scene=dsScene(theme)
 if(!scene)return
 g.drawImage(scene,0,0)
 canvas.dataset.ready='1'
 if(dsScenes.size===1&&!pendingTerrain.size&&window.requestIdleCallback){
  const other=theme==='light'?'dark':'light'
  requestIdleCallback(deadline=>dsScene(other,deadline))
 }
}
function* dsDrawTerrain(g,light){
 g.scale(2,2)
 let seed=46427
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const {sin,cos,sqrt}=Math

 const glow=(x,y,r,color)=>{let grd=g.createRadialGradient(x,y,0,x,y,r);grd.addColorStop(0,color);grd.addColorStop(1,'rgba(170,179,204,0)');g.fillStyle=grd;g.fillRect(0,0,800,310)}
 glow(494,165,353,light?'rgba(115,115,115,.13)':'rgba(188,194,216,.19)')
 for(let i=0;i<480;i++){
  const x=rand()*800,y=rand()*246,r=.25+rand()**4*.77
  g.fillStyle=(light?'rgba(75,75,75,':'rgba(245,248,255,')+(.13+rand()*.59)*(light ? .32 : 1)+')'
  g.beginPath();g.arc(x,y,r,0,7);g.fill()
 }
 for(const [x,y] of [[347,86],[660,58],[265,157],[555,39],[746,115],[440,118]]){
  g.fillStyle=light?'#969696':'#ffffffd9';g.beginPath()
  g.moveTo(x,y-4);g.lineTo(x+.62,y-.6);g.lineTo(x+3.5,y);g.lineTo(x+.62,y+.6)
  g.lineTo(x,y+4);g.lineTo(x-.62,y+.6);g.lineTo(x-3.5,y);g.lineTo(x-.62,y-.6);g.fill()
 }
 const mx=484,my=102,r=43
 glow(mx,my,124,light?'rgba(255,255,255,.85)':'rgba(241,244,255,.17)')
 const moon=g.createLinearGradient(mx,my-r,mx,my+r)
 moon.addColorStop(0,'#ffffff');moon.addColorStop(1,light?'#fafafa':'#c3c4ce')
 g.fillStyle=moon;g.beginPath();g.arc(mx,my,r,0,Math.PI*2);g.fill()
 const noise=new Float32Array(16384)
 for(let i=0;i<noise.length;i++)noise[i]=rand()-.5
 function sample(x,y){
  const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b,i=(a+b*123)&16383
  return (noise[i]*(1-u)+noise[(i+1)&16383]*u)*(1-v)+(noise[(i+123)&16383]*(1-u)+noise[(i+124)&16383]*u)*v
 }
 for(let j=-85;j<=85;j++)for(let i=-85;i<=85;i++){
  const d=(i*i+j*j)/7396
  if(d>=1)continue
  let x=i/(1+sqrt(1-d)),y=j/(1+sqrt(1-d))
  let a=sample(x*.1,y*.1)+.68*sample(x*.25,y*.25)+.45*sample(x*.52,y*.52)+.36*(rand()-.5)
  if(a>.04){g.fillStyle='rgba(50,54,69,'+Math.min(.33,a*(light ? .10 : .32))+')';g.fillRect(mx+i/2,my+j/2,.5,.5)}
 }
 // Sweep mesh strips from the ridgeline toward the viewer, hiding the
 // previous strip's back faces and highlighting the moon-facing slopes.
 const ridges=[
  [[0,248],[115,214],[165,188],[225,213],[352,142],[396,173],[449,133],[513,168],[589,135],[662,164],[729,108],[800,157]],
  [[0,270],[100,242],[228,222],[325,198],[370,169],[413,189],[462,162],[524,124],[548,119],[587,79],[619,107],[638,111],[697,168],[739,148],[800,180]],
  [[0,266],[180,250],[242,221],[300,215],[333,193],[383,158],[436,188],[466,212],[529,229],[617,193],[703,179],[758,147],[800,138]],
  [[0,302],[120,277],[280,266],[338,253],[431,230],[477,195],[537,207],[584,227],[660,234],[746,202],[800,181]]
 ]
 for(const [l,knots] of ridges.entries()){
  const y0=x=>{
   let i=1;while(i<knots.length-1&&x>knots[i][0])i++
   const [a,b]=knots[i-1],[c,d]=knots[i]
   return b+(d-b)*(x-a)/(c-a)
  }
  const N=240,rows=[20,46,42,43][l]
  let prev=[]
  for(let j=0;j<=rows;j++){
   let line=[]
   const z=j/rows
   for(let i=0;i<=N;i++){
    const k=i*800/N
    const x=k+z*(23*sin(k*.021+2*l)+19*sin(k*.037+3*z)+.1*(k-400))
    const yy=y0(k)+sin(k*.094+2*l)*4+sin(k*.25)*1.6+sin(k*.54)*1.4+sample(k*.08,l*19)*7
    const folds=12*sample(k*.037,z*5+l*8)+4*sample(k*.13,z*11)+1.8*sample(k*.43,z*34)
    const y=yy*(1-z)+(347+12*sin(.01*k+l))*z+folds*(1-z)+sin(z*Math.PI)*(10*sin(k*.024+z*5)+5*cos(k*.07+z*7))
    line.push([x,y])
   }
   if(j===0){
    g.beginPath();g.moveTo(0,320)
    for(const p of line)g.lineTo(...p)
    g.lineTo(800,320);g.closePath()
    g.fillStyle=light?['#e3e3e3','#cecece','#bababa','#909090'][l]:['#35363d','#1c1d21','#17181d','#111216'][l];g.fill()
    g.strokeStyle=light?'#999999':['#8f909b','#f2f2f7','#b7b9c4','#868891'][l];g.lineWidth=.78;g.stroke()
   }else{
    for(let i=1;i<=N;i++){
     const [a,b]=line[i-1],[x,y]=line[i], [u,v]=prev[i], [e,h]=prev[i-1]
     if(Math.min(v,h)>311)continue
     const slope=(h-v+b-y)/7
     const lit=Math.max(.04,Math.min(1,.35+.52*slope+.13*sin(i*.175+l*9)))
     const ink=(1-z*.9)*lit
     const dark=[44,21,18,14][l]+Math.round([25,72,43,22][l]*ink)
     g.beginPath();g.moveTo(e,h);g.lineTo(u,v);g.lineTo(x,y);g.lineTo(a,b);g.closePath()
     const tone=light?Math.round([197,147,103,67][l]+[43,102,99,91][l]*ink+36*z):dark
     g.fillStyle='rgb('+tone+','+(tone+(light?0:1))+','+(tone+(light?0:5))+')';g.fill()
     const strength=[.29,.92,.76,.50][l]
     g.strokeStyle='rgba(238,242,255,'+((.085+.76*ink)*(1-z*.6)*strength)+')'
     g.lineWidth=.69;g.beginPath();g.moveTo(a,b);g.lineTo(x,y);g.lineTo(u,v);g.stroke()
    }
   }
   prev=line
   yield
  }
 }
 g.globalCompositeOperation='destination-in'
 const fade=g.createLinearGradient(0,0,315,0)
 fade.addColorStop(0,'transparent');fade.addColorStop(1,'#000')
 g.fillStyle=fade;g.fillRect(0,0,800,310)
 g.globalCompositeOperation='source-over'
}

export function deskSection(scope,names){
 if(deskIsPage(scope))return '资料库'
 if(scope==='selection')return '文件'
 if(!names[scope])return '文件夹'
 return ['history','star','all'].includes(scope)?'资料库':'文件类型'
}
// Keep the built-in player for natively supported media and route additional
// formats in older libraries to the same previewer as the video picker.
export function deskMovie(file){
 return !!file&&moviePath(file.path)&&!['MP4','MOV','WEBM'].includes(String(file.kind).toUpperCase())
}
export function deskKind(file){
 return deskMovie(file)?file.path.slice(file.path.lastIndexOf('.')+1).toUpperCase():file.kind
}
export function DeskOverview({f,files,bytes}){
 const kinds=new Map()
 let total=0
 for(const file of files){
  const format=deskKind(file)||'未知'
  kinds.set(format,(kinds.get(format)||0)+1)
  total+=Number(file.size)||0
 }
 const rows=[...kinds].sort((a,b)=>b[1]-a[1])
 return f.jsxs('aside',{className:'info ds-overview',children:[
  f.jsx('h3',{children:'本页概览'}),
  f.jsxs('div',{className:'ds-total',children:[f.jsxs('strong',{children:[files.length,' 个文件']}),f.jsx('small',{children:bytes(total)})]}),
  f.jsx('h4',{children:'格式分布'}),
  ...rows.map(([label,n])=>f.jsxs('div',{className:'ds-stat',children:[
   f.jsx('span',{children:label}),f.jsx('small',{children:n}),
   f.jsx('div',{children:f.jsx('i',{style:{width:(100*n/files.length)+'%'}})})]},label)),
  f.jsx('small',{children:'选择文件查看详情'})
 ]})
}
