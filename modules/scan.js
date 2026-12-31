// INCLUDE_TEXT_LINES
const clamp=(x,l=0,h=1)=>Math.min(h,Math.max(l,x))
const whole=()=>[[0,0],[1,0],[1,1],[0,1]]
function valid(q){
 return q.every(([x,y],i)=>{
  const [a,b]=q[(i+1)%4],[c,d]=q[(i+2)%4]
  return (a-x)*(d-b)-(b-y)*(c-a)>.008
 })
}
function sheet(w,h){
 const a=document.createElement('canvas');a.width=Math.max(1,Math.round(w));a.height=Math.max(1,Math.round(h))
 return a
}
async function load(file,limit){
 const im=await createImageBitmap(file,{imageOrientation:'from-image'})
 const s=Math.min(1,limit/Math.max(im.width,im.height)),c=sheet(im.width*s,im.height*s),g=c.getContext('2d',{willReadFrequently:true})
 g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);im.close();return c
}
const grey=(d,i)=>(d[i]*77+d[i+1]*150+d[i+2]*29)>>8

// Robustly fit long paper edges. Near-white background objects can touch the
// page, so a connected bright region alone is not reliable.
function edgeQuad(c){
 const W=c.width,H=c.height,rgba=c.getContext('2d').getImageData(0,0,W,H).data
 const gray=new Uint8Array(W*H)
 for(let i=0;i<gray.length;i++)gray[i]=grey(rgba,4*i)
 function line(vertical,far){
  const n=vertical?H:W,m=vertical?W:H,sign=far?-1:1,pts=[]
  const at=(x,y)=>gray[vertical?x*W+y:y*W+x]
  for(let i=0;i<n;i++){
   for(let j=2;j<m*.48;j++){
    const v=far?m-1-j:j
    const a=at(i,v+2*sign),b=at(i,v-2*sign)
    if(a>=135&&a-b>32&&at(i,v+4*sign)>125&&at(i,v+7*sign)>115){
     let top=-1,p=v
     for(let k=-2;k<=2;k++){
      const y=v+k*sign,delta=at(i,y+sign)-at(i,y-sign)
      if(delta>top){p=y;top=delta}
     }
     pts.push([i,p]);break
    }
   }
  }
  let best=0,A,B,inds=[]
  for(let i=0;i<pts.length;i+=4)for(let j=i+1;j<pts.length;j+=5){
   const [x,y]=pts[i],[u,v]=pts[j]
   if(u-x<n*.2)continue
   const a=(v-y)/(u-x),b=y-a*x
   if(Math.abs(a)>.8)continue
   let score=0
   for(let [s,t] of pts)score+=Math.max(0,1-Math.abs(a*s+b-t)/3)
   if(score>best){A=a;B=b;best=score}
  }
  if(best<n*.22)return null
  inds=pts.filter(([x,y])=>Math.abs(A*x+B-y)<3)
  let sx=0,sy=0,sxx=0,sxy=0
  for(const [x,y] of inds){sx+=x;sy+=y;sxx+=x*x;sxy+=x*y}
  const N=inds.length,a=(sxy*N-sx*sy)/(sxx*N-sx*sx),b=(sy-a*sx)/N
  return {a,b:b+sign*.9,score:best/n,lo:inds[0][0],hi:inds.at(-1)[0]}
 }
 let left=line(true,false),right=line(true,true),top=line(false,false),bottom=line(false,true)
 if(!left||!right||!bottom||Math.min(left.score,right.score,bottom.score)<.35)return null
 function point(side,edge){let y=(edge.a*side.b+edge.b)/(1-edge.a*side.a);return [clamp((side.a*y+side.b)/(W-1)),clamp(y/(H-1))]}
 let uncertain=false
 if(!top||top.score<.39||Math.abs(top.a-bottom.a)>.2&&top.score<.55){
  // One long edge may be curled or obstructed. Estimate it using the
  // visible ends of both sides and the slope of the opposite edge.
  const t=Math.min(left.lo-bottom.a*left.b,right.lo-bottom.a*right.b)
  top={a:bottom.a,b:Math.max(0,t+1.2)}
  uncertain=true
 }
 const q=[point(left,top),point(right,top),point(right,bottom),point(left,bottom)]
 if(!valid(q)||q[3][1]-q[0][1]<.27||q[1][0]-q[0][0]<.27)return null
 return {q,uncertain}
}
// Trace a continuous header rule using a smooth path. Only strong, wide
// lines with a clear arch qualify. Reduce displacement towards the footer.
function curvature(c){
 const w=480,h=Math.round(c.height*w/c.width)
 if(h>1150||h<320)return null
 const mini=sheet(w,h),g=mini.getContext('2d',{willReadFrequently:true});g.drawImage(c,0,0,w,h)
 const d=g.getImageData(0,0,w,h).data,l=(x,y)=>grey(d,4*(y*w+x))
 const a=Math.floor(w*.11),b=w-a,lo=Math.floor(h*.045),hi=Math.floor(h*.235),back=new Int16Array(w*hi)
 let score=new Float32Array(hi)
 for(let x=a;x<b;x++){
  const next=new Float32Array(hi)
  for(let y=lo;y<hi;y++){
   let best=score[y],v=y
   if(y>lo&&score[y-1]-18>best){v=y-1;best=score[v]-18}
   if(y+1<hi&&score[y+1]-18>best){v=y+1;best=score[v]-18}
   const ink=Math.min(l(x,y-3),l(x,y+3))-l(x,y)
   next[y]=best+clamp(ink,0,130);back[x*hi+y]=v
  }
  score=next
 }
 let y=score.indexOf(Math.max(...score)),row=[],count=0
 if(score[y]<48*(b-a))return null
 for(let x=b-1;x>=a;x--){
  row[x]=y
  if(Math.min(l(x,y-3),l(x,y+3))-l(x,y)>34)count++
  y=back[x*hi+y]
 }
 if(count<(b-a)*.86)return null
 // Follow both ends beyond the central high-confidence interval.
 // Estimate the sub-pixel center of the rule, not the darkest single pixel.
 let left=a,right=b-1
 for(const dir of [-1,1]){
  let last=dir<0?a:b-1
  while(last+dir>w*.04&&last+dir<w*.96){
   const x=last+dir
   let best=-1,center
   for(let y=row[last]-1;y<=row[last]+1;y++){
    const v=Math.min(l(x,y-3),l(x,y+3))-l(x,y)
    if(v>best){best=v;center=y}
   }
   if(best<24)break
   last=x;row[x]=center
  }
  if(dir===-1)left=last;else right=last
 }
 for(let x=left;x<=right;x++){
  let s=0,m=0
  for(let j=-2;j<=2;j++){
   const v=Math.max(0,192-l(x,row[x]+j));m+=v;s+=v*j
  }
  if(m)row[x]+=s/m
 }
 const smooth=[]
 for(let x=0;x<w;x++){
  let total=0
  for(let j=-5;j<=5;j++)total+=row[clamp(x+j,left,right)]
  smooth.push(total/11)
 }
 const floor=(smooth[a]+smooth[b-1])/2,mid=smooth[w/2],offset=mid-floor
 if(offset<.008*h||offset>.075*h||Math.abs(smooth[a]-smooth[b-1])>.04*h)return null
 const shifts=smooth.map((v,x)=>(v-floor)/h)
 return {shifts,base:floor/h}
}


