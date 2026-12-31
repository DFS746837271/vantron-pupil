export async function raster(x,{bytes,render,note,showImage}){
 const a=await bytes('source',32*1048576),v=new DataView(a.buffer)
 if(['jpe','jfif','apng','jxr','avif'].includes(x)){
  if(await showImage(a,x==='avif'?'image/avif':null))return '原图预览'
  throw Error('系统未能解码')
 }
 if(x==='icns'){
  let best
  for(let i=8;i+16<=a.length;){
   const n=v.getUint32(i+4)
   if(n<8||i+n>a.length)break
   if(v.getUint32(i+8)===0x89504e47&&n-8>(best?.length||0))best=a.subarray(i+8,i+n)
   i+=n
  }
  if(best&&await showImage(best))return '图标最大 PNG'
  throw Error('无 PNG 图标')
 }
 let i=0,w,h,d
 function init(){
  if(!(w>0&&h>0&&w<=16384&&h<=16384&&w*h<=8000000))throw Error('图片尺寸超限')
  d=new Uint8ClampedArray(w*h*4)
 }
 if(x==='qoi'){
  if(v.getUint32(0)!==0x716f6966)throw Error('QOI 文件头异常')
  w=v.getUint32(4);h=v.getUint32(8);init();i=14
  const cache=new Uint8Array(256)
  let r=0,g=0,b=0,t=255,run=0
  for(let p=0;p<d.length;p+=4){
   if(run)run--
   else{
    const c=a[i++]
    if(c===254||c===255){r=a[i++];g=a[i++];b=a[i++];if(c===255)t=a[i++]}
    else if(c<64){r=cache[c*4];g=cache[c*4+1];b=cache[c*4+2];t=cache[c*4+3]}
    else if(c<128){r+=(c>>4&3)-2;g+=(c>>2&3)-2;b+=(c&3)-2}
    else if(c<192){const dy=(c&63)-32,m=a[i++];r+=dy+(m>>4)-8;g+=dy;b+=dy+(m&15)-8}
    else run=c&63
    if(i>a.length-8)throw Error('QOI 数据不全')
    r&=255;g&=255;b&=255
    const k=((r*3+g*5+b*7+t*11)&63)*4
    cache[k]=r;cache[k+1]=g;cache[k+2]=b;cache[k+3]=t
   }
   d[p]=r;d[p+1]=g;d[p+2]=b;d[p+3]=t
  }
 }else if(x==='dpx'||x==='cin'){
  const cin=x==='cin',magic=v.getUint32(0),le=magic===(cin?0xd75f2a80:0x58504453)
  if(!le&&magic!==(cin?0x802a5fd7:0x53445058))throw Error('文件头异常')
  const u=k=>v.getUint32(k,le)
  i=u(4);w=u(cin?196:772);h=u(cin?200:776)
  if(cin?a[194]!==10:a[800]!==50||a[803]!==10||v.getUint16(804,le)!==1||v.getUint16(806,le)!==0)throw Error('仅支持 10 位打包 RGB')
  init()
  for(let p=0;p<d.length;p+=4,i+=4){
   const c=u(i);d[p]=c>>>24;d[p+1]=c>>>14&255;d[p+2]=c>>>4&255;d[p+3]=255
  }
 }else{
  function token(){
   while(i<a.length){
    if(a[i]===35){while(i<a.length&&a[i]!==10)i++}
    else if(a[i]<=32)i++
    else break
   }
   const start=i
   while(a[i]>32&&i-start<32)i++
   if(i===start)throw Error('像素数据不全')
   const value=String.fromCharCode(...a.subarray(start,i))
   if(a[i++]===13&&a[i]===10)i++
   return value
  }
  const mode=token(),float=/^P[Ff]$/.test(mode),mono=/^P[14]$/.test(mode)
  if(!/^P[1-6Ff]$/.test(mode))throw Error('文件头异常')
  w=+token();h=+token()
  if(!Number.isInteger(w)||!Number.isInteger(h))throw Error('尺寸异常')
  init()
  const m=mono?1:+token(),rgb=/^P[36F]$/.test(mode),ascii=/^P[123]$/.test(mode)
  const sample=()=>{
   if(float){i+=4;return 255*Math.pow(Math.max(0,v.getFloat32(i-4,m<0)*Math.abs(m)),1/2.2)}
   const n=ascii?+token():m<256?v.getUint8(i++):v.getUint16((i+=2)-2)
   return 255*(mono?1-n:n/m)
  }
  for(let y=0;y<h;y++)for(let col=0;col<w;col++){
   const p=((float?h-y-1:y)*w+col)*4
   d[p]=mode==='P4'?255*(1-(v.getUint8(i+y*Math.ceil(w/8)+(col>>3))>>(7-col%8)&1)):sample()
   d[p+1]=rgb?sample():d[p];d[p+2]=rgb?sample():d[p];d[p+3]=255
  }
 }
 const c=document.createElement('canvas');c.width=w;c.height=h
 c.getContext('2d').putImageData(new ImageData(d,w,h),0,0);render(c);note(w+' × '+h+' px · 8 位显示')
 return ['pfm','cin','dpx'].includes(x)?'色调示意':'原图预览'
}
