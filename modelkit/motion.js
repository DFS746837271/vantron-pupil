const MB=1048576
async function expand(a,kind='deflate'){
 const r=new Blob([a]).stream().pipeThrough(new DecompressionStream(kind)).getReader()
 let n=0;const parts=[]
 try{while(true){
  const {done,value}=await r.read();if(done)break
  if((n+=value.length)>12*MB)throw Error('动画解压超限')
  parts.push(value)
 }}finally{await r.cancel().catch(()=>{})}
 return new Uint8Array(await new Blob(parts).arrayBuffer())
}
function fields(a){
 const v=new DataView(a.buffer,a.byteOffset,a.length),out=new Map()
 let i=0
 function num(){
  let n=0
  for(let j=0;j<35;j+=7){const b=v.getUint8(i++);n+=(b&127)*2**j;if(b<128)return n}
  throw Error('字段过长')
 }
 while(i<a.length){
  const k=num(),id=k>>3
  switch(k&7){
   case 0:out.set(id,num());break
   case 2:{const len=num();if(i+len>a.length)throw Error('截断');out.set(id,a.subarray(i,i+len));i+=len;break}
   case 5:out.set(id,v.getFloat32(i,true));i+=4;break
   default:throw Error('未知字段')
  }
  if(id===2&&out.get(id) instanceof Uint8Array)break
  if(out.size>64)break
 }
 return out
}
export async function motion(x,{members,bytes,el,note,decode}){
 function summary(w,h,fps,n){
  if(![w,h,fps,n].every(k=>Number.isFinite(k)&&k>0))throw Error('未找到有效动画参数')
  el('h3',w+' × '+h+' px　·　'+fps+' fps　·　'+(n/fps).toFixed(2)+' 秒')
  note(n+' 帧 · 仅读取动画参数，不执行脚本')
  return '动画参数'
 }
 if(x==='svga'){
  let a
  try{
   const p=await members(),f=p.files.find(f=>/movie.spec$/.test(f.name))
   if(f){const m=JSON.parse(await p.xml(f)).movie;return summary(m.viewBox.width,m.viewBox.height,m.fps,m.frames)}
   a=await p.read(p.files.find(f=>/movie.binary$/.test(f.name)))
  }catch{a=await expand(await bytes('source',16*MB))}
  const f=fields(fields(a).get(2))
  return summary(f.get(1),f.get(2),f.get(3),f.get(4))
 }
 if(x==='swf'){
  let a=await bytes('source',16*MB)
  if(decode(a.slice(1,3))!=='WS'||![67,70].includes(a[0]))throw Error('SWF 编码不支持')
  a=a[0]===67?await expand(a.subarray(8)):a.subarray(8)
  let bit=5
  const n=a[0]>>3,coord=()=>{let v=0;for(let j=0;j<n;j++,bit++)v=v*2+(a[bit>>3]>>(7-bit%8)&1);return v>=2**(n-1)?v-2**n:v}
  const l=coord(),r=coord(),t=coord(),b=coord(),v=new DataView(a.buffer,a.byteOffset+Math.ceil(bit/8),4)
  return summary((r-l)/20,(b-t)/20,v.getUint16(0,true)/256,v.getUint16(2,true))
 }
 let raw
 if(x==='lottie'){
  const p=await members(),f=p.files.find(f=>/^(animations|a)\/.+\.json$/i.test(f.name))
  if(!f||f.size>4*MB)throw Error('未找到可读取的动画')
  raw=await p.xml(f)
 }else{
  const a=await bytes('source',4*MB);raw=decode(x==='tgs'?await expand(a,'gzip'):a)
 }
 if(raw.length>4*MB)throw Error('动画太大')
 const m=JSON.parse(raw)
 if(!Array.isArray(m?.layers)||!(m.op>m.ip))throw Error('未识别为 Lottie 动画')
 const status=summary(m.w,m.h,m.fr,m.op-m.ip)
 if(m.w*m.h>4000000||m.fr>120||m.layers.length>200||m.assets?.some(a=>a.p||a.u)||m.fonts)return status
 const {default:player}=await import('lottie-web/build/player/lottie_light_canvas.min.js')
 const box=el('div');box.style.cssText='max-width:100%;height:55vh'
 const anim=player.loadAnimation({container:box,renderer:'canvas',animationData:m,autoplay:false,loop:true,rendererSettings:{dpr:1}})
 const button=el('button','播放')
 button.onclick=()=>{anim.togglePause();button.textContent=anim.isPaused?'播放':'暂停'}
 window.addEventListener('pagehide',()=>anim.destroy(),{once:true})
 note('本机矢量预览 · 不加载外部素材或表达式')
 return 'Lottie 动画'
}
