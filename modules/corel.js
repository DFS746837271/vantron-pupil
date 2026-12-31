// The native vector renderer keeps its original memory budget. Its size error
// is replaced only where a large CDR can be displayed as a read-only PNG.
export const largeCorel=file=>file?.kind==='CDR'&&file.size>80*1024*1024&&
 (!file.error||file.error.includes('80 MiB'))
export const corelError=file=>largeCorel(file)?'':file.error
const corelPending=new Map()
async function readCorel(file,page,paper){
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),12000)
 try{
  const res=await fetch(findUrl,{method:'POST',cache:'no-store',signal:controller.signal,
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'cdr-preview',media:[file.path],page,q:paper?'page':'overview'})})
  const r=await res.json()
  if(!res.ok||!r?.ok)throw Error(r?.error||'无法读取 CDR 内嵌预览')
  const blob=new Blob([Uint8Array.from(atob(r.data),ch=>ch.charCodeAt(0))],{type:'image/png'})
  const bitmap=await createImageBitmap(blob).catch(()=>null)
  if(!bitmap)throw Error('CDR 内嵌预览图已损坏')
  bitmap.close()
  return {blob,width:r.width,height:r.height,unit:'px',pages:r.pages,overview:r.overview,
   alternate:r.alternate,label:'内嵌预览 · '+(r.overview?'全图':'页面')+' · 非原始分辨率'}
 }catch(e){
  if(e instanceof TypeError||controller.signal.aborted)throw Error('预览服务未响应，请从万创·图瞳.exe 重新打开')
  throw e
 }finally{clearTimeout(timer)}
}
export function corelFrame(file,page,paper=false){
 const key=JSON.stringify([file.path,file.revision,page,paper])
 if(!corelPending.has(key)){
  const task=readCorel(file,page,paper).finally(()=>corelPending.delete(key))
  corelPending.set(key,task)
 }
 return corelPending.get(key)
}

// Leave capacity on the shared local bridge for the active preview and searches.
const corelQueue=[]
let corelActive=0
export async function corelThumb(file,signal){
 if(corelActive>=2)await new Promise(resolve=>corelQueue.push(resolve))
 else corelActive++
 try{
  signal.throwIfAborted()
  return await corelFrame(file,0)
 }finally{
  if(corelQueue.length)corelQueue.shift()()
  else corelActive--
 }
}
