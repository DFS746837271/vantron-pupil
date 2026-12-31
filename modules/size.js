import {saveAs} from './index-ookhzM_W.js'
const style=document.createElement('style')
style.textContent='.vp-size{flex:none;min-width:0;padding:14px 0;border-block:1px solid #37373c;color:#eeeef0;font-size:12px;line-height:1.65;overflow-wrap:anywhere;user-select:text}.viewer-body>.vp-size{width:258px;overflow:auto;border-left:1px solid #39393d;background:#1b1b1e;padding:18px 14px}.inspector>.vp-size{padding:12px 15px}.vp-size strong,.vp-size b{display:block;color:#fff;margin-bottom:5px;font-size:14px}.vp-size b{font-size:16px;font-variant-numeric:tabular-nums;margin:6px 0}.vp-size small{display:block;color:#bcbcc4;font-size:12px}.vp-size button,.vp-size input,.vp-size select{background:#242427;color:#eee;border:1px solid #46464b;border-radius:5px;height:29px;padding:2px 6px;font:inherit;min-width:0;max-width:100%}.vp-size button:hover{background:#414146}.vp-size label,.vp-size .vrow{display:flex;align-items:center;gap:5px;margin:7px 0}.vp-size label select,.vp-size .vrow>*{flex:1}.vp-size input[type=checkbox]{margin:0;accent-color:#fff;height:16px}.vp-size canvas{width:100%;display:block;border-radius:7px;margin:9px 0}.vp-size .vrow input{width:0}.vp-size .vrow button{padding-inline:2px;white-space:nowrap}.vp-size [hidden]{display:none}.vp-size details{margin:6px 0;color:#c8c8cc}.vp-size summary{cursor:pointer}.vp-size .vmsg{color:#ffd594}'
document.head.append(style)
const num=x=>Number(x.toFixed(2)), fmt=arr=>arr.map(num).join(' × '),key=f=>[f.id,f.revision,f.size].join('/')
const paper=[['A4',210,297],['A3',297,420],['A2',420,594],['A1',594,841],['A0',841,1189],['A5',148,210],['A6',105,148],['名片',90,54],['银行卡',85.6,53.98],['Letter',215.9,279.4]]
const objects=[['500 mL 矿泉水瓶',66,220,66],['手机',72,152,9],['硬币',25,25,2],['成年人',470,1700,260],['房门',900,2100,45]]
const units=factors
const precision=x=>x!==0&&Math.abs(x)<.01?Number(x.toPrecision(3)):num(x)
const physical=arr=>arr.map(precision).join(' × ')
const compact=arr=>arr.map(x=>Number(x.toPrecision(7))).join(' × ')
let active
export function readPage(p,PDFName){
 const get=n=>p.node.lookup(PDFName.of(n)), u=get('UserUnit')?.asNumber()??1, rot=p.getRotation().angle
 const media=p.getMediaBox(),crop=p.getCropBox()
 function pair({width:w,height:h}){
  if(!(w>0&&h>0&&u>0&&Number.isFinite(w*h*u)))throw Error('无有效页面范围')
  return (Math.abs(rot%180)===90?[h,w]:[w,h]).map(x=>x*u*25.4/72)
 }
 const intersect=(a,b,k,d)=>Math.min(a[k]+a[d],b[k]+b[d])-Math.max(a[k],b[k])
 const size=pair({width:intersect(media,crop,'x','width'),height:intersect(media,crop,'y','height')})
 const trim=get('TrimBox')?pair(p.getTrimBox()):null,bleed=get('BleedBox')?pair(p.getBleedBox()):null
 return {size,media:pair(media),crop:pair(crop),trim,bleed,rot,u}
}
async function pdf(f,i){
 const k=key(f)
 if(active?.k!==k)active={k,info:(async()=>{
  const {PDFDocument,PDFName}=await import('./scene-B8Jzqwap.js')
  const data=await window.__TAURI_INTERNALS__.invoke('picture',{id:f.id,small:false,large:false})
  const doc=await PDFDocument.load(data,{updateMetadata:false})
  return doc.getPages().map(p=>{try{return readPage(p,PDFName)}catch{return null}})
 })()}
 const pages=await active.info
 if(!pages[i])throw Error('无有效页框')
 return {...pages[i],count:pages.length}
}

