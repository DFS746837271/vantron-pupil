// Local text-line geometry, inspired by the approach described in Leptonica
// (src/dewarp2.c). Independent implementation. No recognition or replacement of glyphs.
function lineField(c,header){
 const w=c.width,h=c.height,N=32
 if(w<430||h<460||w>h*1.8||h>3*w)return null
 const d=c.getContext('2d').getImageData(0,0,w,h).data
 const y0=Math.round((header?header.base+.016:.048)*h),y1=Math.round(h*.95)
 const stripes=[],rad=Math.round(w*.028)
 // Compute local ink-density profiles, suppressing saturated red seals and colored marks.
 for(let j=0;j<=N;j++){
  const cx=Math.round(j*(w-1)/N),a=Math.max(0,cx-rad),b=Math.min(w,cx+rad),arr=new Float32Array(h)
  for(let y=y0;y<y1;y++){
   let total=0
   for(let x=a;x<b;x++){
    const k=4*(y*w+x),r=d[k],g=d[k+1],v=d[k+2]
    if(Math.max(r,g,v)-Math.min(r,g,v)>45)continue
    total+=clamp((186-grey(d,k))/90)
   }
   arr[y]=total/(b-a)
  }
  stripes.push(arr)
 }
 // Detect the principal line spacing by vertical autocorrelation.
 const min=Math.max(9,Math.round(w*.013)),max=Math.min(Math.round(h*.09),Math.round(w*.074))
 if(max<=min+4)return null
 let score=new Float64Array(max+1)
 for(let k=1;k<=max;k++){
  let s=0
  for(let j=4;j<N-3;j+=2){
   const a=stripes[j]
   for(let y=y0;y<y1-k;y+=2)s+=a[y]*a[y+k]
  }
  score[k]=s/(y1-y0-k)
 }
 let pitch=0,strong=0
 for(let i=min;i<max;i++){
  const v=(score[i]-score[Math.round(i/2)])*Math.pow(min/i,.28)
  if(v>strong&&score[i]>=score[i-1]&&score[i]>=score[i+1]){strong=v;pitch=i}
 }
 if(pitch<min||strong<.0004||strong<score[1]*.055)return null
 // Compute local row centroids around peaks and link through short gaps.
 const runs=[],R=Math.max(2,Math.round(.27*pitch))
 for(let j=2;j<N-1;j++){
  const ink=stripes[j],sm=new Float32Array(h),peaks=[]
  let s=0
  for(let y=y0-R;y<y1;y++){
   s+=(ink[y+R]||0)-(ink[y-R-1]||0)
   if(y>=y0)sm[y]=s/(2*R+1)
  }
  for(let y=y0+R;y<y1-R;y++){
   if(sm[y]<.033||sm[y]<sm[y-1]||sm[y]<=sm[y+1])continue
   let weight=0,offset=0
   for(let dy=-Math.round(.39*pitch);dy<=Math.round(.39*pitch);dy++){
    const a=ink[y+dy]||0
    weight+=a;offset+=dy*a
   }
   if(weight<=0)continue
   const cy=y+offset/weight,last=peaks.at(-1)
   if(last&&cy-last.cy<.58*pitch){if(last.mass>weight)continue;peaks.pop()}
   peaks.push({cy,mass:weight})
  }
  for(const {cy} of peaks){
   let nearest=null,cost=Infinity
   for(let i=runs.length-1;i>=0;i--){
    const r=runs[i],last=r.at(-1),gap=j-last.j
    if(gap<1||gap>3)continue
    const delta=Math.abs(cy-last.y)
    if(delta>pitch*(.22+.10*gap))continue
    const q=delta+.12*pitch*(gap-1)
    if(q<cost){cost=q;nearest=r}
   }
   if(!nearest){nearest=[];runs.push(nearest)}
   nearest.push({j,y:cy})
  }
 }
 const lines=[]
 for(const points of runs){
  if(points.length<15||points[0].j>11||points.at(-1).j<21)continue
  const mid=points.filter(p=>p.j>=10&&p.j<=22)
  if(mid.length<8)continue
  const center=mid.reduce((a,p)=>a+p.y,0)/mid.length
  const samples=[]
  for(let x=0;x<=N;x++){
   let sum=0,weight=0
   const at=clamp(x,points[0].j,points.at(-1).j)
   for(const p of points){
    const k=Math.exp(-.5*((at-p.j)/1.38)**2)
    weight+=k;sum+=k*(p.y-center)
   }
   samples.push(sum/weight)
  }
  if(Math.max(...samples)-Math.min(...samples)>pitch*1.65)continue
  const residual=points.reduce((a,p)=>a+Math.abs(p.y-center-samples[p.j]),0)/points.length
  if(residual>.097*pitch)continue
  lines.push({center,samples})
 }
 lines.sort((a,b)=>a.center-b.center)
 if(lines.length<5||lines.at(-1).center-lines[0].center<.19*h)return null
 // Interpolate across text lines, reducing the effect of outlier rows. Fade
 // outside measured areas so a stamp or an isolated signature cannot pull the page.
 const rows=144,field=[],first=lines[0].center,last=lines.at(-1).center
 let maxShift=0
 for(let k=0;k<=rows;k++){
  const y=h*k/rows,band=lines.filter(l=>Math.abs(l.center-y)<4*pitch),row=[]
  const fade=clamp((y-Math.max(first-2*pitch,y0))/(Math.min(2*pitch,first-y0)||1))*clamp((last+3*pitch-y)/(2.6*pitch))
  for(let j=0;j<=N;j++){
   let avg=0
   for(let step=0;step<2;step++){
    let s=0,m=0
    for(const l of band){
     const v=l.samples[j]
     const k=Math.exp(-.5*((l.center-y)/(1.35*pitch))**2)*(step?1/(1+((v-avg)/(.18*pitch))**2):1)
     m+=k;s+=v*k
    }
    avg=m?s/m:0
   }
   const shift=clamp(avg,-pitch*.82,pitch*.82)*fade/h
   maxShift=Math.max(maxShift,Math.abs(shift))
   const prev=field[k-1]?.[j]||0
   row.push(clamp(shift,prev-.24/rows,prev+.24/rows))
  }
  field.push(row)
 }
 if(maxShift*h<Math.max(1.25,pitch*.085))return null
 return {field,N,rows,count:lines.length}
}
function analyzePage(small,q,detail){
 const header=curvature(warp(small,q))
 const text=lineField(warp(detail,q,header),header)
 if(!text)return header
 return {...header,text}
}