// Tighten an estimated quad only when a dark strip continues from the
// image border into a clean paper margin. Do not chase isolated text.
function insetPaper(c,q,uncertain){
 const src=c,w=src.width,h=src.height,d=src.getContext('2d').getImageData(0,0,w,h).data
 function edge(vertical,end,limit){
  const span=vertical?h:w,depth=vertical?w:h
  let start=false,clear=0,last=0
  for(let j=0;j<limit*depth;j++){
   let dark=0,weak=0
   const k=end?depth-1-j:j
   for(let i=Math.floor(span*.02);i<span*.98;i++){
    const l=grey(d,(vertical?i*w+k:k*w+i)*4)
    if(l<135)dark++
    if(l<181)weak++
   }
   if(j<3&&dark>span*.045)start=true
   if(start){
    if(dark>span*.007||weak>span*.03){last=j+1;clear=0}
    else if(++clear===3)return (last+1.3)/depth
   }
  }
  return start&&limit<.04?Math.min(last+1,depth*.016)/depth:0
 }
 let l=edge(true,false,.024),r=edge(true,true,.024),b=edge(false,true,.025),t=edge(false,false,uncertain ? .088 : .027)
 // One frame corner may be missing. Check only the extreme border,
 // then advance through the clean strip if it has no visible ink.
 if(uncertain&&t>.01){
  const y0=Math.round(h*t),y1=Math.round(h*(t+.015))
  let blank=true
  for(let j=y0;j<y1;j++)for(let i=Math.floor(.013*w);i<.987*w;i++){
   if(grey(d,(j*w+i)*4)<167)blank=false
  }
  if(blank)t+=.015
  for(const right of [false,true]){
   let strip=0
   for(let i=0;i<w*.008;i++){
    let hits=0
    for(let j=y0;j<h*.25;j++)if(grey(d,(j*w+(right?w-1-i:i))*4)<150)hits++
    if(hits<h*.008)break
    strip=i+1
   }
   if(right)r=Math.max(r,strip/w);else l=Math.max(l,strip/w)
  }
 }
 function point(x,y){
  return [0,1].map(i=>((1-x)*q[0][i]+x*q[1][i])*(1-y)+((1-x)*q[3][i]+x*q[2][i])*y)
 }
 const tight=[point(l,t),point(1-r,t),point(1-r,1-b),point(l,1-b)]
 return valid(tight)?tight:q
}

