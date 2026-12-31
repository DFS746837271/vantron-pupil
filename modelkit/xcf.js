// https://developer.gimp.org/core/standards/xcf/
import {unzlibSync} from 'fflate'
export function xcf(a){
 const d=new DataView(a.buffer),head=new TextDecoder().decode(a.subarray(0,14))
 const fail=()=>{throw Error('仅支持标准 8 位 RGB 或灰度 XCF')}
 if(!head.startsWith('gimp xcf '))fail()
 const version=Number(head.match(/v(\d+)/)?.[1]||0)
 let pos=14,compression=0
 function u(){pos+=4;return d.getUint32(pos-4)}
 function ptr(){if(version>=11&&u()!==0)fail();return u()}
 function props(cb){
  for(let i=0;i<2000;i++){
   const id=u(),size=u()
   if(!id)return
   cb(id,pos);pos+=size
  }
  fail()
 }
 const width=u(),height=u(),mode=u()
 if(mode>1||!width||!height||width*height>10000000||Math.max(width,height)>16384)fail()
 if(version>=4&&![0,1,100,150,175].includes(u()))fail()
 props((id,o)=>{if(id===17)compression=a[o]})
 const layers=[]
 while(layers.length<200){const p=ptr();if(!p)break;layers.push(p)}
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height
 const g=canvas.getContext('2d')
 let pixels=0
 for(const p of layers.reverse()){
  pos=p
  const w=u(),h=u(),type=u(),n=u();pos+=n
  let x=0,y=0,opacity=1,visible=true,group=false
  props((id,o)=>{
   if(id===15){x=d.getInt32(o);y=d.getInt32(o+4)}
   if(id===6)opacity=d.getUint32(o)/255
   if(id===8)visible=d.getUint32(o)!==0
   if(id===29)group=true
  })
  const hierarchy=ptr()
  if(!hierarchy||!visible||group)continue
  if(!w||!h||type>3||(pixels+=w*h)>40000000)fail()
  pos=hierarchy;if(u()!==w||u()!==h)fail()
  const bpp=u();if(bpp!==[3,4,1,2][type])fail()
  pos=ptr();if(u()!==w||u()!==h)fail()
  g.globalAlpha=opacity
  const tile=document.createElement('canvas');tile.width=tile.height=64
  for(let j=0;j<h;j+=64)for(let i=0;i<w;i+=64){
   const tw=Math.min(64,w-i),th=Math.min(64,h-j),n=tw*th
   let at=ptr(),values
   if(!at)fail()
   if(compression===0)values=a.subarray(at,at+n*bpp)
   else if(compression===2)values=unzlibSync(a.subarray(at,at+32768),{out:new Uint8Array(n*bpp)})
   else if(compression===1){
    values=new Uint8Array(n*bpp)
    for(let k=0;k<bpp;k++)for(let z=0;z<n;){
     const b=d.getUint8(at++)
     let len=b<128?b+1:256-b
     if(len===128){len=d.getUint16(at);at+=2}
     if(!len||len>n-z)fail()
     for(let m=0;m<len;m++)values[(z++)*bpp+k]=d.getUint8(b<128?at:at++)
     if(b<128)at++
    }
   }else fail()
   const pic=new ImageData(tw,th)
   for(let t=0;t<n;t++){
    for(let k=0;k<3;k++)pic.data[t*4+k]=values[t*bpp+(type<2?k:0)]
    pic.data[t*4+3]=type%2?values[t*bpp+bpp-1]:255
   }
   tile.getContext('2d').putImageData(pic,0,0)
   g.drawImage(tile,0,0,tw,th,x+i,y+j,tw,th)
  }
 }
 if(!pixels)fail()
 return canvas
}
