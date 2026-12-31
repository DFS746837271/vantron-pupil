import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {parse,unzip,readSplat} from './readers.js'
import {extra,native} from './extra.js'
const $=id=>document.getElementById(id),post=s=>window.chrome.webview.postMessage(s)
const fmt=n=>n.toLocaleString('zh-CN',{maximumFractionDigits:4})
for(const id of ['prev','next','locate','close','choose'])$(id).onclick=()=>post(id)
window.addEventListener('keydown',e=>{if(e.key==='Escape')post('close');if(e.key==='Home')$('fit').click()})
function imageCandidates(data){
 const list=[]
 if(data[0]===80&&data[1]===75)try{
  list.push(...Object.values(unzip(data,n=>/(thumb|preview|snapshot|cover).*?\.(png|jpg|jpeg)$/i.test(n))))
 }catch{}
 const v=new DataView(data.buffer)
 for(let i=0;i<Math.min(data.length-32,40*1048576)&&list.length<18;i++){
  if(data[i]===137&&v.getUint32(i)===0x89504e47&&v.getUint32(i+4)===0xd0a1a0a){
   let t=i+8
   while(t+12<=data.length&&t-i<16*1048576){
    const size=v.getUint32(t),end=v.getUint32(t+4)===0x49454e44
    t+=12+size
    if(end&&t<=data.length){list.push(data.subarray(i,t));i=t-1;break}
   }
  }else if(data[i]===255&&data[i+1]===216&&data[i+2]===255){
   for(let j=i+4;j<Math.min(i+12000000,data.length-1);j++)if(data[j]===255&&data[j+1]===217){list.push(data.subarray(i,j+2));i=j+1;break}
  }
 }
 return list
}
async function fallback(a,info){
 for(const bytes of imageCandidates(a)){
  const src=URL.createObjectURL(new Blob([bytes],{type:bytes[0]===137?'image/png':'image/jpeg'}))
  const img=new Image();img.id='picture';img.src=src
  try{await img.decode();if(img.naturalWidth>=100&&img.naturalHeight>=70){
   $('stage').append(img);$('message').hidden=true
   $('source').textContent='内嵌图片';$('status').textContent='静态预览'
   $('hint').textContent='文件中提取的图片可能是缩略图或局部素材，无法旋转或测量。'
   return 'image'
  }}catch{}
  URL.revokeObjectURL(src)
 }
 $('message').textContent='没有可显示的几何或内嵌图片'
 $('hint').textContent=info.missingReader?'需要安装工程解析组件和 Windows 自带的 tar.exe。请运行完整版安装程序，勾选工程解析组件。':'该版本可能需要原软件、外部引用或已保存的网格。可让客户补发 STEP、GLB 或截图。'
 $('status').textContent='仅文件信息'
 return 'info'
}
function sceneFor(object,info){
 const box=new T.Box3().setFromObject(object,true)
 if(box.isEmpty())throw Error('未找到几何')
 const dim=box.getSize(new T.Vector3()),diam=dim.length()
 if(!Number.isFinite(diam)||!diam)throw Error('模型范围无效')
 const mats=new Set(),styles=new Map()
 let tris=0,pts=0,lines=0
 object.traverse(o=>{
  if(!o.geometry)return
  const g=o.geometry,c=g.getAttribute('position')?.count
  if(!c)return
  const n=g.index?.count??c
  if(o.isMesh){
   tris+=Math.floor(n/3)
   if(!g.attributes.normal)g.computeVertexNormals()
   const src=Array.isArray(o.material)?o.material[0]:o.material
   const color=src?.color&&src.color.getHex()!==0xffffff?src.color:0xc8cdd7
   const key=color.isColor?color.getHex():color
   if(!styles.has(key))styles.set(key,new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.74}))
   o.material=styles.get(key);mats.add(o.material)
  }else if(o.isPoints){
   pts+=c;o.material=new T.PointsMaterial({size:pts>100000?1.8:3,sizeAttenuation:false,vertexColors:!!g.attributes.color,color:g.attributes.color?0xffffff:info.light?0x304880:0xbacfff})
  }else if(o.isLine){
   lines+=n;o.material=new T.LineBasicMaterial({color:info.light?0x274279:0xb5c9ff})
  }
 })
 if(!tris&&!pts&&!lines)throw Error('未找到面或点')
 const el=$('stage'),scene=new T.Scene(),cam=new T.PerspectiveCamera(38,1,.0001,500)
 const renderer=new T.WebGLRenderer({antialias:pts<500000})
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));renderer.setClearColor(info.light?0xf4f4f4:0x252629)
 const pivot=new T.Group();pivot.add(object);pivot.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-2/diam);pivot.scale.setScalar(2/diam);scene.add(pivot)
 if(['3dm','gcode','las','laz','e57','fcstd','brep','igs','iges','amf','3ds'].includes(info.ext)){
  const fix=new T.Group();fix.rotation.x=-Math.PI/2;fix.add(pivot);scene.add(fix)
 }
 scene.add(new T.HemisphereLight(0xffffff,0x85879a,1.95))
 const key=new T.DirectionalLight(0xffffff,2.1);key.position.set(3,5,4);scene.add(key)
 const rim=new T.DirectionalLight(0xe6edff,1.1);rim.position.set(-4,1,-3);scene.add(rim)
 const grid=new T.GridHelper(4,24,0x81818a,info.light?0xdadade:0x48494d)
 grid.position.y=new T.Box3().setFromObject(pivot).min.y-.005;grid.visible=false;scene.add(grid)
 el.append(renderer.domElement)
 const ctl=new OrbitControls(cam,renderer.domElement);ctl.minDistance=.003;ctl.maxDistance=120
 const draw=()=>renderer.render(scene,cam)
 ctl.addEventListener('change',draw)
 const resize=()=>{cam.aspect=el.clientWidth/el.clientHeight;cam.updateProjectionMatrix();renderer.setSize(el.clientWidth,el.clientHeight);draw()}
 const observer=new ResizeObserver(resize);observer.observe(el)
 window.addEventListener('pagehide',()=>{
  observer.disconnect();ctl.dispose()
  scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose?.()})
  renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove()
 },{once:true})
 $('fit').onclick=()=>{cam.position.set(...(dim.z<diam*.00001&&Math.abs(pivot.parent.rotation.x)<.1?[0,0,1]:[1,.73,1.42])).setLength(3.4/Math.min(1,cam.aspect));ctl.target.set(0,0,0);ctl.update();draw()}
 $('grid').onclick=()=>{$('grid').classList.toggle('on',grid.visible=!grid.visible);draw()}
 for(const id of ['solid','wire'])$(id).onclick=()=>{for(const m of mats)m.wireframe=id==='wire';$('wire').classList.toggle('on',id==='wire');$('solid').classList.toggle('on',id==='solid');draw()}
 $('solid').hidden=$('wire').hidden=!tris
 document.querySelector('nav').hidden=false
 $('message').hidden=true;$('details').hidden=false
 $('dims').textContent=dim.toArray().map(fmt).join(' × ')+(info.unit?' '+info.unit:'')
 $('unit').textContent='X × Y × Z · '+(info.unit?'当前几何包围盒':'模型坐标，单位未确认')
 $('stats').textContent=[tris?fmt(tris)+' 个三角面':'',pts?fmt(pts)+' 个采样点':'',lines?fmt(lines)+' 个线顶点':''].filter(Boolean).join(' · ')
 $('guide').textContent='左键旋转　·　右键平移　·　滚轮缩放　·　Home 复位'
 $('hint').textContent=info.note||'仅显示可读取的几何，材质与原工程可能不同。'
 $('status').textContent=pts&&!tris?'点云预览':tris?'三维预览':'线条预览'
 $('source').textContent=info.reader||$('status').textContent
 resize();$('fit').click()
 try{
  const thumb=document.createElement('canvas'),r=cam.aspect
  thumb.width=Math.round(Math.min(230,230*r));thumb.height=Math.round(thumb.width/r)
  thumb.getContext('2d').drawImage(renderer.domElement,0,0,thumb.width,thumb.height)
  post('art:'+thumb.toDataURL('image/jpeg',.84).split(',')[1])
 }catch{}
 return 'geometry '+$('stats').textContent+' '+$('dims').textContent
}
async function openFile(info){
 $('name').textContent=info.name;$('format').textContent=info.ext.toUpperCase()+'   ·   '+fmt(info.size/1048576)+' MiB'
 document.body.classList.toggle('light',info.light)
 $('pages').hidden=info.total<=1;$('number').textContent=(info.index+1)+' / '+info.total
 $('prev').disabled=!info.index;$('next').disabled=info.index+1===info.total
 if(info.size>512*1048576){$('message').textContent='文件超过 512 MiB 本地预览上限';return 'size'}
 const source=()=>fetch('https://input.pupil.invalid/source')
 if(info.ext==='splat'){
  info.note='点云模式，仅显示高斯中心'
  return sceneFor(await readSplat(await source(),info.size),info)
 }
 let a,err=''
 const direct='sldprt sldasm prt asm catpart catproduct ipt iam sab xmt_bin xmt_txt par psm cgr ckd ad_prt ad_asm z3prt z3asm'.split(' ').includes(info.ext)
 for(const read of direct?[native,extra,parse]:[extra,parse,native]){
  if(read!==native&&!a)a=new Uint8Array(await (await source()).arrayBuffer())
  info.unit=null;info.note=null;
  try{
   const obj=await read(a,info.ext,info)
   if(obj)return sceneFor(obj,info)
  }catch(e){err+=String(e).slice(0,140)+' ';console.warn(e)}
 }
 if(!info.png&&!a?.byteLength)a=new Uint8Array(await (await source()).arrayBuffer())
 return await fallback(info.png||a,info)+' '+err
}
window.chrome.webview.addEventListener('message',async e=>{
 try{const result=await openFile(e.data);$('format').textContent+='  ·  '+(result.startsWith('geometry')?'基础预览':result.startsWith('image')?'内嵌缩略图':'仅识别格式');post('qa:'+result)}
 catch(err){$('message').textContent='无法读取文件，请检查文件是否完整';post('qa:error '+String(err))}
})
post('ready')