// The diagram stays at its true scale relative to the reference, independent of the document zoom.
const zoomStyle=document.createElement('style')
zoomStyle.textContent=`
.vp-size #graph{position:relative;border-radius:7px;cursor:zoom-in}
.vp-size #graph:hover,.vp-size #graph:focus-visible{outline:1px solid #96969e}
.vp-size #graph:not(:empty):after{content:'⤢';position:absolute;top:5px;right:5px;border:1px solid #525258;background:#28282ee8;color:white;font:17px/21px "Segoe UI Symbol",sans-serif;width:22px;text-align:center;border-radius:5px}
dialog.vp-large{position:fixed;inset:0;margin:auto;box-sizing:border-box;width:min(94vw,1500px);height:92vh;max-width:none;max-height:none;padding:0;overflow:hidden;background:#101012;border:1px solid #48484d;border-radius:12px;box-shadow:0 18px 76px #0008;color:#eeeef1;font:14px "Microsoft YaHei",sans-serif}
.vp-large[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto}
.vp-large::backdrop{background:#000b}
.vp-large .zoom-bar{display:flex;gap:7px;align-items:center;padding:11px 16px;background:#1d1d20;border-bottom:1px solid #37373a}
.vp-large .zoom-bar b{margin-right:auto;font-size:16px}
.vp-large button{min-width:32px;display:inline-flex;align-items:center;justify-content:center;height:32px;border-radius:6px;background:#2a2a2e;color:#eee;border:1px solid #45454a;font-size:13px;padding:0 10px;cursor:pointer}
.vp-large button:hover{background:#414147}
.vp-large button:disabled{opacity:.4;cursor:default}
.vp-large .zoom-bar output{width:56px;text-align:center;font-variant-numeric:tabular-nums}
.vp-large .zoom-view{overflow:hidden;position:relative;touch-action:none;user-select:none;cursor:zoom-in}
.vp-large canvas{position:absolute;inset:0;margin:auto;max-width:none;max-height:none;pointer-events:none}
.vp-large .zoom-info{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:12px 16px;border-top:1px solid #38383e;background:#1d1d20}
.vp-large .zoom-info small{color:#bcbcc5;font-size:12px}
`
document.head.append(zoomStyle)
function enlargeDiagram(source,ratio,save){
 const dlg=document.createElement('dialog')
 dlg.className='vp-large';dlg.setAttribute('aria-label','尺寸对比大图')
 dlg.innerHTML='<div class="zoom-bar"><b>尺寸对比</b><button data-action="out" title="缩小" aria-label="缩小">−</button><output></output><button data-action="in" title="放大" aria-label="放大">＋</button><button data-action="fit">适应窗口</button><button data-action="save">保存对比图</button><button data-action="close" autofocus>关闭　×</button></div><div class="zoom-view"></div><div class="zoom-info"><span></span><small>滚轮缩放 · 拖动查看 · 双击复位 · Esc 关闭</small></div>'
 const get=s=>dlg.querySelector(s),view=get('.zoom-view'),img=source.enlarged()
 get('.zoom-info span').textContent=ratio.replace(/<br>/g,'　｜　')
 view.append(img);document.body.append(dlg);dlg.showModal()
 let zoom=1,x=0,y=0,drag=null
 const limit=(v,n)=>Math.max(-n,Math.min(n,v))
 function paint(){
  const w=view.clientWidth,h=view.clientHeight,fit=Math.min(w/img.width,h/img.height)
  const W=img.width*fit*zoom,H=img.height*fit*zoom
  x=limit(x,Math.max(0,(W-w)/2));y=limit(y,Math.max(0,(H-h)/2))
  img.style.width=W+'px';img.style.height=H+'px';img.style.transform='translate('+x+'px,'+y+'px)'
  view.style.cursor=drag?'grabbing':zoom>1?'grab':'zoom-in'
  get('output').textContent=Math.round(zoom*100)+'%'
  get('[data-action=out]').disabled=zoom<=1
  get('[data-action=in]').disabled=zoom>=6
 }
 function resize(n,dx=0,dy=0){
  const next=Math.max(1,Math.min(6,n))
  x=dx+(x-dx)*next/zoom;y=dy+(y-dy)*next/zoom;zoom=next;paint()
 }
 const observer=new ResizeObserver(paint)
 observer.observe(view);paint()
 dlg.onclose=()=>{observer.disconnect();dlg.remove()}
 dlg.onkeydown=e=>{
  e.stopPropagation()
  if(e.key==='Escape'){e.preventDefault();dlg.close()}
  else if(['+','='].includes(e.key))resize(zoom*1.25)
  else if(e.key==='-')resize(zoom/1.25)
  else if(e.key==='0')resize(1)
 }
 dlg.onclick=async e=>{
  if(e.target===dlg){dlg.close();return}
  switch(e.target.dataset.action){
   case 'in':resize(zoom*1.25);break
   case 'out':resize(zoom/1.25);break
   case 'fit':resize(1);break
   case 'close':dlg.close();break
   case 'save':await save(s=>get('.zoom-info small').textContent=s);break
  }
 }
 view.onwheel=e=>{e.preventDefault();const r=view.getBoundingClientRect();resize(zoom*(e.deltaY>0 ? .84 : 1/.84),e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)}
 view.onpointerdown=e=>{if(e.button||!e.isPrimary||zoom===1)return;view.setPointerCapture(e.pointerId);drag={x:e.clientX-x,y:e.clientY-y};paint()}
 view.onpointermove=e=>{if(!drag||!e.isPrimary)return;x=e.clientX-drag.x;y=e.clientY-drag.y;paint()}
 view.onlostpointercapture=()=>{drag=null;paint()}
 view.onclick=e=>{if(zoom===1&&e.detail===1)resize(1.6,e.offsetX-view.clientWidth/2,e.offsetY-view.clientHeight/2)}
 view.ondblclick=()=>resize(1)
}

