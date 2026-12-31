export async function presets(x,{el,bytes,decode,note}){
 const a=await bytes('source',12*1048576),v=new DataView(a.buffer)
 if(x==='sla'){
  const t=decode(a)
  if(!t.includes('<SCRIBUSUTF8NEW'))throw Error()
  const lines=Array.from(t.matchAll(/<ITEXT\b[^>]*?\bCH="([^"]*)"/g),m=>m[1])
  if(!lines.length)throw Error()
  el('section',lines.join('\n').slice(0,300000));return '版面文字'
 }
 if(x==='msg'){
  const mod=await import('cfb'),c=(mod.default||mod).read(a,{type:'array'})
  let found=false
  for(const n of c.FileIndex){
   const m=/^__substg1\.0_(0037|0C1A|1000)001(F|E)$/i.exec(n.name)
   if(!m||!n.content?.length)continue
   el(m[1]==='0037'?'h3':'section',new TextDecoder(m[2]==='F'?'utf-16le':'gb18030').decode(new Uint8Array(n.content.slice(0,400000))).replaceAll('\0',''))
   found=true
  }
  if(!found)throw Error()
  return '邮件文字'
 }
 if(x==='eml'){
  const t=decode(a).replaceAll('\r\n','\n'),parts=t.split(/\n--[^\n]{1,250}\n/).slice(0,100)
  if(!/^(From|Subject|Date|To):/im.test(t))throw Error()
  const read=(s,enc,charset='utf-8')=>{
   try{
    const raw=/^b/i.test(enc)?atob(s.replace(/\s/g,'')):s.replace(/=\n/g,'').replace(/=([\da-f]{2})/ig,(_,h)=>String.fromCharCode(parseInt(h,16)))
    return new TextDecoder(charset).decode(Uint8Array.from(raw,c=>c.charCodeAt(0)))
   }catch{return s}
  }
  el('h3',(t.split('\n\n',1)[0].match(/^(From|Subject|Date|To):.*/gim)||[]).join('\n').replace(/=\?([^?]+)\?([bq])\?([^?]+)\?=/ig,(_,c,e,s)=>read(s,e,c)))
  const part=parts.find(p=>/^Content-Type:\s*text\/plain/im.test(p))||parts.find(p=>/^Content-Type:\s*text\/html/im.test(p))||parts[0]
  const i=part.indexOf('\n\n'),head=part.slice(0,i)
  let body=part.slice(i+2)
  const enc=head.match(/Content-Transfer-Encoding:\s*(base64|quoted-printable)/i)
  if(enc)body=read(body,enc[1],head.match(/charset=["']?([\w-]+)/i)?.[1])
  if(/text\/html/i.test(head))body=body.replace(/<[^>]{0,1000}>/g,'')
  if(i>=0&&!/multipart/i.test(head))el('section',body.slice(0,300000))
  note('只读邮件节选 · 不加载外部图片和附件');return '邮件文字'
 }
 let count=0
 const grid=el('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:14px'
 function swatch(rgb,label=''){
  if(!rgb.every(Number.isFinite))return
  const hex='#'+rgb.map(n=>Math.max(0,Math.min(255,Math.round(n*255))).toString(16).padStart(2,'0')).join('').toUpperCase()
  const cell=el('div',null,grid)
  el('div',null,cell).style.cssText='height:66px;border-radius:6px;background:'+hex
  el('small',hex+' '+label,cell);count++
 }
 if(x==='aco'){
  const ver=v.getUint16(0)
  if(![1,2].includes(ver))throw Error()
  for(let i=4,j=0;j<Math.min(512,v.getUint16(2));j++){
   const type=v.getUint16(i),f=[2,4,6,8].map(k=>v.getUint16(i+k)/65535)
   if(type===0)swatch(f.slice(0,3))
   if(type===2)swatch(f.slice(0,3).map(c=>c*f[3]))
   if(type===8)swatch(Array(3).fill(1-v.getUint16(i+2)/10000))
   i+=10;if(ver===2)i+=4+v.getUint32(i)*2
  }
 }else if(x==='ase'&&v.getUint32(0)===0x41534546){
  for(let i=12;i+6<=a.length&&count<512;){
   const end=i+6+v.getUint32(i+2)
   if(v.getUint16(i)===1){
    const pos=i+8+v.getUint16(i+6)*2,space=decode(a.subarray(pos,pos+4)).trim()
    const name=new TextDecoder('utf-16be').decode(a.subarray(i+8,Math.min(pos-2,i+108)))
    const c=Array.from({length:space==='CMYK'?4:space==='RGB'?3:1},(_,j)=>v.getFloat32(pos+4+j*4))
    if(space==='RGB')swatch(c,name)
    if(space==='Gray')swatch(Array(3).fill(c[0]),name)
    if(space==='CMYK')swatch(c.slice(0,3).map(n=>(1-n)*(1-c[3])),name)
   }
   i=end
  }
 }
 if(!count)throw Error('未找到可读色板')
 note('最多 512 色 · CMYK 为近似转换');return '颜色样本'
}
