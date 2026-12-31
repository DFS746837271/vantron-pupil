// Decoder runs out of process so an unsupported codec never closes the file library.
const extraTypes=new Set('avif json __EXTRA_TYPES__'.split(' '))
export async function openMixed(files){
 const r=await fetch(findUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:files?'model-drop':'pick-any',media:files})})
 const d=await r.json();if(!d.ok)throw Error(d.error||'无法打开文件')
}
const movieTypes=new Set('__VIDEO_TYPES__'.split(' '))
function moviePath(p){return typeof p==='string'&&movieTypes.has(p.slice(p.lastIndexOf('.')+1).toLowerCase())}
export async function playMovie(paths=[]){
 try{
  if(paths.length>128)throw Error('一次最多打开 128 个视频或工程')
  const payload=JSON.stringify({action:'video',media:paths})
  if(new TextEncoder().encode(payload).length>16384)throw Error('文件路径过长，请分批选择')
  const r=await fetch(findUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:payload})
  const data=await r.json()
  if(!r.ok||!data.ok)throw Error(data.error||'视频组件不可用')
 }catch(e){alert(e.message==='Failed to fetch'?'请从根目录的「万创·图瞳.exe」启动视频预览。':e.message)}
}
let handledAt=0,dropTime=-2000,lastDrop=[]
export function movieDrag(event){
 if(document.querySelector('dialog[open]'))return false
 const files=event?.payload?.paths||event?.payload
 if(Array.isArray(files)&&files.length){lastDrop=files;dropTime=performance.now()}
 if(!Array.isArray(files)||!files.length||files.some(p=>!moviePath(p)))return false
 if(!handledAt||performance.now()-handledAt>450)playMovie(files)
 handledAt=performance.now()
 return true
}
export function movieImport(e,other){
 if(movieDrag(e))return
 setTimeout(async()=>{
  if(handledAt&&performance.now()-handledAt<=420)return
  if(performance.now()-dropTime<800&&lastDrop.length){
   if(lastDrop.some(x=>/(?:^|[\\/])draft_(content|info)\.json$/i.test(x)||extraTypes.has(x.split('.').pop().toLowerCase()))){
    try{await openMixed(lastDrop)}catch(e){alert(e.message)}
    return
   }
   try{
    const r=await fetch(findUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'check-drop',media:lastDrop})})
    const flags=r.ok?await r.json():{};if(flags.project){await openMixed(lastDrop);return}
    if(flags.folder){alert('请直接拖入文件，暂不支持导入文件夹。');return}
   }catch{}
  }
  other()
 },90)
}
