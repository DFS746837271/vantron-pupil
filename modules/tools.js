// TOOL_STYLES
const toolSheet=document.createElement('style')
toolSheet.textContent=toolCSS;document.head.append(toolSheet)
const paths={
 cinema:'M3 6h12v13H3zM15 10l6-3v11l-6-3M7 10l4 2-4 3z',
 inspect:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h5M14 2v6h6l-6-6M20 8v2M19 16a4 4 0 1 1-8 0 4 4 0 0 1 8 0m-1 3 3 3',
 find:'M3 5h16v7M3 5v13h8M3 9h16M6 13h2m11.5 6.5L22 22M20 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
 glass:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
 renew:'M20 4v6h-6m6 0a8 8 0 1 0 0 5',folder:'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
 paper:'M5 3h9l5 5v13H5zM14 3v5h5M9 12h6M9 16h4',left:'M14 6l-6 6 6 6',right:'M10 6l6 6-6 6',

 eye:'M15 5l4 4M14 10 5 19l-3 3 1-5 9-9m-2-2 8 8m-6-6 5-5a3 3 0 0 1 4 4l-5 5',
 swap:'M3 8h17l-5-5M21 16H4l5 5',
 copy:'M9 9h12v12H9zM15 6V3H3v12h3',
 close:'M6 6l12 12M18 6 6 18',
 image:'M3 4h18v16H3zM3 16l6-6 6 6 3-3 3 3M16 8h.01',
 plus:'M12 4v16M4 12h16', arrow:'M5 12h14m-6-6 6 6-6 6',
 save:'M3 15v5h18v-5M12 3v12m-5-5 5 5 5-5',
 paste:'M8 5H4v16h16V5h-4M8 3h8v5H8zM8 12h8M8 16h6'
}
const sym=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
const toolBtn=(f,k,label,action,small=false)=>f.jsxs('button',{className:'vt-'+k,title:label+(k==='eye'?'  Alt+C · 右键查看历史':k==='find'?'  Ctrl+Shift+F':''),'aria-label':label,onClick:action,onContextMenu:k==='eye'?e=>{e.preventDefault();palette()}:undefined,children:[f.jsx('span',{dangerouslySetInnerHTML:{__html:sym(k)}}),small?null:label]})
let conversion=null,picking=false
const rasterKinds=['JPG','JPEG','PNG','WEBP','BMP','GIF','HEIC','HEIF','TIFF','AVIF','ICO']
const designKinds=['PDF','AI','PSD','PSB','SVG','SVGZ','CDR','CMX','DXF','DWG']
const convertible=f=>f&&!f.error&&!largeCorel(f)&&[...rasterKinds,...designKinds].includes(f.kind)
export function vpTools(f,api,render,decode){
 return f.jsxs('div',{className:'vt-tools',children:[vpScanButton(f),toolBtn(f,'cinema','视频预览',()=>playMovie()),toolBtn(f,'eye','屏幕取色',()=>pick()),toolBtn(f,'swap','格式转换',()=>convert(api,render,decode)),toolBtn(f,'inspect','格式识别',inspectDialog),toolBtn(f,'find','全盘搜索',findDialog)]})
}
export function toolDrop(){if(extraTool&&!current){extraTool();return true}if(!conversion)return false;conversion.choose('drop');return true}
export function fileActions(f,file,api,render,decode,invoke){
 if(!convertible(file))return null
 return f.jsxs('div',{className:'vt-file',children:[supported(file)?button(f,'扫描',()=>openScan().add([()=>library(file,invoke)])):null,toolBtn(f,'swap','转换',()=>convert(api,render,decode,file))]})
}
export function previewActions(f,file,api,render,decode){
 return f.jsxs('div',{className:'vt-preview',children:[toolBtn(f,'eye','屏幕取色',()=>pick(),true),convertible(file)?toolBtn(f,'swap','格式转换',()=>convert(api,render,decode,file),true):null]})
}
// Rebuilding or disabling a button may leave focus on body. Keep the
// viewer beneath a modal from handling the same shortcuts.
document.addEventListener('keydown',e=>{
 if(picking||document.querySelector('dialog[open]'))e.stopPropagation()
})
window.addEventListener('keydown',e=>{
 if(e.altKey&&!e.ctrlKey&&!e.metaKey&&e.code==='KeyC'&&!e.repeat&&!document.querySelector('dialog[open]')){
  e.preventDefault();e.stopPropagation();pick()
 }
},true)
function toolDialog(name,title,glyph,body){
 const win=document.createElement('dialog');win.className='vt-dialog vt-'+name
 win.setAttribute('aria-label',title)
 win.innerHTML='<div class="vt-heading">'+sym(glyph)+'<b>'+title+'</b><button class="vt-x" aria-label="关闭" title="关闭 (Esc)">'+sym('close')+'</button></div>'+body
 document.body.append(win)
 win.onkeydown=e=>e.stopPropagation()
 win.querySelector('.vt-x').onclick=()=>win.close()
 win.onclose=()=>win.remove()
 win.showModal()
 return win
}
function colors(){
 try{return JSON.parse(localStorage.getItem('vp.swatches')||'[]').filter(v=>/^#[0-9A-F]{6}$/.test(v)).slice(0,12)}catch{return []}
}
function codes(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16)),max=Math.max(r,g,b)
 const cmyk=[...[r,g,b].map(x=>max?1-x/max:0),1-max/255].map(v=>Math.round(100*v)+'%')
 return [['HEX',hex],['RGB',[r,g,b].join(', ')],['CMYK 参考',cmyk.join(', ')]]
}
async function cp(value,win){
 try{await navigator.clipboard.writeText(value);return true}catch{
  const txt=document.createElement('textarea');txt.value=value;win.append(txt);txt.select()
  let ok=false;try{ok=document.execCommand('copy')}catch{}finally{txt.remove()}return ok
 }
}
async function pick(old){
 if(picking)return
 picking=true
 const ctrl=new AbortController()
 if(old)old.close()
 try{
  if(!window.EyeDropper)throw Error('WebView2')
  const picked=await new EyeDropper().open({signal:ctrl.signal})
  const v=picked.sRGBHex.toUpperCase()
  if(!/^#[0-9A-F]{6}$/.test(v))throw Error('color')
  const recent=[v,...colors().filter(c=>c!==v)].slice(0,12)
  try{localStorage.setItem('vp.swatches',JSON.stringify(recent))}catch{}
  palette(v,true)
 }catch(e){
  if(old&&e.name==='AbortError')palette()
  if(e.name!=='AbortError'){palette(null,false,'屏幕取色不可用，请更新 WebView2 或使用系统选色。')}
 }finally{picking=false}
}
function palette(initial,fresh=false,err=''){
 const win=toolDialog('palette','屏幕取色','eye',`
  <div class="vt-color-body">
   <div class="vt-sample"><input aria-label="系统选色" title="打开系统选色" type="color"></div>
   <div class="vt-values"></div>
   <div class="vt-sub"><b>最近取色</b><button class="vt-clear">清空</button></div><div class="vt-history"></div>
   <div class="vt-sub"><label><input type="checkbox">自动复制 HEX</label><button class="vt-primary vt-pick">${sym('eye')}继续取色</button></div>
   <div class="vt-status" role="status"></div>
  </div>`)
 const $=s=>win.querySelector(s),notify=t=>$('.vt-status').textContent=t
 const auto=$('input[type=checkbox]'),color=$('input[type=color]')
 auto.checked=localStorage.getItem('vp.autocopy')!=='0'
 auto.onchange=()=>localStorage.setItem('vp.autocopy',auto.checked?'1':'0')
 async function copyColor(label,t){notify(await cp(t,win)?'已复制 '+label:'复制失败，请选中色值手动复制')}
 function paint(hex,copy=false){
  color.value=hex;$('.vt-sample').style.background=hex;$('.vt-values').replaceChildren();notify(err)
  for(const [name,val] of codes(hex)){
   const el=document.createElement('button');el.innerHTML='<small>'+name+'</small><span>'+val+'</span>'+sym('copy')
   el.title='复制 '+name;el.onclick=()=>copyColor(name,val);$('.vt-values').append(el)
  }
  const recent=colors();$('.vt-history').replaceChildren();$('.vt-clear').disabled=!recent.length
  if(!recent.length)$('.vt-history').textContent='暂无记录'
  for(const c of recent){
   const b=document.createElement('button');b.style.background=c;b.title=c;b.setAttribute('aria-label',c);b.setAttribute('aria-pressed',c===hex)
   b.onclick=()=>paint(c,true);$('.vt-history').append(b)
  }
  if(copy&&auto.checked)copyColor('HEX',hex)
 }
 color.onchange=()=>paint(color.value.toUpperCase(),true)
 $('.vt-clear').onclick=()=>{localStorage.removeItem('vp.swatches');paint(color.value.toUpperCase())}
 $('.vt-pick').onclick=()=>pick(win)
 paint(initial||colors()[0]||'#FFFFFF',fresh)
}

// Store already encoded images in a UTF-8 ZIP without recompressing them.
const crcTable=Uint32Array.from({length:256},(_,x)=>{for(let j=0;j<8;j++)x=(x>>>1)^((x&1)?0xedb88320:0);return x})
function bin(n){const a=new Uint8Array(n),v=new DataView(a.buffer);return {a,u:(i,x)=>v.setUint16(i,x,true),l:(i,x)=>v.setUint32(i,x,true)}}
async function archive(entries){
 let offset=0,centralSize=0;const locals=[],central=[]
 if(entries.length>65534)throw Error('文件过多，请分批转换')
 for(const {name,blob} of entries){
  const filename=new TextEncoder().encode(name),src=new Uint8Array(await blob.arrayBuffer())
  if(offset+src.length>0xf0000000)throw Error('压缩包过大，请分批转换')
  let crc=-1
  for(let i=0;i<src.length;i++)crc=(crc>>>8)^crcTable[(crc^src[i])&255]
  const h=bin(30),z=bin(46)
  h.l(0,0x04034b50);h.u(4,20);h.u(6,2048);h.u(12,33);h.l(14,~crc);h.l(18,src.length);h.l(22,src.length);h.u(26,filename.length)
  z.l(0,0x02014b50);z.u(4,20);z.a.set(h.a.subarray(4),6);z.l(42,offset)
  locals.push(h.a,filename,blob);central.push(z.a,filename)
  offset+=30+filename.length+src.length;centralSize+=46+filename.length
 }
 const end=bin(22);end.l(0,0x06054b50);end.u(8,entries.length);end.u(10,entries.length);end.l(12,centralSize);end.l(16,offset)
 return new Blob([...locals,...central,end.a],{type:'application/zip'})
}
async function encodeImage(c,fmt,quality){
 const w=c.width,h=c.height
 if(fmt==='bmp'||fmt==='tif'){
  const d=c.getContext('2d').getImageData(0,0,w,h).data
  if(fmt==='bmp'){
   const stride=(w*3+3)&~3,buf=bin(54+stride*h)
   buf.u(0,0x4d42);buf.l(2,buf.a.length);buf.l(10,54);buf.l(14,40);buf.l(18,w);buf.l(22,h)
   buf.u(26,1);buf.u(28,24);buf.l(34,stride*h)
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4,j=54+(h-y-1)*stride+x*3
    buf.a[j]=d[i+2];buf.a[j+1]=d[i+1];buf.a[j+2]=d[i]
   }
   return new Blob([buf.a],{type:'image/bmp'})
  }
  const tags=[[256,4,w],[257,4,h],[258,3,146,4],[259,3,1],[262,3,2],[273,4,154],[277,3,4],[278,4,h],[279,4,d.length],[284,3,1],[338,3,2]]
  const t=bin(154);t.u(0,0x4949);t.u(2,42);t.l(4,8);t.u(8,tags.length)
  tags.forEach(([tag,type,val,count=1],i)=>{const j=10+i*12;t.u(j,tag);t.u(j+2,type);t.l(j+4,count);t.l(j+8,val)})
  for(let i=146;i<154;i+=2)t.u(i,8)
  return new Blob([t.a,d],{type:'image/tiff'})
 }
 const mime=({jpg:'image/jpeg',png:'image/png',webp:'image/webp',ico:'image/png'})[fmt]
 const blob=await new Promise(r=>c.toBlob(r,mime,quality))
 if(!blob||blob.type!==mime)throw Error('当前系统无法编码 '+fmt.toUpperCase())
 if(fmt!=='ico')return blob
 const t=bin(22);t.u(2,1);t.u(4,1);t.u(10,1);t.u(12,32);t.l(14,blob.size);t.l(18,22)
 return new Blob([t.a,blob],{type:'image/x-icon'})
}