function detect(c){
 const {width:w,height:h}=c,d=c.getContext('2d').getImageData(0,0,w,h).data,N=w*h
 const l=new Uint8Array(N),hist=new Int32Array(256),edge=[],queue=new Int32Array(N)
 for(let i=0;i<N;i++){
  l[i]=grey(d,i*4);hist[l[i]]++
  if(i<w||i>=N-w||i%w===0||i%w===w-1)edge.push(l[i])
 }
 edge.sort((a,b)=>a-b)
 let bg=edge[edge.length>>1],high=255,count=0
 while(high>0&&(count+=hist[high])<N*.14)high--
 if(high-bg<17)return null
 let best,score=0
 for(let t of [.42,.64,.28]){
  const min=bg+(high-bg)*t,mask=l.map(x=>+(x>=min))
  for(let i=0;i<N;i++){
   if(!mask[i])continue
   let n=1;queue[0]=i;mask[i]=0
   const ex=[-Infinity,-Infinity,-Infinity,-Infinity],q=[]
   function add(j){if(mask[j]){mask[j]=0;queue[n++]=j}}
   for(let b=0;b<n;b++){
    const k=queue[b],x=k%w,y=(k-x)/w
    if(x)add(k-1);if(x<w-1)add(k+1);add(k-w);add(k+w)
    for(let a=0;a<4;a++){
     const v=(a===0||a===3?-x:x)+(a<2?-y:y)
     if(v>ex[a]){ex[a]=v;q[a]=[x/(w-1),y/(h-1)]}
    }
   }
   if(n<N*.16||n>N*.985||!valid(q))continue
   const area=q.reduce((s,[x,y],i)=>s+(x*q[(i+1)%4][1]-y*q[(i+1)%4][0])/2,0)
   if(area<.2||area>.985||n/N<area*.55)continue
   const confidence=n/N*Math.min(1,n/(N*area))
   if(confidence>score){best=q;score=confidence}
  }
 }
 return best?.map(([x,y])=>[clamp((x-.5)*1.012+.5),clamp((y-.5)*1.012+.5)])
}
// Inverse projective mapping, bilinear interpolation on the original photo.
function warp(c,corners,bend){
 const W=c.width,H=c.height,q=corners.map(([x,y])=>[x*(W-1),y*(H-1)])
 const dist=(a,b)=>Math.hypot(q[a][0]-q[b][0],q[a][1]-q[b][1])
 let width=(dist(0,1)+dist(2,3))/2+1,height=(dist(0,3)+dist(1,2))/2+1
 const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q,dx=x1-x2,dy=y1-y2,ex=x3-x2,ey=y3-y2
 const fx=x0-x1+x2-x3,fy=y0-y1+y2-y3,den=dx*ey-ex*dy
 if(!den||width<2||height<2)throw Error('请检查照片或裁切范围')
 const g=(fx*ey-ex*fy)/den,k=(dx*fy-fx*dy)/den,a=x1-x0+g*x1,b=x3-x0+k*x3,e=y1-y0+g*y1,f=y3-y0+k*y3
 // Approximate the metric aspect of a foreshortened rectangle with a
 // centered pinhole camera. Bound the correction when focal length is unknown.
 if(Math.max(Math.abs(g),Math.abs(k))>.08){
  const focal=Math.max(W,H),aspect=Math.hypot(a-g*W/2,e-g*H/2,g*focal)/Math.hypot(b-k*W/2,f-k*H/2,k*focal)
  const correction=clamp(aspect*height/width,.83,1.2)
  if(correction<1)height/=correction
  else width*=correction
 }
 const out=sheet(width,height),w=out.width,h=out.height
 const data=c.getContext('2d').getImageData(0,0,W,H).data,ctx=out.getContext('2d',{willReadFrequently:true}),img=ctx.createImageData(w,h),dest=img.data
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
  const u=x/(w-1),ny=y/(h-1)
  let v=ny
  if(bend?.text){
   const {field,N,rows}=bend.text,xx=u*N,yy=ny*rows,X=Math.min(N-1,xx|0),Y=Math.min(rows-1,yy|0)
   const rx=xx-X,ry=yy-Y
   v=clamp(ny+(field[Y][X]*(1-rx)+field[Y][X+1]*rx)*(1-ry)+(field[Y+1][X]*(1-rx)+field[Y+1][X+1]*rx)*ry)
  }
  if(bend?.shifts){
   const pos=u*(bend.shifts.length-1),ix=pos|0,dy=bend.shifts[ix]+((bend.shifts[ix+1]??bend.shifts[ix])-bend.shifts[ix])*(pos-ix)
   const t=clamp((v-bend.base)/(1-bend.base))
   v=clamp(v+dy*(1-t)**3)
  }
  const inv=1/(g*u+k*v+1),sx=clamp((a*u+b*v+x0)*inv,0,W-1),sy=clamp((e*u+f*v+y0)*inv,0,H-1)
  const X=Math.min(W-2,sx|0),Y=Math.min(H-2,sy|0),p=(Y*W+X)*4,rx=sx-X,ry=sy-Y
  for(let j=0;j<3;j++){
   let t=p+j
   dest[i+j]=((1-rx)*data[t]+rx*data[t+4])*(1-ry)+((1-rx)*data[t+W*4]+rx*data[t+W*4+4])*ry
  }
  dest[i+3]=255
 }
 ctx.putImageData(img,0,0);return out
}
function enhance(c,{mode,strength}){
 if(mode==='original')return c
 const w=c.width,h=c.height,ctx=c.getContext('2d'),im=ctx.getImageData(0,0,w,h),d=im.data
 const step=Math.max(16,Math.round(Math.max(w,h)/22)),nx=Math.ceil(w/step),ny=Math.ceil(h/step),bg=[]
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const hist=new Int32Array(256);let n=0
  for(let j=y*step;j<Math.min(h,(y+1)*step);j++)for(let i=x*step;i<Math.min(w,(x+1)*step);i++){hist[grey(d,(j*w+i)*4)]++;n++}
  let l=255,s=0;while(l>65&&(s+=hist[l])<n*.13)l--
  bg.push(l)
 }
 const level=strength/100
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
  const a=clamp(x/step-.5,0,nx-1),b=clamp(y/step-.5,0,ny-1),u=a|0,v=b|0,dx=a-u,dy=b-v
  const r=v*nx+u,t=r+(v<ny-1?nx:0),z=+(u<nx-1)
  const white=(bg[r]*(1-dx)+bg[r+z]*dx)*(1-dy)+(bg[t]*(1-dx)+bg[t+z]*dx)*dy
  const lum=grey(d,i),gain=1+(262/white-1)*level,contrast=1+.78*level
  if(mode==='mono'){
   d[i]=d[i+1]=d[i+2]=clamp((lum*gain-(155+level*52))*6+128,0,255)
  }else{
   const sat=Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])
   for(let j=i;j<i+3;j++){
    const v=(mode==='gray'?lum:lum+(d[j]-lum)*(sat<22?1-level*.88:1))*gain
    d[j]=(v-192)*contrast+192-(sat>24&&mode==='color'?(d[j]<lum?level*10:0):0)
   }
  }
 }
 ctx.putImageData(im,0,0);return c
}
async function processPage(p,max=2480){
 if(p.pending){
  const q=p.q,bend=analyzePage(await load(p.file,620),q,await load(p.file,1500))
  if(p.q===q){p.bend=bend;p.flatten=!!bend;p.pending=false}
 }
 let c=warp(await load(p.file,max),p.q,p.flatten?p.bend:null)
 if(p.margin&&p.q===p.auto&&(!p.bend||p.flatten)){
  const [[left,top],,[right,bottom]]=p.margin,w=c.width,h=c.height
  const dw=Math.round((right-left)*w),dh=Math.round((bottom-top)*h)
  if(dw<w||dh<h){
   const pad=Math.round(dh*(top>.02 ? .03 : .004)),out=sheet(dw,dh+pad)
   const ctx=out.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,out.width,out.height)
   ctx.drawImage(c,Math.round(left*w),Math.round(top*h),dw,dh,0,pad,dw,dh)
   c=out
  }
 }
 enhance(c,p)
 if(!p.angle)return c
 const d=p.angle%2?sheet(c.height,c.width):sheet(c.width,c.height),g=d.getContext('2d',{willReadFrequently:true})
 g.translate(d.width/2,d.height/2);g.rotate(Math.PI*p.angle/2);g.drawImage(c,-c.width/2,-c.height/2);return d
}
function blob(c,jpg){return new Promise((res,rej)=>c.toBlob(v=>v?res(v):rej(Error('图片过大，请改用 PDF')),jpg?'image/jpeg':'image/png',.94))}
export async function saveAs(filename,produce,notify){
 let handle
 const type=({pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',webp:'image/webp',zip:'application/zip',bmp:'image/bmp',tif:'image/tiff',ico:'image/x-icon'})[filename.split('.').pop()]||'application/octet-stream'
 if(window.showSaveFilePicker){
  try{handle=await window.showSaveFilePicker({suggestedName:filename,excludeAcceptAllOption:true,types:[{description:'保存文件',accept:{[type]:['.'+filename.split('.').pop()]}}]})}
  catch(e){if(e.name==='AbortError'){notify('已取消');return}if(!['SecurityError','NotAllowedError','NotSupportedError'].includes(e.name))throw e}
 }
 const out=await produce()
 if(!out?.size)throw Error('导出失败')
 if(handle){const writer=await handle.createWritable();try{await writer.write(out);await writer.close()}catch(e){await writer.abort().catch(()=>{});throw e}notify('已保存 '+handle.name)}
 else{const a=document.createElement('a');a.href=URL.createObjectURL(out);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);notify('已提交下载，请检查保存目录')}
}
export async function exportPages(list,format,a4,notify){
 const pdf=format==='pdf',jpg=format.endsWith('jpg')
 let doc,combined,offset=0
 if(pdf)doc=await (await import('./scene-B8Jzqwap.js')).PDFDocument.create()
 for(let i=0;i<list.length;i++){
  notify('正在处理第 '+(i+1)+' / '+list.length+' 页')
  const c=await processPage(list[i]),w=c.width,h=c.height
  if(pdf){
   const im=await doc.embedJpg(await (await blob(c,true)).arrayBuffer())
   const [W,H]=a4?(w>h?[841.89,595.276]:[595.276,841.89]):[w*.24,h*.24],s=Math.min(W/w,H/h)
   doc.addPage([W,H]).drawImage(im,{x:(W-w*s)/2,y:(H-h*s)/2,width:w*s,height:h*s})
  }else if(list.length===1)return blob(c,jpg)
  else{
   if(!combined)combined=sheet(1,1)
   const width=Math.max(combined.width,w),height=offset+h
   if(height>32000||width*height>44000000)throw Error('长图过大，请分批保存或选用 PDF')
   const next=sheet(width,height),g=next.getContext('2d');g.fillStyle='white';g.fillRect(0,0,width,height)
   if(offset)g.drawImage(combined,Math.floor((width-combined.width)/2),0)
   g.drawImage(c,Math.floor((width-w)/2),offset)
   combined.width=1;combined=next;offset=height
  }
  c.width=1
 }
 return pdf?new Blob([await doc.save()],{type:'application/pdf'}):blob(combined,jpg)
}

const icon='<svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.6" stroke-linecap="round"><path d="M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M3 12h18M8 8h8M8 16h6"/></svg>'
const css=document.createElement('style')
css.textContent=`
.nav>button.scan-start,.info>.scan-start{border:1px solid #47474d;background:#262629;margin-bottom:16px}
.scan-start:hover,.vp-sc button:hover{background:#3a3a40}
dialog.vp-sc{position:fixed;inset:0;box-sizing:border-box;margin:auto;padding:0;border:1px solid #404045;background:#1c1c1f;color:#f3f3f5;width:min(1430px,98vw);height:96vh;max-width:none;max-height:none;box-shadow:0 16px 90px #0009;border-radius:12px;font:14px "Microsoft YaHei",sans-serif;overflow:auto}
.vp-sc::backdrop{background:#000a}
.vp-sc *{box-sizing:border-box}
.vp-sc [hidden]{display:none!important}
.vp-sc .layout{display:grid;width:100%;height:100%;grid-template-columns:154px minmax(310px,1fr) 232px;grid-template-rows:56px minmax(340px,1fr) 45px}
.vp-sc header,.vp-sc footer,.vp-sc .bar,.vp-sc .line{display:flex;gap:8px;align-items:center}
.vp-sc header,.vp-sc footer{grid-column:1/-1;padding:0 18px}
.vp-sc header{border-bottom:1px solid #39393f;font-size:16px}
.vp-sc header span,.vp-sc footer span{margin-right:auto}
.vp-sc footer{border-top:1px solid #39393f;font-size:12px}
.vp-sc small,.vp-sc footer,.vp-sc .hint{color:#b9b9c3;font-size:12px;line-height:1.65}
.vp-sc button,.vp-sc select{cursor:pointer;display:inline-flex;justify-content:center;align-items:center;gap:6px;height:33px;background:#28282d;border:1px solid #414147;color:inherit;font:inherit;font-size:13px;border-radius:6px;padding:0 10px}
.vp-sc button:disabled{opacity:.36;cursor:default}
.vp-sc .primary,.vp-sc button[aria-pressed=true]{background:#f1f1f4;color:#151517;font-weight:600}
.vp-sc .primary:hover{background:#dcdce0}
.vp-sc .rail,.vp-sc .options{overflow:auto;padding:15px}
.vp-sc .rail{display:flex;flex-direction:column;gap:12px;border-right:1px solid #35353a}
.vp-sc .list{flex:1;min-height:0;overflow:auto}
.vp-sc .list button{background:transparent;width:100%;padding:7px;height:auto;display:flex;flex-direction:column;gap:6px;border-color:transparent;color:#bbbcc4;margin:0 0 8px;font-size:12px}
.vp-sc .list button[aria-pressed=true]{background:#303036;border-color:#e9e9ed;color:#fff}
.vp-sc .list img{max-width:100%;height:94px;object-fit:contain}
.vp-sc .line button{padding:0;flex:1}
.vp-sc .desk{display:grid;grid-template-rows:auto minmax(0,1fr) auto;min-height:0;background:#121214}
.vp-sc .bar{justify-content:center;padding:12px;flex-wrap:wrap}
.vp-sc .table{position:relative;margin:10px 20px;display:grid;place-items:center;min-height:0}
.vp-sc .photo{position:absolute;box-shadow:0 10px 26px #0006;touch-action:none}
.vp-sc .photo canvas,.vp-sc .photo svg{position:absolute;inset:0;width:100%;height:100%}
.vp-sc .handle{position:absolute;transform:translate(-50%,-50%);cursor:move;background:#fafafa;box-shadow:0 1px 7px #0009;border:3px solid #1ab595;border-radius:50%;height:21px;width:21px;min-width:0;touch-action:none;padding:0}
.vp-sc .empty-scan{display:grid;place-items:center;gap:13px;text-align:center}
.vp-sc .empty-scan svg{width:52px;height:52px;color:#b5b5bf}
.vp-sc .empty-scan b{font-size:20px}
.vp-sc .hint{text-align:center;padding:9px 12px 16px}
.vp-sc .options{border-left:1px solid #35353a}
.vp-sc .options>*{display:block;margin:0 0 10px;width:100%}
.vp-sc .options b{margin-bottom:14px}
.vp-sc .options input{accent-color:#ededf0}
.vp-sc .options .line{display:flex;justify-content:space-between;font-size:12px}
.vp-sc .options hr{border:0;border-top:1px solid #3b3b3e;margin:18px 0}
.vp-sc .options .primary{height:38px}
.vp-sc .notice{max-width:68%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vp-sc .prompt{margin:auto;border-radius:10px;background:#232326;color:white;padding:22px;box-shadow:0 6px 60px black;border:1px solid #525258}
.vp-sc .prompt::backdrop{background:#0009}
@media(max-width:970px),(max-height:650px){.vp-sc .layout{grid-template-columns:125px minmax(290px,1fr) 204px;grid-template-rows:48px minmax(310px,1fr) 35px}.vp-sc .rail,.vp-sc .options{padding:10px}.vp-sc .bar{gap:4px;padding:6px}.vp-sc .bar button{padding:0 6px}.vp-sc .options>*{margin-bottom:7px}.vp-sc .options hr{margin:10px 0}}
`
document.head.append(css)

// Use pointer capture instead of HTML drag events. WebView2 delegates file
// drops to the host, so internal reordering must never start a file drag.
const sortStyle=document.createElement('style')
sortStyle.textContent=`
.vp-sc .list{overscroll-behavior:contain;overflow-x:hidden;scrollbar-width:thin;scroll-padding:5px}
.vp-sc .list button{cursor:grab;user-select:none;touch-action:none;position:relative}
.vp-sc .list button:hover{background:#29292d;border-color:#595961}
.vp-sc .list img{pointer-events:none;-webkit-user-drag:none}
.vp-sc .list button.held{opacity:.28}
.vp-sc .list button.before:before,.vp-sc .list button.after:after{content:"";position:absolute;height:3px;background:#6bddc5;left:0;right:0;border-radius:3px;box-shadow:0 0 7px #6bddc540}
.vp-sc .list button.before:before{top:0}
.vp-sc .list button.after:after{bottom:0}
.vp-sc .drag-copy{position:fixed;display:grid;place-items:center;gap:5px;z-index:8;pointer-events:none;color:#fff;background:#343439f7;border:1px solid #d9d9e0;box-shadow:0 8px 26px #000a;border-radius:8px;padding:7px;width:92px;transform:rotate(-3deg);font-size:12px}
.vp-sc .drag-copy img{height:72px;max-width:100%;object-fit:contain}
.vp-sc .sort-help{font-size:12px;color:#afafb8;text-align:center;line-height:1.4}
.vp-sc #paste{padding:0 12px;gap:9px}
.vp-sc #paste kbd{font:12px "Segoe UI",sans-serif;color:#c9c9d2;border-left:1px solid #54545b;padding-left:9px}
.vp-sc header small{margin-right:9px}
.vp-sc .rail>button,.vp-sc .rail>.line,.vp-sc .rail>.sort-help{flex-shrink:0}
`
document.head.append(sortStyle)
function pageSorter(win,list,select,move,note){
 let drag=null,frame=0,skipClick=false
 list.ondragstart=e=>e.preventDefault()
 list.onpointerdown=e=>{
  const b=e.target.closest('button')
  if(!b||b.disabled||e.button!==0||!e.isPrimary||drag)return
  skipClick=false
  const i=Array.prototype.indexOf.call(list.children,b)
  drag={from:i,b,id:e.pointerId,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,slot:null}
  b.setPointerCapture(e.pointerId)
 }
 function update(){
  const d=drag,r=list.getBoundingClientRect()
  d.ghost.style.left=Math.min(innerWidth-104,d.x+13)+'px'
  d.ghost.style.top=Math.max(6,Math.min(innerHeight-120,d.y-56))+'px'
  if(d.x<r.left-32||d.x>r.right+68||d.y<r.top-55||d.y>r.bottom+55){
   d.slot=null;d.marker?.classList.remove('before','after');return
  }
  const center=Math.min(r.bottom,Math.max(r.top,d.y))
  let k=list.children.length
  if(center<=r.top+4&&list.scrollTop===0)k=0
  else for(let i=0;i<list.children.length;i++){
   const rect=list.children[i].getBoundingClientRect()
   if(center<rect.top+rect.height*(i>d.from ? .43 : .57)){k=i;break}
  }
  if(d.slot===k)return
  d.marker?.classList.remove('before','after');d.slot=k
  const last=k===list.children.length
  d.marker=list.children[last?k-1:k];d.marker.classList.add(last?'after':'before')
  const to=k>d.from?k-1:k
  note('第 '+(d.from+1)+' 页 → 第 '+(to+1)+' 页　·　松开移动，Esc 取消')
 }
 function scroll(){
  if(!drag?.ghost)return
  const r=list.getBoundingClientRect(),y=drag.y,old=list.scrollTop
  if(drag.slot!==null){
   if(y<r.top+34)list.scrollTop-=Math.min(17,(r.top+34-y)*.39)
   else if(y>r.bottom-34)list.scrollTop+=Math.min(17,(y-r.bottom+34)*.39)
  }
  if(old!==list.scrollTop)update()
  frame=requestAnimationFrame(scroll)
 }
 list.onpointermove=e=>{
  const d=drag
  if(!d||d.id!==e.pointerId||list.children.length<2)return
  d.x=e.clientX;d.y=e.clientY
  if(!d.ghost){
   if(Math.hypot(d.x-d.startX,d.y-d.startY)<6)return
   d.b.classList.add('held');d.ghost=document.createElement('div')
   d.ghost.className='drag-copy';d.ghost.setAttribute('aria-hidden','true')
   d.ghost.append(d.b.querySelector('img').cloneNode(),'第 '+(d.from+1)+' 页')
   win.append(d.ghost);frame=requestAnimationFrame(scroll)
  }
  update()
 }
 function end(commit){
  const d=drag;if(!d)return
  drag=null;cancelAnimationFrame(frame)
  if(d.b.hasPointerCapture(d.id))d.b.releasePointerCapture(d.id)
  if(!d.ghost)return
  skipClick=true
  d.ghost.remove();d.b.classList.remove('held');d.marker?.classList.remove('before','after')
  if(!commit||d.slot===null){note('已取消移动');return}
  move(d.from,d.slot>d.from?d.slot-1:d.slot)
 }
 list.onpointerup=e=>{if(drag?.id===e.pointerId)end(true)}
 list.onpointercancel=list.onlostpointercapture=e=>{if(drag?.id===e.pointerId)end(false)}
 list.onclick=e=>{
  const b=e.target.closest('button')
  if(!b||b.disabled||skipClick&&e.detail)return
  select(Array.prototype.indexOf.call(list.children,b))
 }
 const cancel=()=>end(false)
 window.addEventListener('blur',cancel)
 return {active:()=>!!drag?.ghost,cancel,dispose(){cancel();window.removeEventListener('blur',cancel)}}
}

// Only listen while the scan dialog is open. Prefer the user-initiated paste
// event, with a single asynchronous clipboard read if the host omits it.
function scanClipboard(win,button,append,note){
 let timer,epoch=0,closed=false
 const active=()=>!closed&&win.open&&!win.querySelector('.prompt')?.open
 const supported=f=>f&&(f.type.startsWith('image/')||/\.(png|jpeg|jpg|webp|gif|bmp|avif)$/i.test(f.name))
 const empty='剪贴板里没有可用的图片，请先复制图片或截图。'
 async function read(){
  if(!active())return
  clearTimeout(timer)
  const id=++epoch
  try{
   const items=await navigator.clipboard.read(),files=[]
   for(const item of items){
    const type=item.types.find(t=>t==='image/png')||item.types.find(t=>t.startsWith('image/'))
    if(!type)continue
    const blob=await item.getType(type)
    files.push(new File([blob],'剪贴板图片 '+(files.length+1)+'.'+type.split('/')[1],{type}))
   }
   if(!active()||epoch!==id)return
   if(files.length)append(files);else note(empty)
  }catch{
   if(active()&&epoch===id)note('未能读取剪贴板，请复制图片后在此窗口按 Ctrl + V。')
  }
 }
 function key(e){
  if(!active()||!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey||e.key.toLowerCase()!=='v')return
  e.stopPropagation()
  if(e.repeat){e.preventDefault();return}
  clearTimeout(timer);timer=setTimeout(read,180)
 }
 function paste(e){
  if(!active())return
  e.preventDefault();e.stopPropagation();clearTimeout(timer);epoch++
  const data=e.clipboardData
  let files=Array.from(data?.files||[]).filter(supported)
  if(!files.length)files=Array.from(data?.items||[]).filter(t=>t.kind==='file').map(t=>t.getAsFile()).filter(supported)
  if(files.length)append(files)
  else if(!data?.types.length||data.types.includes('Files'))read()
  else note(empty)
 }
 button.onclick=read
 document.addEventListener('keydown',key,true)
 document.addEventListener('paste',paste,true)
 return ()=>{closed=true;epoch++;clearTimeout(timer);document.removeEventListener('keydown',key,true);document.removeEventListener('paste',paste,true)}
}

let current
const supported=f=>/^(JPE?G|PNG|BMP|WEBP|GIF|AVIF)$/i.test(f.kind)
function button(f,caption,click){return f.jsxs('button',{className:'scan-start',title:caption,'aria-label':caption,onClick:click,children:[f.jsx('span',{style:{display:'flex'},dangerouslySetInnerHTML:{__html:icon}}),caption]})}
export function vpScanButton(f){return button(f,'合同扫描',()=>openScan())}
async function library(file,invoke){return new File([await invoke('picture',{id:file.id,small:false,large:false})],file.name)}
export function vpPhoto(f,file,invoke){return supported(file)?button(f,'用于合同扫描',()=>openScan().add([()=>library(file,invoke)])):null}
export function vpDrop(api,invoke){
 if(!current)return false
 const dest=current
 ;(async()=>{
  const r=await api.scan('drop','all')
  if(!r?.first)throw Error('请拖入图片文件')
  let items=[]
  for(let page=0;;page++){
   const a=await api.search({scope:'selection',text:'',kind:'',sort:'',page});items=items.concat(a.files)
   if(!a.files.length||items.length>=a.total)break
  }
  await dest.add(items.filter(supported).map(f=>()=>library(f,invoke)))
 })().catch(e=>dest.note(String(e)))
 return true
}
export function openScan(){
 if(current)return current
 const win=document.createElement('dialog');win.className='vp-sc'
 win.innerHTML=`<div class="layout"><header>${icon}<b>合同扫描</b><span></span><button id="paste" title="从剪贴板添加图片">粘贴图片<kbd>Ctrl + V</kbd></button><button id="exit" title="关闭">关闭　×</button></header>
 <div class="rail"><b id="count">页面</b><button id="add">＋ 添加照片</button><input hidden type="file" multiple accept="image/jpeg,image/png,image/webp,image/bmp,image/avif" id="files"><div class="sort-help" hidden>拖动缩略图排序</div><div class="list" aria-label="扫描页面"></div><div class="line"><button id="up" title="上移">↑</button><button id="down" title="下移">↓</button><button id="del" title="移除本页">移除</button></div></div>
 <div class="desk"><div class="bar"><button id="view">扫描预览</button><button id="crop">调整四角</button><button id="auto">识别纸边</button><button id="full">保留整图</button><button id="turn">↻ 旋转</button></div>
 <div class="table"><div class="empty-scan">${icon}<b>拖入合同照片</b><small>可多选，或按 Ctrl + V 粘贴</small><button class="primary" id="pick">选择照片</button></div><div class="photo" hidden></div></div><div class="hint"></div></div>
 <div class="options"><b>文档增强</b><select id="mode" aria-label="增强模式"><option value="color">彩色增强 · 保留印章</option><option value="gray">灰度增强</option><option value="mono">黑白文档</option><option value="original">原色 · 仅校正透视</option></select><div class="line">增强强度<span id="percent">75%</span></div><input type="range" min="0" max="100" value="75" id="power" aria-label="强度"><label id="flatline" hidden><input id="flat" type="checkbox"> 纸面展平</label><button id="all">将增强设置应用到全部</button><small>签章建议用彩色增强。</small>
 <hr><b>保存扫描件</b><select id="format" aria-label="格式"><option value="pdf">PDF · 全部页面</option><option value="jpg">JPG · 当前页</option><option value="png">PNG · 当前页</option><option value="longjpg">JPG · 拼接长图</option><option value="longpng">PNG · 拼接长图</option></select><select id="paper" aria-label="纸张"><option value="a4">A4 · 等比适应</option><option value="source">按图像比例 · 300 dpi</option></select><button class="primary" id="export">导出 PDF</button><small id="tips">按左侧顺序合并。</small></div>
 <footer><span class="notice" role="status"></span><small id="page"></small></footer></div>
 <dialog class="prompt"><b>关闭并清空扫描列表？</b><div class="line"><button id="back">继续编辑</button><button id="leave" class="primary">确认关闭</button></div></dialog>`
 document.body.append(win);win.showModal()
 const $=q=>win.querySelector(q),box=$('.photo'),table=$('.table'),pages=[]
 let ix=0,edit=false,serial=0,busy=false,delay
 const selected=()=>pages[ix],note=s=>{$('.notice').textContent=s;$('.notice').title=s}
 function fit(){
  const c=box.querySelector('canvas')
  if(!c)return
  const s=Math.min(table.clientWidth/c.width,table.clientHeight/c.height)
  box.style.width=c.width*s+'px';box.style.height=c.height*s+'px'
 }
 const observer=new ResizeObserver(fit);observer.observe(table)
 function handles(p){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 1 1');svg.setAttribute('preserveAspectRatio','none')
  svg.innerHTML='<polygon stroke="#19c7a4" fill="#00cda912" stroke-width="2" vector-effect="non-scaling-stroke"/>'
  box.append(svg)
  const paint=()=>{svg.firstChild.setAttribute('points',p.q.map(a=>a.join(',')).join(' '))}
  paint()
  p.q.forEach(([x,y],i)=>{
   const b=document.createElement('button');b.className='handle';b.title=['左上角','右上角','右下角','左下角'][i]
   function at(x,y){b.style.left=x*100+'%';b.style.top=y*100+'%'}
   at(x,y);box.append(b)
   b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);e.preventDefault()}
   b.onpointermove=e=>{
    if(!b.hasPointerCapture(e.pointerId))return
    const r=box.getBoundingClientRect(),v=[clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height)]
    const q=p.q.slice();q[i]=v
    if(valid(q)){p.q=q;p.status='手动校正';p.bend=null;p.flatten=false;p.pending=true;buttons();paint();at(...v)}
   }
  })
 }

 async function preview(){
  const token=++serial,p=selected()
  $('.empty-scan').hidden=!!p;box.hidden=!p
  $('#view').setAttribute('aria-pressed',!edit);$('#crop').setAttribute('aria-pressed',edit)
  if(!p){box.replaceChildren();$('.hint').textContent='';return}
  try{
   if(!edit&&p.pending){
    const q=p.q,small=await load(p.file,620),detail=await load(p.file,1500)
    if(token!==serial||p.q!==q)return
    p.bend=analyzePage(small,q,detail);p.flatten=!!p.bend;p.pending=false;buttons()
   }
   const c=edit?await load(p.file,1400):await processPage(p,1450)
   if(serial!==token||!win.isConnected)return
   box.replaceChildren(c);fit()
   if(edit)handles(p)
   $('.hint').textContent=edit?'拖动四角，点击「扫描预览」校正':p.status+(p.flatten?(p.bend?.text?' · 已按 '+p.bend.text.count+' 行正文展平':' · 已校正页眉'):'')+'　·　'+p.angle*90+'°'
  }catch(e){if(serial===token){box.replaceChildren();note(e.message)}}
 }
 function buttons(){
  const p=selected()
  for(const el of win.querySelectorAll('.layout button,.layout select,.layout input'))el.disabled=busy||(!p&&!['exit','pick','files','add','paste'].includes(el.id))
  $('#up').disabled=busy||ix===0;$('#down').disabled=busy||ix>=pages.length-1
  $('#all').disabled=busy||pages.length<2
  $('#flatline').hidden=!p?.bend
  $('#flat').checked=!!p?.flatten
  $('#power').disabled=busy||!p||p?.mode==='original'
  const format=$('#format').value
  $('#paper').hidden=format!=='pdf'
  $('#export').textContent='导出 '+format.replace('long','').toUpperCase()
  $('#tips').textContent=format==='pdf'?'按左侧顺序合并。':format.startsWith('long')?'按左侧顺序纵向拼接，过长时请选 PDF。':'只保存当前选中的页面。'
 }
 function update(){
  const p=selected();clearTimeout(delay)
  $('#count').textContent='页面　'+pages.length
  $('#page').textContent=p?'第 '+(ix+1)+' / '+pages.length+' 页':''
  $('#mode').value=p?.mode||'color';$('#power').value=p?.strength??75;$('#percent').textContent=$('#power').value+'%'
  $('.sort-help').hidden=pages.length<2
  const list=$('.list');list.replaceChildren()
  pages.forEach((v,i)=>{
   const b=document.createElement('button'),img=new Image();img.src=v.thumb;img.draggable=false;b.title=v.file.name+' · 拖动排序';b.setAttribute('aria-label','第 '+(i+1)+' 页，'+v.file.name)
   b.append(img,'第 '+(i+1)+' 页');b.setAttribute('aria-pressed',i===ix)
   list.append(b)
  })
  list.children[ix]?.scrollIntoView({block:'nearest'});buttons();preview()
 }
 function select(i){if(i<0||busy)return;ix=i;edit=false;note(selected().file.name);update()}
 function reorder(from,to){
  if(busy||to<0||to>=pages.length)return
  if(from===to){select(from);return}
  const [moved]=pages.splice(from,1)
  pages.splice(to,0,moved);ix=to;edit=false
  note('已将第 '+(from+1)+' 页移到第 '+(to+1)+' 页');update()
 }
 const sorter=pageSorter(win,$('.list'),select,reorder,note)
 const queue=[]
 const detach=scanClipboard(win,$('#paste'),files=>add(files,true),note)
 async function add(files,pasted=false){
  if(!win.open)return
  if(busy){queue.push([files,pasted]);note('已加入等待列表');return}
  sorter.cancel()
  busy=true;buttons();const start=pages.length;let bad=0
  try{
   for(const item of files){
    note('正在识别纸边 · '+(pages.length+1))
    try{
     const file=typeof item==='function'?await item():item
     const c=await load(file,620),edges=edgeQuad(c),rough=edges?.q||detect(c)
     const q=rough||whole()
     const bend=analyzePage(c,q,await load(file,1500))
     const margin=rough?insetPaper(warp(c,q,bend),whole(),edges?.uncertain):null
     const hint=rough?(edges?.uncertain?'已推算纸边，请核对':'已识别纸边'):'纸边不明显，已保留整图，可调整四角'
     if(Math.min(c.width,c.height)<12)throw Error()
     const thumb=sheet(c.width*.35,c.height*.35);thumb.getContext('2d').drawImage(c,0,0,thumb.width,thumb.height)
     pages.push({file,q,auto:q,status:hint,hint,bend,initialBend:bend,margin,flatten:!!bend,angle:0,mode:'color',strength:75,thumb:thumb.toDataURL('image/jpeg',.77)})
    }catch{bad++}
   }
   if(pages.length>start){ix=start;edit=false}
   note((pasted?'已粘贴 ':'本次添加 ')+(pages.length-start)+' 页'+(bad?' · '+bad+' 个文件无法解码':''))
  }finally{busy=false;update();if(queue.length)add(...queue.shift())}
 }
 function close(){detach();sorter.dispose();queue.length=0;serial++;clearTimeout(delay);observer.disconnect();win.close();win.remove();pages.length=0;current=null}
 $('#exit').onclick=()=>pages.length?$('.prompt').showModal():close()
 $('#back').onclick=()=>$('.prompt').close();$('#leave').onclick=close
 win.oncancel=e=>{e.preventDefault();if(!busy)$('#exit').click()}
 win.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'&&sorter.active()){e.preventDefault();sorter.cancel()}}
 win.ondragover=e=>e.preventDefault()
 win.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length)add([...e.dataTransfer.files])}
 
 $('#pick').onclick=$('#add').onclick=()=>$('#files').click()
 $('#files').onchange=e=>{add([...e.target.files]);e.target.value=''}
 $('#del').onclick=()=>{pages.splice(ix,1);ix=Math.max(0,Math.min(ix,pages.length-1));edit=false;note('已移除本页');update()}
 function move(n){reorder(ix,ix+n)}
 $('#up').onclick=()=>move(-1);$('#down').onclick=()=>move(1)
 $('#view').onclick=()=>{edit=false;preview()};$('#crop').onclick=()=>{edit=true;preview()}
 $('#turn').onclick=()=>{edit=false;const p=selected();p.angle=(p.angle+1)%4;preview()}
 $('#auto').onclick=()=>{const p=selected();p.q=p.auto;p.pending=false;p.bend=p.initialBend;p.status=p.hint;p.flatten=!!p.bend;edit=false;buttons();preview()}
 $('#full').onclick=()=>{selected().q=whole();selected().pending=false;selected().bend=null;selected().status='保留整图';selected().flatten=false;buttons();edit=false;preview()}
 $('#flat').onchange=e=>{selected().flatten=e.target.checked;edit=false;preview()}
 $('#mode').onchange=e=>{selected().mode=e.target.value;edit=false;buttons();preview()}
 $('#power').oninput=e=>{selected().strength=+e.target.value;$('#percent').textContent=e.target.value+'%';edit=false;clearTimeout(delay);delay=setTimeout(preview,95)}
 $('#all').onclick=()=>{for(const p of pages){p.mode=selected().mode;p.strength=selected().strength}note('已应用到 '+pages.length+' 页')}
 $('#format').onchange=buttons
 $('#export').onclick=async()=>{
  busy=true;buttons()
  const fmt=$('#format').value,list=fmt==='pdf'||fmt.startsWith('long')?pages:[selected()]
  const filename='合同扫描_'+Date.now()+'.'+fmt.replace('long','')
  try{await saveAs(filename,()=>exportPages(list,fmt,$('#paper').value==='a4',note),note)}
  catch(e){note('无法保存 · '+e.message)}
  finally{busy=false;buttons();if(queue.length)add(...queue.shift())}
 }
 update();return current={add,note}
}
