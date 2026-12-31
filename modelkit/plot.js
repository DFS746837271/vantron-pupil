export async function plot(ext,{render,bytes,decode,note}){
 const a=await bytes('source',12*1048576)
 const runs=[]
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,count=0,desc='路径示意 · 仅供核对轮廓',color='#303849',down=false,x=0,y=0,relative=false,unit=1
 function run(p,c=color){
  if(p.length<4)return
  if((count+=p.length/2)>1200000||runs.length>60000)throw Error('路径过多')
  for(let i=0;i<p.length;i+=2){
   minX=Math.min(minX,p[i]);minY=Math.min(minY,p[i+1]);maxX=Math.max(maxX,p[i]);maxY=Math.max(maxY,p[i+1])
  }
  runs.push([p,c])
 }
 function move(nx,ny,draw){
  const u=nx==null?x:nx*unit+(relative?x:0),v=ny==null?y:ny*unit+(relative?y:0)
  if(draw)run([x,-y,u,-v])
  x=u;y=v
 }
 const nums=s=>(s.match(/[+-]?(?:\d+(?:\.\d*)?|\.\d+)/g)||[]).map(Number)
 if(['dst','pes','jef','pec','vp3','exp'].includes(ext)){
  if(a.length>4*1048576)throw Error('针迹文件过大')
  const zz=await (await import('zigzag-embroidery')).load(new URL('zigzag.wasm',location.href))
  const d=zz.read(a,ext)
  try{
   const {stats:s}=d.info()
   if(s.stitches>800000)throw Error('针迹过多')
   for(const group of d.stitches())for(const r of group.runs)run(r.points,group.color)
   desc=s.stitches+' 针 · '+s.colors+' 色 · 线色仅供参考'
  }finally{d.free()}
 }else{
  const text=decode(a)
  if(['xxx','pcs','sew','shv'].includes(ext)){
   const v=new DataView(a.buffer)
   unit=0.1;relative=true
   if(ext==='pcs'){
    relative=false;unit=1/6
    for(let i=6+4*v.getUint16(2,true);i+9<=a.length;i+=9){
     const val=k=>(v.getInt32(i+k,true)<<8)>>8
     if(a[i+8]!==1)move(val(1),val(5),!a[i+8])
    }
   }else{
    let i=ext==='xxx'?256:0x1d78
    if(ext==='shv'){
     i=87+a[86];i+=6+Math.ceil(a[i+1]/2)*a[i];i+=17+14*a[i]
    }
    let jump=false
    while(i+2<=a.length){
     const c=a[i],k=a[i+1]
     if(ext==='shv'&&c===128){
      i+=2
      if(k===1){move(v.getInt16(i),v.getInt16(i+2),false);i+=4;jump=true}
      else if(k===2)jump=false
      else if(k!==3)break
     }else if(ext==='xxx'&&(c===125||c===126)){
      move(v.getInt16(i+1,true),v.getInt16(i+3,true),false);i+=5
     }else if(c===(ext==='xxx'?127:128)){
      if(i+4>a.length||k===127||k===16&&ext==='xxx')break
      if(ext==='xxx'?[1,3].includes(k):[2,4,16].includes(k))move(v.getInt8(i+2),v.getInt8(i+3),k===16)
      i+=4
     }else{move(v.getInt8(i),v.getInt8(i+1),!jump);i+=2}
    }
   }
   desc='针迹轮廓 · 忽略线色'
  }else if(['cf2','cff2','ddes'].includes(ext)){
   const scale=/INCH/i.test(text)?25.4:1
   for(const m of text.matchAll(/^L,(.{1,240})$/gmi)){
    const values=m[1].split(',').map(Number)
    if(values.length<5||!values.every(Number.isFinite))continue
    const [x1,y1,x2,y2]=values.slice(-4).map(n=>n*scale)
    run([x1,-y1,x2,-y2],values[values.length-5]===2?'#2675db':'#cc3939')
   }
   desc='直线示意 · 省略圆弧和拼版变换，线型与单位请复核'
  }else if(ext==='plt'||ext==='hpgl'||ext==='plot'){
   unit=1/40
   for(const m of text.toUpperCase().matchAll(/(PU|PD|PA|PR|SP|IN|CI)([^;A-Z]*)/g)){
    const key=m[1],p=nums(m[2])
    if(key==='IN'){down=relative=false;x=y=0;continue}
    if(key==='SP'){color=['#222','#303849','#be3636','#35935e','#3668bb'][p[0]]||'#535561';continue}
    if(key==='CI'){const circle=[];for(let k=0;k<=100;k++)circle.push(x+unit*p[0]*Math.cos(k*Math.PI/50),-y+unit*p[0]*Math.sin(k*Math.PI/50));run(circle);continue}
    if(key==='PU'||key==='PD')down=key==='PD'
    else relative=key==='PR'
    for(let i=0;i+1<p.length;i+=2)move(p[i],p[i+1],down)
   }
   desc='HPGL · 按 40 单位 / mm 估算，仅显示基础路径'
  }else if(['nc','cnc','tap'].includes(ext)){
   let mode=0
   for(const line of text.toUpperCase().split('\n')){
    const p={}
    for(const m of line.replace(/\(.*?\)|;.*/g,'').matchAll(/([GXY])\s*([+-]?(?:\d+\.?\d*|\.\d+))/g)){
     const v=+m[2]
     if(m[1]==='G'){
      if(v>=0&&v<=3)mode=v
      if(v===20||v===21)unit=v===20?25.4:1
      if(v===90||v===91)relative=v===91
     }else p[m[1]]=v
    }
    if(p.X!=null||p.Y!=null)move(p.X,p.Y,mode!==0)
   }
   desc='XY 投影 · 圆弧按端点连线 · 不用于加工'
  }else if(ext.startsWith('lbrn')){
   const doc=new DOMParser().parseFromString(text,'application/xml')
   for(const shape of doc.querySelectorAll('Shape')){
    const matrix=[1,0,0,1,0,0]
    const map=(x,y)=>{
     for(let p=shape;p;p=p.parentElement){
      const t=p.querySelector(':scope > XForm')
      const [a,b,c,d,e,f]=t?nums(t.textContent):matrix
      ;[x,y]=[a*x+c*y+e,b*x+d*y+f]
     }
     return [x,-y]
    }
    const w=+(shape.getAttribute('W')||0)/2,h=+(shape.getAttribute('H')||0)/2
    if(w&&h)run([[-w,-h],[w,-h],[w,h],[-w,h],[-w,-h]].flatMap(v=>map(...v)))
    const points=[]
    for(const v of shape.querySelectorAll(':scope > V'))points.push(...map(+v.getAttribute('vx'),+v.getAttribute('vy')))
    for(const m of (shape.querySelector(':scope > VertList')?.textContent||'').matchAll(/V([+.\deE-]+)\s+([+.\deE-]+)/g))points.push(...map(+m[1],+m[2]))
    run(points)
   }
   desc='激光工程 · 矩形及路径顶点示意，曲线和填充可能省略'
  }else{
   unit=25.4/72
   let sx,sy
   for(const m of text.matchAll(/([+.\d-]+)\s+([+.\d-]+)\s+(moveto|lineto|rmoveto|rlineto)\b|\bclosepath\b/g)){
    if(!m[3]){if(sx!=null)run([x,-y,sx,-sy]);continue}
    relative=m[3][0]==='r'
    move(+m[1],+m[2],m[3].includes('line'))
    if(m[3].includes('move')){sx=x;sy=y}
   }
   desc='PostScript 直线示意 · 忽略变换、文字和图像'
  }
 }
 const w=maxX-minX,h=maxY-minY,scale=1550/Math.max(w,h)
 if(!runs.length||!Number.isFinite(scale))throw Error('未识别基础路径')
 const canvas=document.createElement('canvas')
 canvas.width=Math.ceil(w*scale)+100;canvas.height=Math.ceil(h*scale)+100
 const g=canvas.getContext('2d')
 g.fillStyle='#f7f7f8';g.fillRect(0,0,canvas.width,canvas.height);g.lineWidth=1.6
 for(const [p,c] of runs){
  g.beginPath();g.strokeStyle=c
  for(let i=0;i<p.length;i+=2)g.lineTo(50+(p[i]-minX)*scale,50+(p[i+1]-minY)*scale)
  g.stroke()
 }
 render(canvas);note(desc+'  ·  约 '+w.toFixed(1)+' × '+h.toFixed(1)+' mm')
 return '路径预览'
}