function convert(api,render,decode,initial){
 if(conversion)return
 const win=toolDialog('convert','文件格式转换','swap',`
 <div class="vt-layout">
  <div class="vt-files">
   <div class="vt-actions"><button class="vt-add">${sym('plus')}添加文件</button><button class="vt-paste" title="Ctrl + V">${sym('paste')}粘贴图片</button><span></span><button class="vt-reset">清空</button></div>
   <div class="vt-drop"><div class="vt-illus">${sym('image')}${sym('swap')}</div><b>拖入图片或设计文件</b><small>JPG、PNG、WebP、PDF、PSD、SVG 等</small><div class="vt-quick"><button class="vt-choose vt-primary">选择文件</button><button class="vt-quick-paste" title="Ctrl + V">粘贴图片</button></div></div>
   <div class="vt-list" hidden></div>
   <div class="vt-progress"><span role="status"></span><small></small></div>
  </div>
  <div class="vt-export">
   <b>输出格式</b>
   <div class="vt-formats"></div>
   <div class="vt-options">
    <label class="vt-quality">画质 <output>92%</output><input aria-label="画质" type="range" min="10" max="100" value="92"></label>
    <label class="vt-resolution">文档长边<select><option value="1500">1,500 px</option><option value="3000" selected>3,000 px</option><option value="5000">5,000 px</option></select></label>
    <label class="vt-sheets">导出页面<select><option value="all">全部页面</option><option value="first">仅第一页</option></select></label>
    <label class="vt-paper">纸张<select><option value="a4">A4 · 等比适应</option><option value="source">原比例 · 300 dpi</option></select></label>
    <label class="vt-target">批量保存<select><option value="zip">打包 ZIP</option><option value="folder">保存到文件夹</option></select></label>
    <small class="vt-notes"></small>
   </div>
   <button class="vt-primary vt-go">${sym('save')}开始转换</button>
  </div>
 </div>`)
 const $=s=>win.querySelector(s),list=$('.vt-list'),rows=[],go=$('.vt-go'),exts=['png','jpg','webp','bmp','tif','ico','pdf']
 let fmt=localStorage.getItem('vp.format')||'png',busy=false
 if(!exts.includes(fmt))fmt='png'
 const status=t=>{$('.vt-progress span').textContent=t;$('.vt-progress span').title=t}
 const pending=[],ready=()=>rows.filter(r=>!r.error),pages=r=>$('.vt-sheets select').value==='all'?r.pages:1
 const availableFolder=typeof window.showDirectoryPicker==='function'
 function refresh(){
  const valid=ready(),pdf=fmt==='pdf',total=valid.reduce((s,r)=>s+pages(r),0)
  for(const b of win.querySelectorAll('button,select,input'))b.disabled=busy
  for(const b of $('.vt-formats').children)b.setAttribute('aria-pressed',b.dataset.ext===fmt)
  $('.vt-drop').hidden=!!rows.length;list.hidden=!rows.length
  $('.vt-reset').hidden=!rows.length
  $('.vt-actions').hidden=!rows.length
  $('.vt-sheets').hidden=!valid.some(r=>r.pages>1)
  $('.vt-resolution').hidden=fmt==='ico'||!valid.some(r=>['PDF','AI','CDR','CMX','SVG','SVGZ','DXF','DWG'].includes(r.kind))
  $('.vt-quality').hidden=!['jpg','webp','pdf'].includes(fmt)
  $('.vt-paper').hidden=!pdf
  $('.vt-target').hidden=pdf||total<2||!availableFolder
  $('.vt-progress small').textContent=rows.length?rows.length+' 个文件':''
  const notes=[]
  if(fmt==='ico')notes.push('256 × 256 px，透明补边')
  if(['jpg','bmp','pdf'].includes(fmt))notes.push('透明区域填白')
  if(fmt==='tif')notes.push('无压缩 RGBA')
  if(pdf)notes.push('合并为图片型 PDF')
  if(valid.some(r=>['PSD','PSB','AI','CDR','CMX','DWG','DXF','SVG','SVGZ'].includes(r.kind)))notes.push('按预览导出，不保留图层')
  if(valid.some(r=>r.kind==='GIF'))notes.push('GIF 仅取首帧')
  $('.vt-notes').textContent=notes.join('。')
  go.disabled=busy||!total
  const target=pdf?'PDF':total>1&&(!availableFolder||$('.vt-target select').value==='zip')?'ZIP':fmt==='tif'?'TIFF':fmt==='webp'?'WebP':fmt.toUpperCase()
  go.innerHTML=sym('save')+(busy?'处理中…':'导出 '+target+(total>1?' · '+total+' 页':''))
 }
 for(const v of exts){
  const b=document.createElement('button');b.textContent=v==='tif'?'TIFF':v==='webp'?'WebP':v.toUpperCase();b.dataset.ext=v
  b.onclick=()=>{fmt=v;localStorage.setItem('vp.format',v);refresh()};$('.vt-formats').append(b)
 }
 $('.vt-quality input').oninput=e=>$('.vt-quality output').value=e.target.value+'%'
 for(const select of win.querySelectorAll('select'))select.onchange=refresh
 function drawRow(r){
  const row=document.createElement('div');row.className='vt-row'
  row.innerHTML='<img alt=""><div><b></b><small></small></div><button aria-label="移除文件" title="移除">'+sym('close')+'</button>'
  row.querySelector('b').textContent=r.name;row.title=r.name;row.querySelector('small').textContent='读取中…'
  row.querySelector('button').onclick=()=>{rows.splice(rows.indexOf(r),1);row.remove();status('');refresh()}
  list.append(row);r.el=row;return row
 }
 async function loadFrame(r,page,preview){
  const f=r.file
  if(f instanceof Blob){
   const img=await decode(f)
   return {img,w:img.naturalWidth,h:img.naturalHeight}
  }
  if(designKinds.includes(r.kind)){
   const edge=preview?620:fmt==='ico'?700:+$('.vt-resolution select').value
   const frame=await render(f,page,edge,{}),img=await decode(frame.blob)
   r.pages=frame.pages||1
   const svg=frame.blob.type.includes('svg')
   let w=img.naturalWidth,h=img.naturalHeight
   if(svg){
    w=frame.width||w;h=frame.height||h
    const factor=edge/Math.max(w,h);w=Math.max(1,Math.round(w*factor));h=Math.max(1,Math.round(h*factor))
   }
   return {img,w,h,desc:frame.label?.includes('缩略图')?'仅内嵌缩略图':r.pages+' 页'}
  }
  const url=await api.url(f,false,new AbortController().signal)
  try{
   const img=new Image();img.src=url;await img.decode()
   return {img,w:img.naturalWidth,h:img.naturalHeight}
  }finally{URL.revokeObjectURL(url)}
 }
 async function add(files,pasted=false){
  if(!win.open)return
  if(busy){pending.push([files,pasted]);return}
  busy=true;refresh()
  let failed=0
  try{
   for(const file of files){
    const kind=file.kind||(file.type?.split('/')[1]||file.name?.split('.').pop()||'').toUpperCase()
    const r={name:file.name||'剪贴板.png',file,kind,pages:1}
    rows.push(r);const row=drawRow(r)
    $('.vt-drop').hidden=true;list.hidden=false;row.querySelector('button').disabled=true
    status('读取 '+r.name)
    try{
     if(!(file instanceof Blob)&&!convertible(file))throw Error(file.error||'不支持此格式')
     const {img,w,h,desc}=await loadFrame(r,0,true)
     const scale=88/Math.max(w,h),thumb=sheet(w*scale,h*scale)
     thumb.getContext('2d').drawImage(img,0,0,thumb.width,thumb.height)
     row.querySelector('img').src=thumb.toDataURL()
     r.detail=kind+'　'+(desc||w+' × '+h+' px')
     row.querySelector('small').textContent=r.detail
    }catch(e){
     r.error=String(e.message||e);failed++;row.classList.add('vt-bad')
     row.querySelector('small').textContent=r.error;row.title=r.error
    }
   }
   status(failed?failed+' 个文件无法读取，将跳过':pasted?'已粘贴 '+files.length+' 张图片':'')
  }finally{finish()}
 }
 function finish(){
  busy=false;refresh()
  if(pending.length)add(...pending.shift())
 }
 async function choose(action){
  if(busy)return
  busy=true;refresh();let importing=false
  try{
   const result=await api.scan(action,'all')
   if(!result)return
   if(!result.first||result.folder)throw Error('请直接选择文件')
   const files=[]
   for(let page=0;;page++){
    const q=await api.search({scope:'selection',text:'',kind:'',sort:'',page})
    files.push(...q.files);if(!q.files.length||files.length>=q.total)break
   }
   if(!files.length)files.push(result.first)
   busy=false;importing=true;await add(files)
  }catch(e){status(String(e.message||e))}
  finally{if(!importing)finish()}
 }
 async function makeImage(r,page){
  const {img,w,h}=await loadFrame(r,page,false),ico=fmt==='ico'
  if(!ico&&(!w||!h||w>32000||h>32000||w*h>48e6))throw Error('图片尺寸超过 4800 万像素或单边 32000 px')
  const c=sheet(ico?256:w,ico?256:h),g=c.getContext('2d')
  if(['jpg','bmp','pdf'].includes(fmt)){g.fillStyle='white';g.fillRect(0,0,w,h)}
  g.imageSmoothingQuality='high'
  const factor=ico?256/Math.max(w,h):1
  g.drawImage(img,(c.width-w*factor)/2,(c.height-h*factor)/2,w*factor,h*factor)
  return c
 }
 function stem(r){
  return r.name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,140).trim().replace(/[. ]+$/,'')||'转换图片'
 }
 async function run(dir){
  const entries=[],taken=new Set(),pdf=fmt==='pdf',quality=+$('.vt-quality input').value/100
  const doc=pdf?await (await import('./scene-B8Jzqwap.js')).PDFDocument.create():null
  let count=0,failed=0
  for(const r of ready()){
   const desc=r.el.querySelector('small');r.el.classList.remove('vt-bad')
   try{
    for(let j=0;j<pages(r);j++){
     status(r.name+'　'+(j+1)+' / '+pages(r));desc.textContent='转换中…'
     const c=await makeImage(r,j),w=c.width,h=c.height
     const data=await encodeImage(c,pdf?'jpg':fmt,quality)
     c.width=1
     if(pdf){
      const photo=await doc.embedJpg(await data.arrayBuffer())
      const [W,H]=$('.vt-paper select').value==='a4'?(w>h?[841.89,595.276]:[595.276,841.89]):[w*.24,h*.24]
      const s=Math.min(W/w,H/h)
      doc.addPage([W,H]).drawImage(photo,{x:(W-w*s)/2,y:(H-h*s)/2,width:w*s,height:h*s})
     }else{
      const base=stem(r)+(r.pages>1?'-'+String(j+1).padStart(3,'0'):'')+'-转换'
      let name=base+'.'+fmt,n=1
      while(taken.has(name.toLowerCase())||dir&&await exists(dir,name))name=base+'-'+(++n)+'.'+fmt
      taken.add(name.toLowerCase())
      if(dir){
       const handle=await dir.getFileHandle(name,{create:true}),stream=await handle.createWritable()
       try{await stream.write(data);await stream.close()}catch(e){await stream.abort().catch(()=>{});throw e}
      }else entries.push({name,blob:data})
     }
     count++
    }
    desc.textContent=r.detail+'　✓'
   }catch(e){
    failed++;desc.textContent=e.message||String(e);r.el.classList.add('vt-bad');r.el.title=desc.textContent
   }
  }
  if(!count)throw Error('转换失败，请查看文件列表')
  if(failed&&!dir)throw Error('有 '+failed+' 个文件转换失败，移除后重试')
  if(dir){status('已保存 '+count+' 个文件'+(failed?'，失败 '+failed+' 项':''));return}
  if(pdf)return new Blob([await doc.save()],{type:'application/pdf'})
  return entries.length===1?entries[0].blob:archive(entries)
 }
 async function exists(dir,name){
  try{await dir.getFileHandle(name);return true}catch(e){if(e.name==='NotFoundError')return false;if(e.name==='TypeMismatchError')return true;throw e}
 }
 go.onclick=async()=>{
  const valid=ready(),total=valid.reduce((s,r)=>s+pages(r),0),batch=total>1&&fmt!=='pdf'
  if(!total||busy)return
  busy=true;refresh()
  try{
   if(batch&&availableFolder&&$('.vt-target select').value==='folder'){
    const dir=await window.showDirectoryPicker({mode:'readwrite'});await run(dir)
   }else{
    const base=valid.length===1?stem(valid[0])+'-转换':'批量转换-'+valid.length+'项'
    await saveAs(base+'.'+(batch?'zip':fmt),()=>run(null),status)
   }
  }catch(e){status(e.name==='AbortError'?'已取消':(e.message||String(e)))}
  finally{finish()}
 }
 $('.vt-choose').onclick=$('.vt-add').onclick=()=>choose('files')
 $('.vt-reset').onclick=()=>{rows.length=0;list.replaceChildren();status('');refresh()}
 $('.vt-quick-paste').onclick=()=>$('.vt-paste').click()
 const detach=scanClipboard(win,$('.vt-paste'),files=>add(files,true),status)
 win.oncancel=e=>{if(busy)e.preventDefault()}
 win.ondragover=e=>e.preventDefault()
 win.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length)add([...e.dataTransfer.files])}
 win.addEventListener('close',()=>{detach();conversion=null;rows.length=0},{once:true})
 conversion={choose};refresh();if(initial)add([initial])
}