function diagram(is3,w,h,ref,lines,title,note,resolution=1){
 const c=document.createElement('canvas');c.width=1080*resolution;c.height=790*resolution
 const g=c.getContext('2d'),[name,rw,rh]=ref,scale=Math.min(875/(w+rw),455/Math.max(h,rh))
 g.scale(resolution,resolution);g.fillStyle='#101012';g.fillRect(0,0,1080,790)
 if(resolution===1)c.enlarged=()=>diagram(is3,w,h,ref,lines,title,note,3)
 function label(t,x,y,size=46,max=492,color='#ededee'){g.fillStyle=color;g.textAlign='center';g.font='500 '+size+'px "Microsoft YaHei",sans-serif';g.fillText(t,x,y,max)}
 const baseline=552
 g.fillStyle='#414147';g.fillRect(40,baseline,1000,3)
 function shape(x,W,H,right){
  const top=baseline-H
  g.save();g.translate(x,baseline);g.scale(W,-H)
  g.fillStyle=right?'#85858e':'#f7f7fa'
  g.beginPath()
  if(right&&is3&&name===objects[0][0]){
   g.moveTo(.03,0);for(const [y,r]of profile)g.lineTo(.5-r,y)
   for(const [y,r]of [...profile].reverse())g.lineTo(.5+r,y)
  }else if(right&&name==='硬币')g.arc(.5,.5,.5,0,Math.PI*2)
  else if(right&&name==='成年人'){g.arc(.5,.923,.074,0,Math.PI*2);g.rect(.17,.44,.66,.40);g.rect(.01,.46,.12,.35);g.rect(.87,.46,.12,.35);g.rect(.2,0,.24,.48);g.rect(.56,0,.24,.48)}
  else g.rect(0,0,1,1)
  g.fill();g.restore()
  if(lines){g.fillStyle='#bdbdc5';const a=right?x+W+17:x-19;g.fillRect(a,top,2,H);for(let y of [baseline,top])g.fillRect(a-7,y,16,3)}
 }
 const start=(1080-(w+rw)*scale-108)/2
 shape(start,w*scale,h*scale,false);shape(start+w*scale+108,rw*scale,rh*scale,true)
 label(title,540,59,42,1000)
 label(is3?'模型包围盒':'当前页面',268,619);label(name,806,619,45,475,'#c4c4cc')
 if(lines){label((is3?'高 '+precision(h):fmt([w,h]))+' mm',268,684,43);label((is3?'高 '+num(rh):fmt([rw,rh]))+' mm',806,684,43)}
 label(note,540,757,36,1000,'#b8b8c1')
 return c
}
const profile=[[0,.46],[.035,.5],[.09,.5],[.1,.46],[.12,.49],[.28,.49],[.30,.45],[.35,.46],[.42,.43],[.54,.43],[.63,.49],[.69,.49],[.7,.46],[.72,.5],[.77,.5],[.81,.46],[.87,.27],[.89,.19],[.918,.19],[.92,.24],[.94,.24],[.945,.215],[.996,.215],[1,.20]]
// The reference is a sibling of the measured root so it never enters its bounds or mesh count.
function place(stage,ref,unit,axis,box){
 const {model,fitBox,grid,helper,axes,rt,yt,bt,Hn,jt,D,wn}=stage.sizeTools
 const [name,width,height,depth=width]=ref,W=width/unit,H=height/unit,Z=depth/unit
 const g=new yt,points=[],tri=[]
 const round=name===objects[0][0],circle=name==='硬币',n=round||circle?40:4
 const rings=round?[[0,0],...profile,[1,0]]:[[0,0],[0,.5],[1,.5],[1,0]]
 for(let j=0;j<rings.length;j++)for(let i=0;i<n;i++){
  let [h,r]=rings[j],a=2*Math.PI*(i+.5)/n,k=r*(n===4?Math.SQRT2:1)
  let x=k*Math.cos(a)*W,y=h*H,z=k*Math.sin(a)*Z
  if(circle){y=H*(.5+k*Math.sin(a));z=(h-.5)*Z}
  points.push(x,...(axis===1?[y,z]:[z,y]))
  if(j){let b=j*n+i,c=j*n+(i+1)%n;tri.push(b-n,b,c,c,c-n,b-n)}
 }
 g.setAttribute('position',new bt(new Float32Array(points),3));g.setIndex(tri);g.computeVertexNormals()
 const mesh=new rt(g,new Hn({color:0xa4acb7,side:jt,roughness:.52}))
 const p=box.getCenter(new D);p.x=box.max.x+W*.5+Math.max(W,box.max.x-box.min.x)*.13;p.setComponent(axis,box.min.getComponent(axis))
 mesh.position.copy(p);model.add(mesh);model.updateMatrixWorld(true)
 const orig=fitBox.clone(),scale=model.scale.x,pos=model.position.clone()
 fitBox.union(new wn().setFromObject(mesh))
 const center=fitBox.getCenter(new D),s=2/fitBox.getSize(new D).length()
 model.scale.multiplyScalar(s);model.position.sub(center).multiplyScalar(s)
 const floor=grid.position.y,origin=axes.position.clone()
 grid.position.y=(floor-center.y)*s
 axes.position.sub(center).multiplyScalar(s)
 helper.box=orig.clone().translate(center.clone().negate());helper.box.min.multiplyScalar(s);helper.box.max.multiplyScalar(s)
 fitBox.translate(center.negate());fitBox.min.multiplyScalar(s);fitBox.max.multiplyScalar(s)
 stage.fit('自由',false)
 return ()=>{model.remove(mesh);g.dispose();mesh.material.dispose();model.scale.setScalar(scale);model.position.copy(pos);model.updateMatrixWorld(true);grid.position.y=floor;axes.position.copy(origin);helper.box=fitBox;fitBox.copy(orig);stage.fit('自由',false)}
}
function copy(text,msg){
 const a=document.createElement('textarea');a.value=text;msg.after(a);a.select()
 const ok=document.execCommand('copy');a.remove();msg.textContent=ok?'已复制':text
}
export function vpPanel(jsx,file,page,model,frame,stage){
 const is3=file.kind!=='PDF'
 if(is3&&!model)return null
 const id=key(file)+'/'+(page??0)+'/'+(model?.dimensions||'')+'/'+JSON.stringify(model?.vpUnits||null)
 return jsx.jsx('div',{className:'vp-size',ref:el=>{
  if(!el||el.vpid===id&&el.vpstage===stage)return
  el.cleanup?.();el.vpid=id;el.vpstage=stage
  init(el,file,page??0,is3,stage,model).catch(e=>{if(el.vpid===id)el.textContent=is3?'暂无可测量的几何数据':'无法读取该页尺寸，请检查页框、文件大小或加密状态。'})
 }},id)
}
async function init(el,file,page,is3,stage,model){
 el.innerHTML='<strong>'+(is3?'模型实物尺寸':'打印尺寸')+'</strong><small>正在读取…</small>'
 const k=key(file),pref='vp-unit/'+k,opts=JSON.parse(localStorage.getItem(pref)||'{}')
 let auto=null
 let release,stop=false
 const dispose=()=>{release?.();release=null}
 const watch=new MutationObserver(()=>{if(!el.isConnected)el.cleanup()})
 watch.observe(document.body,{childList:true,subtree:true})
 el.cleanup=()=>{stop=true;watch.disconnect();dispose();window.removeEventListener('vp-unit',refresh)}
 let data,raw
 if(!is3)data=await pdf(file,page)
 else{
  let stats=stage?.stats||JSON.parse(localStorage.getItem('model/'+k)||'null')||model
  const needsInfo=s=>!s?.dimensions||(['FBX','3MF'].includes(file.kind)&&!s.vpUnits)
  if(needsInfo(stats)&&!stage&&!file.error&&file.size<32*1024*1024&&['GLB','GLTF','STL','OBJ','PLY','3MF','FBX','STEP'].includes(file.kind)){
   const controller=new AbortController(),clean=el.cleanup
   el.cleanup=()=>{controller.abort();clean()}
   await new Promise(r=>setTimeout(r,300))
   if(stop)return
   stats=JSON.parse(localStorage.getItem('model/'+k)||'null')
   if(needsInfo(stats)){
    const scene=await import('./scene-C_1xnoEq.js')
    if(stop)return
    const {root}=await scene.l(file,controller.signal)
    try{if(!stop)stats=scene.i(root,file).stats}finally{scene.a(root)}
   }
  }
  if(!stats?.dimensions){
   el.lastChild.textContent='打开三维预览后，可查看实际尺寸与实物对比。';return
  }
  raw=stats.xyz||stats.dimensions.split('×').map(Number)
  auto=await fileScale(file,stats.vpUnits)
 }
 if(stop)return
 const $=s=>el.querySelector(s)
 el.innerHTML='<strong>'+(is3?'实物尺寸':'打印尺寸 · 第 '+(page+1)+' / '+data.count+' 页')+'</strong>'+
 (is3?'<label class="scope">范围<select id="obj"><option>整体</option></select></label><label>单位<select id="unit"><option value="">待确认</option></select><select id="axis"><option value="1">Y 向上</option><option value="2">Z 向上</option></select></label>':'')+
 '<div id="result"></div><div id="compare"><label>对比<select id="ref"></select></label><div class="vrow" hidden id="edit"><input title="宽度 mm" type="number" min="0.01"><span>×</span><input title="高度 mm" type="number" min="0.01">mm</div><div id="graph"></div><div id="ratio"></div><label><input type="checkbox" id="dim" checked>标注尺寸</label>'+
 (stage?'<label><input type="checkbox" id="show">在三维场景显示参照物</label>':'')+
 '<div class="vrow"><button id="save">保存对比图</button><button id="talk">确认话术</button></div></div><button id="copy">复制尺寸</button><small class="vmsg"></small>'
 let refs=is3?objects:paper,items=[],bounds,txt,canvas,ratio,unitStatus,meaning
 if(is3){
  if(stage)stage.root.traverse(o=>{if(o.isMesh&&items.length<2000){items.push(o);$('#obj').add(new Option(o.name||'网格 '+items.length,items.length))}})
  $('.scope').hidden=!items.length
  for(const u in units)$('#unit').add(new Option(u,u))
  const picker=$('#unit')
  if(auto?.factor){
   picker.options[0].value='auto'
   picker.options[0].text='自动 · '+auto.unit
   picker.options[0].title=auto.source
  }
  const old=opts.unit
  const keep=Object.hasOwn(units,old)&&(!auto?.factor||opts.manual||!closeScale(units[old],auto.factor))
  picker.value=keep?old:(auto?.factor?'auto':'')
  $('#axis').value=opts.axis||'1'
 }
 for(let [i,[name]]of refs.entries())$('#ref').add(new Option(name,String(i)))
 $('#ref').add(new Option('自定义','custom'))
 const [wide,tall]=$('#edit').querySelectorAll('input')
 function refresh(e){if(e.detail.k===k&&e.detail.el!==el){$('#unit').value=e.detail.unit;$('#axis').value=e.detail.axis;render(true)}}
 if(is3)window.addEventListener('vp-unit',refresh)

 function render(reset=false,change=false){
  dispose()
  let w,h,axis,u,arr,name='',unit,details='',summary=''
  const msg=$('.vmsg');msg.textContent='';$('#save').disabled=false
  if(is3){
   axis=+$('#axis').value;unit=$('#unit').value;u=unit==='auto'?auto?.factor:units[unit]
   const ix=$('#obj').selectedIndex
   bounds=stage?.sizeTools.box
   if(ix){
    const {model,wn}=stage.sizeTools;model.updateMatrixWorld(true)
    bounds=new wn().setFromObject(items[ix-1]);for(const p of [bounds.min,bounds.max])p.sub(model.position).divideScalar(model.scale.x)
   }
   const coords=bounds?bounds.getSize(new stage.sizeTools.D).toArray():raw
   arr=coords.map(x=>x*(u||1));w=arr[0];h=arr[axis]
   unitStatus=!u?'待确认':unit==='auto'?auto.source+' · '+auto.unit:'手动指定 · '+unit
   const override=auto?.factor&&unit!=='auto'?'<small>文件单位为 '+auto.unit+'，选择「自动」可恢复。</small>':''
   meaning=(ix?'网格 '+ix:'整体')+' · 已读取几何 · '+(axis===1?'Y':'Z')+' 向上'
   summary=u?physical(arr)+' mm':compact(coords)+' 原始值'
   txt=meaning+'，X × Y × Z 为 '+summary+'，'+unitStatus
   $('#result').innerHTML='<small>'+meaning+'</small><b>'+(u?summary:compact(coords))+'</b><small>X × Y × Z　'+unitStatus+'</small>'+override+(u?'<div>高度 '+precision(h/10)+' cm</div>':'<div class="vmsg">'+(auto?.reason||'请选择每个坐标单位代表的长度。')+'</div>')
   $('#compare').hidden=!u||!(h>0)
   if(!u||!(h>0))return
   if(reset)$('#ref').selectedIndex=refs.reduce((a,r,i)=>Math.abs(Math.log(h/r[2]))<Math.abs(Math.log(h/refs[a][2]))?i:a,0)
  }else{
   ;[w,h]=data.size
   const near=paper.find(([,a,b])=>Math.max(Math.abs(Math.min(w,h)-Math.min(a,b)),Math.abs(Math.max(w,h)-Math.max(a,b)))<1.1)
   unitStatus='按 100% 打印 · 可见页框'
   meaning=(near?'约 '+near[0]:'自定义')+' · '+(w===h?'方形':w>h?'横向':'竖向')+' · '+num(w*h/100)+' cm²'
   const box=x=>x?fmt(x)+' mm':'未明确设置'
   summary=box(data.size)
   details='纸张 '+box(data.media)+'<br>可见框 '+box(data.crop)+'<br>旋转 '+data.rot+'° · UserUnit '+data.u
   txt='第 '+(page+1)+' 页，'+unitStatus+' '+summary+'，'+meaning+'，成品框 '+box(data.trim)+'，出血框 '+box(data.bleed)
   $('#result').innerHTML='<b>'+summary+'</b>'+meaning+'<small>'+unitStatus+'</small><div>成品框　'+box(data.trim)+'<br>出血框　'+box(data.bleed)+'</div><details><summary>页面范围与依据</summary>'+details+'<br>按纸张与可见框交集计算。成品尺寸请另行确认。</details>'
  }
  const index=$('#ref').value
  let ref=[...(refs[index]||['自定义',100,100])]
  $('#edit').hidden=index!=='custom'&&!(is3&&index==='0')
  if(change||reset){wide.value=ref[1];tall.value=ref[2]}
  if(!$('#edit').hidden){
   ref[1]=+wide.value;ref[2]=+tall.value;ref[3]=ref[1]
   if(!(ref[1]>=.01&&ref[2]>=.01&&ref[1]<1e7&&ref[2]<1e7)){msg.textContent='请填写有效的宽高';$('#save').disabled=true;$('#graph').replaceChildren();$('#ratio').textContent='';return}
  }
  const [,rw,rh]=ref,diff=(v,pos,neg)=>Math.abs(v)<.005?'相同':(v>0?pos:neg)+num(Math.abs(v))+' mm'
  ratio=is3?'比'+ref[0]+(Math.abs(h-rh)<.005?'等高':(h>rh?'高':'矮')+'约 '+num(Math.abs(h-rh)/10)+' cm'):'宽'+diff(w-rw,'多','少')+' · 高'+diff(h-rh,'多','少')+'<br>宽 '+num(w/rw)+' 倍 · 高 '+num(h/rh)+' 倍 · 面积 '+num(w*h/rw/rh)+' 倍'
  canvas=diagram(is3,w,h,ref,$('#dim').checked,is3?meaning:'第 '+(page+1)+' 页 · '+meaning,is3?unitStatus+' · 参照物尺寸为示例':'按 100% 打印 · 可见页框，非确认成品')
  $('#graph').replaceChildren(canvas)
  $('#ratio').innerHTML=ratio+(is3?'<small>参照物为示例尺寸。</small>':'')
  if(stage&&$('#show').checked)release=place(stage,ref,u,axis,bounds)
 }
 el.onchange=e=>{
  const id=e.target.id,unitsChanged=['unit','axis'].includes(id)
  if(unitsChanged){
   const val={unit:$('#unit').value,axis:$('#axis').value,manual:$('#unit').value!=='auto'}
   localStorage.setItem(pref,JSON.stringify(val));window.dispatchEvent(new CustomEvent('vp-unit',{detail:{...val,k,el}}))
  }
  render(unitsChanged||id==='obj',id==='ref')
 }
 $('#copy').onclick=()=>copy(txt,$('.vmsg'))
 $('#talk').onclick=()=>copy('您好，'+file.name+' 的'+txt+'。'+(is3?'请确认模型单位和实际制作尺寸，谢谢。':'请确认最终成品尺寸和出血要求，谢谢。'),$('.vmsg'))
 const save=async notify=>{try{await saveAs('尺寸对比.png',()=>new Promise(r=>canvas.toBlob(r)),notify)}catch(e){notify(e.message)}}
 $('#save').onclick=()=>save(s=>$('.vmsg').textContent=s)
 const graph=$('#graph')
 graph.tabIndex=0;graph.title='点击放大尺寸对比图';graph.setAttribute('role','button');graph.setAttribute('aria-label',graph.title)
 graph.onclick=()=>{if(graph.firstChild)enlargeDiagram(canvas,ratio,save)}
 graph.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();graph.click()}}
 render(true)
}
