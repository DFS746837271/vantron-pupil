import {DataUtils,RGBAFormat,RGB_S3TC_DXT1_Format,RGBA_S3TC_DXT3_Format,RGBA_S3TC_DXT5_Format} from 'three'
function check(w,h,max=16000000){
 if(!(w>0&&h>0&&w*h<=max&&w<=16384&&h<=16384))throw Error('图片像素超限')
}
function dxt(t){
 const {width:w,height:h,data:b}=t.mipmaps[0]
 if(t.format===RGBAFormat)return b
 const d1=t.format===RGB_S3TC_DXT1_Format,d3=t.format===RGBA_S3TC_DXT3_Format
 if(!d1&&!d3&&t.format!==RGBA_S3TC_DXT5_Format)throw Error('暂不支持此 DDS 编码')
 const out=new Uint8Array(w*h*4),v=new DataView(b.buffer,b.byteOffset,b.length),rgb=n=>[(n>>11)*255/31,((n>>5)&63)*255/63,(n&31)*255/31]
 let pos=0
 for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4){
  const k=pos+(d1?0:8),p=v.getUint16(k,true),q=v.getUint16(k+2,true),a=rgb(p),c=rgb(q),alpha=[b[pos],b[pos+1]]
  const four=!d1||p>q,bits=v.getUint32(k+4,true)
  for(let j=1;j<=6;j++){
   const n=alpha[0]>alpha[1]?7:5
   alpha.push(j<n?((n-j)*alpha[0]+j*alpha[1])/n:j===5?0:255)
  }
  for(let i=0;i<16;i++){
   if(x+(i&3)>=w||y+(i>>2)>=h)continue
   const z=bits>>>(i*2)&3,o=((y+(i>>2))*w+x+(i&3))*4
   for(let j=0;j<3;j++)out[o+j]=z===0?a[j]:z===1?c[j]:four?((4-z)*a[j]+(z-1)*c[j])/3:(a[j]+c[j])/2
   out[o+3]=d1?(!four&&z===3?0:255):d3?((b[pos+(i>>1)]>>((i&1)*4))&15)*17:alpha[(v.getUint16(pos+2+Math.floor(3*i/8),true)>>((3*i)%8))&7]
  }
  pos+=d1?8:16
 }
 return out
}
export async function picture(x,{render,note,bytes,showImage}){
 const a=await bytes('source',64*1048576),v=new DataView(a.buffer)
 if(x==='ico'||x==='cur'){
  a[2]=1;a[3]=0
  if(await showImage(a))return '图标'
  throw Error('图标不可读')
 }
 let pic,flip=false
 if(x==='tga'){
  check(v.getUint16(12,true),v.getUint16(14,true))
  const {TGALoader}=await import('three/addons/loaders/TGALoader.js')
  pic=new TGALoader().parse(a.buffer)
 }else if(x==='dds'){
  check(v.getUint32(16,true),v.getUint32(12,true))
  const {DDSLoader}=await import('three/addons/loaders/DDSLoader.js')
  const d=new DDSLoader().parse(a.buffer,false)
  pic={width:d.width,height:d.height,data:dxt(d)}
 }else if(x==='jp2'){
  const {JpxImage}=await import('jpeg2000')
  const j=new JpxImage()
  for(let i=0;i<Math.min(65536,a.length-24);i++)if(v.getUint32(i)===0xff4fff51){check(v.getUint32(i+8),v.getUint32(i+12));break}
  j.parse(a);check(j.width,j.height)
  const out=new Uint8ClampedArray(j.width*j.height*4),n=j.componentsCount
  for(const t of j.tiles)for(let i=0;i<t.width*t.height;i++){
   const o=((t.top+Math.floor(i/t.width))*j.width+t.left+i%t.width)*4
   for(let k=0;k<3;k++)out[o+k]=t.items[i*n+(n>2?k:0)]
   out[o+3]=n===4?t.items[i*n+3]:255
  }
  pic={width:j.width,height:j.height,data:out}
 }else if(x==='jxl'){
  const j=await import('@jsquash/jxl/decode.js')
  await j.init({locateFile:()=>new URL('jxl_dec.wasm',location.href).href})
  pic=await j.default(a.buffer)
 }else{
  let loader
  if(x==='exr'){
   const i=new TextDecoder('latin1').decode(a.subarray(0,65536)).indexOf('dataWindow\0box2i\0')
   if(i<0)throw Error('未知 EXR 数据窗')
   const at=i+21
   check(v.getInt32(at+8,true)-v.getInt32(at,true)+1,v.getInt32(at+12,true)-v.getInt32(at+4,true)+1,10000000)
   loader=new (await import('three/addons/loaders/EXRLoader.js')).EXRLoader();flip=true
  }else{
   const m=new TextDecoder().decode(a.subarray(0,10000)).match(/-Y\s+(\d+)\s+\+X\s+(\d+)/)
   if(!m)throw Error('未知 HDR 图像')
   check(+m[2],+m[1],10000000)
   loader=new (await import('three/addons/loaders/HDRLoader.js')).HDRLoader()
  }
  const t=loader.parse(a.buffer),out=new Uint8ClampedArray(t.width*t.height*4),n=t.data.length/(t.width*t.height)
  for(let i=0;i<out.length;i+=4){
   for(let k=0;k<3;k++){
    const value=Math.max(0,DataUtils.fromHalfFloat(t.data[i/4*n+(k<n?k:0)]))
    out[i+k]=255*Math.pow(value/(1+value),1/2.2)
   }
   out[i+3]=255
  }
  pic={width:t.width,height:t.height,data:out}
 }
 const {width:w,height:h,data:d}=pic;check(w,h)
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
 if(flip)canvas.style.transform='scaleY(-1)'
 canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.buffer,d.byteOffset,d.byteLength),w,h),0,0)
 render(canvas);note(w+' × '+h+' px  ·  点击切换原始大小')
 return x==='exr'||x==='hdr'?'色调映射预览':'图片预览'
}
