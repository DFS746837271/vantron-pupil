const $=id=>document.getElementById(id),post=s=>window.chrome.webview.postMessage(s)
const main=document.querySelector('main'),paper=document.querySelector('article')
const MB=1048576
function el(tag,text,parent=paper){
 const n=document.createElement(tag);if(text!=null)n.textContent=text
 parent.append(n);return n
}
function note(t){$('tip').textContent=t}
function render(o){
 o.onclick=()=>o.classList.toggle('big')
 main.replaceChildren(o)
}
const decode=(a)=>{
 if(a[0]===255&&a[1]===254)return new TextDecoder('utf-16le').decode(a)
 try{return new TextDecoder('utf-8',{fatal:true}).decode(a)}catch{return new TextDecoder('gb18030').decode(a)}
}
async function get(path){
 const r=await fetch('https://input.pupil.invalid/'+path,{cache:'no-store'})
 if(!r.ok)throw Error('读取失败')
 return r
}
async function prefix(max){
 const reader=(await get('source')).body.getReader(),a=new Uint8Array(max)
 let i=0
 try{while(i<max){
  const {done,value}=await reader.read();if(done)break
  const chunk=value.subarray(0,max-i);a.set(chunk,i);i+=chunk.length
 }}finally{await reader.cancel().catch(()=>{})}
 return a.subarray(0,i)
}
async function bytes(path='source',max=32*MB){
 const r=await get(path)
 if(+r.headers.get('Content-Length')>max){await r.body.cancel();throw Error('超出预览限制')}
 return new Uint8Array(await r.arrayBuffer())
}
let catalog
async function members(){
 const files=catalog??=await (await get('list')).json()
 let budget=48*MB
 const read=f=>{
  if(!f||f.size<0||(budget-=f.size)<0)throw Error('文档内容过大')
  return bytes('entry/'+f.id,24*MB)
 }
 return {files,read,xml:async f=>decode(await read(f))}
}
function archive(files){
 const bar=el('nav'),q=el('input',null,bar),label=el('label',null,bar),src=el('input',null,label)
 q.placeholder='搜索压缩包内的文件';src.type='checkbox';label.append('只看源文件')
 const source=/\.(ps[db]|ai|cdr|indd|fig|sketch|3dm|skp|max|blend|c4d|dwg|prproj|aep|sldprt|stp|step|procreate|xd|kra|clip|xcf|afphoto|afdesign|idml|drp|veg|fcpxml|sesx|aup3|art|lbrn2?)$/i
 const list=el('div'),nav=el('nav'),prev=el('button','上一页',nav),num=el('small','',nav),next=el('button','下一页',nav)
 let page=0
 const draw=()=>{
  list.replaceChildren()
  const key=q.value.toLowerCase(),a=files.filter(f=>(!src.checked||source.test(f.name))&&f.name.toLowerCase().includes(key))
  num.textContent=a.length+' 项  ·  '+(page+1)+' / '+Math.max(1,Math.ceil(a.length/60))
  prev.disabled=!page;next.disabled=(page+1)*60>=a.length
  for(const f of a.slice(page*60,page*60+60)){
   const row=el('div',null,list);row.className='row'
   el('strong',f.name.match(/\.([a-z\d_]{1,10})$/i)?.[1]||'文件',row)
   el('span',f.name,row);el('small',f.size>=0?(f.size/1024).toLocaleString('zh-CN',{maximumFractionDigits:1})+' KB':'',row)
   const open=el('button','预览',row),save=el('button','提取',row)
   open.disabled=!f.preview
   open.onclick=()=>{if(!open.disabled){post('open:'+f.id);open.disabled=true;setTimeout(()=>open.disabled=false,1500)}}
   row.ondblclick=e=>{if(e.target.tagName!=='BUTTON')open.click()}
   save.onclick=()=>post('save:'+f.id)
  }
 }
 q.oninput=src.onchange=()=>{page=0;draw()};prev.onclick=()=>{page--;draw()};next.onclick=()=>{page++;draw()};draw()
 note(files.length+' 个文件  ·  '+files.filter(x=>source.test(x.name)).length+' 个疑似源文件  ·  双击预览，单项预览上限 256 MiB')
 return '压缩包目录'
}
async function showImage(a,mime){
 if(a[0]===137&&a.length>=24){
  const v=new DataView(a.buffer,a.byteOffset)
  if(v.getUint32(16)*v.getUint32(20)>16000000)return false
 }
 const url=URL.createObjectURL(new Blob([a],{type:mime?mime:a[0]===137?'image/png':a[0]===255?'image/jpeg':a[0]===0?'image/x-icon':'application/octet-stream'}))
 const img=new Image();img.src=url
 try{await img.decode();render(img);note(img.naturalWidth+' × '+img.naturalHeight+' px  ·  点击切换原始大小');return true}
 catch{return false}finally{URL.revokeObjectURL(url)}
}
async function embedded(){
 const r=await get('source'),reader=r.body.getReader()
 let best,offset=0,prev=-1,start=-1,parts=[],len=0
 try{
  while(offset<160*MB){
   const {value:v,done}=await reader.read();if(done)break
   let cut=0
   for(let i=0;i<v.length;i++){
    if(prev===255&&v[i]===216&&start<0){start=offset+i-1;cut=i;parts=[Uint8Array.of(255)]}
    if(start>=0&&prev===255&&v[i]===217){
     len=offset+i-start+1
     if(len>512&&len<=16*MB&&(!best||best.size<len)){
      parts.push(v.slice(cut,i+1));best=new Blob(parts,{type:'image/jpeg'})
     }
     start=-1;parts=[]
    }
    prev=v[i]
   }
   offset+=v.length
   if(start>=0){if(offset-start<=16*MB)parts.push(v.slice(cut));else{parts=[];start=-1}}
  }
 }finally{await reader.cancel().catch(()=>{})}
 return best&&await showImage(new Uint8Array(await best.arrayBuffer()))
}
async function open(info){
 const {name,ext:x,size}=info
 document.body.classList.toggle('light',info.light)
 $('name').textContent=name;$('type').textContent=x.toUpperCase()+'   ·   '+(size/MB).toFixed(2)+' MiB'
 for(const i of ['prev','count','next'])$(i).hidden=info.total<2
 $('count').textContent=(info.index+1)+' / '+info.total;$('prev').disabled=!info.index;$('next').disabled=info.index+1>=info.total
 paper.replaceChildren()
 const has=s=>s.split(' ').includes(x)
 const added=has('ard cf2 cff2 ddes dxb cdrt cdt abr pat csh aco ase grd psdt ait indt cpt afpub pub sla svga lottie pag apng tgs riv swf hus xxx sew vip pcs shv plx zpac plot wpt ett dpt dotx xltx potx docm xlsm pptm odt ods odp epub mobi azw3 eml msg djvu xps oxps caj jfif jpe jxr icns pnm ppm pgm pbm pfm qoi dpx cin crw sr2 srf pef iiq 3fr fff ctb photon sl1 slc gz tgz bz2 xz cab zst lzh iso json')
 const ui={prefix,el,paper,note,render,decode,bytes,members,showImage}
 try{
  
  if(has('jfif jpe avif apng icns jxr pnm ppm pgm pbm pfm qoi dpx cin'))return await (await import('./raster.js')).raster(x,ui)
  if(has('json svga swf lottie tgs'))return await (await import('./motion.js')).motion(x,ui)
  if(has('aco ase sla eml msg'))return await (await import('./presets.js')).presets(x,ui)
  if(has('cf2 cff2 ddes plot xxx pcs sew shv'))return await (await import('./plot.js')).plot(x,ui)
  if(has('wpt ett dpt dotx xltx potx docm xlsm pptm odt ods odp epub xps oxps pub'))return await (await import('./office.js')).documentView(x,ui)
  if(x==='xcf'){
   render((await import('./xcf.js')).xcf(await bytes('source',64*MB)))
   note('8 位图层合成 · 忽略蒙版、特殊混合模式和色彩配置')
   return 'XCF 基础预览'
  }
  if(has('zip rar 7z tar gz tgz bz2 xz cab zst lzh iso'))return archive((await members()).files)
  if(has('dst pes pec vp3 exp jef plt hpgl nc cnc tap lbrn lbrn2 ps dcs'))return await (await import('./plot.js')).plot(x,ui)
  if(has('hdr exr tga dds jxl jp2 ico cur'))return await (await import('./pixel.js')).picture(x,ui)
  if(has('txt md csv srt ass vtt rtf doc docx ppt pptx ppsx xls xlsx wps et dps vsd vsdx drawio mm xmind ofd idml sketch'))return await (await import('./office.js')).documentView(x,ui)
 }catch(e){note(String(e.message).slice(0,100));paper.replaceChildren()}
 if(has('cdt cdrt zpac sl1 epub odt ods odp indt ait afpub indd fig xd sketch procreate clip kra xcf afphoto afdesign art mogrt idml ofd xmind wps et dps vsd vsdx ps dcs')){
  try{
   const {files,read}=await members()
   const images=files.filter(f=>/\.(jpg|jpeg|png)$/i.test(f.name)&&/preview|thumbnail|mergedimage|quicklook|cover|snapshot/i.test(f.name)).sort((a,b)=>b.size-a.size)
   for(const f of images.slice(0,4))if(f.size<=16*MB&&await showImage(await read(f)))return '工程内嵌图'
  }catch{}
 }
 if(has('ard abr pat csh grd psdt ait indt cpt afpub pub pag riv ctb photon caj cdrt cdt zpac clip indd art afdesign afphoto xd fig mogrt ps dcs')){
  try{
   const reader=(await get('source')).body.getReader(),max=Math.min(size,20*MB)
   const buf=new Uint8Array(max);let off=0
   try{while(off<max){const {done,value}=await reader.read();if(done)break;const n=Math.min(value.length,max-off);buf.set(value.subarray(0,n),off);off+=n}}finally{await reader.cancel().catch(()=>{})}
   const view=new DataView(buf.buffer);let best
   for(let i=0;i<off-33;i++){
    if(buf[i]!==137||view.getUint32(i)!==0x89504e47||view.getUint32(i+4)!==0xd0a1a0a)continue
    const area=view.getUint32(i+16)*view.getUint32(i+20)
    if(area>16000000||area<10000||area<=(best?.area||0))continue
    for(let at=i+8;at+12<=off;){
     const n=view.getUint32(at),end=view.getUint32(at+4)===0x49454e44
     at+=n+12
     if(end&&at<=off){best={area,start:i,at};i=at-1;break}
    }
   }
   if(best&&await showImage(buf.subarray(best.start,best.at)))return '内嵌 PNG · 可能是局部素材'
  }catch{}
 }
 if(has('crw sr2 srf pef iiq 3fr fff ard cdrt cdt abr pat csh grd psdt ait indt cpt afpub pub mobi azw3 caj zpac photon ctb pag riv cr2 cr3 nef nrw arw raf dng rw2 orf indd fig xd sketch procreate clip kra xcf afphoto afdesign art mogrt ps dcs doc ppt xls wps et dps vsd')&&await embedded().catch(()=>false))return '内嵌 JPEG · 可能是局部素材'
 if(added){
  try{const result=await (await import('./headers.js')).headers(x,ui);if(result)return result}catch{}
 }
 el('h3',x==='json'?'未能预览 Lottie 动画':added?x.toUpperCase()+' · 暂无可显示内容':'未能读取预览')
 el('section',has('zip rar 7z tar gz tgz bz2 xz cab zst lzh iso')?'请检查密码、分卷或压缩格式。目录上限 2 万项，RAR、7Z、TAR 需要 Windows 自带的 tar.exe。':'没有找到可显示的内容，可能缺少内嵌预览、使用了不兼容的版本或文件过大。')
 el('button','选择其他应用打开').onclick=()=>post('choose')
 return '仅文件信息'
}
for(const id of ['prev','next','locate','close','choose'])$(id).onclick=()=>post(id)
window.onkeydown=e=>{if(e.key==='Escape')post('close')}
window.chrome.webview.addEventListener('message',async e=>{
 try{const status=await open(e.data);const level=status==='仅文件信息'?'仅识别格式':/内嵌/.test(status)?'内嵌缩略图':status==='原图预览'?'完整预览':'基础预览';$('state').textContent=level+(level==='仅识别格式'?'':' · '+status);post('qa:'+status)}
 catch(err){$('state').textContent='仅识别格式';paper.textContent='无法预览，请检查文件是否完整';post('qa:error '+String(err))}
})
post('ready')
