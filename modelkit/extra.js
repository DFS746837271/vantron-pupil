import {cad} from './readers.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
function fromParts(model,info){
 const o=new T.Group()
 const bodies=model.parts||[...(model.objects||[]),...(model.walls||[]),...(model.slabs||[]),...(model.openings||[])].flatMap(v=>v.bodies||[])
 for(const part of bodies){
  const {xyz,starts,color}=part
  if(!xyz?.length||!starts?.length||part.box)continue
  const indices=[]
  for(let i=1;i<starts.length;i++){
   const a=starts[i-1]/3,end=starts[i]/3
   if(end>xyz.length/3)throw Error('面索引越界')
   for(let j=a+2;j<end;j++)indices.push(a,j-1,j)
  }
  if(!indices.length)continue
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setIndex(indices)
  const m=new T.Mesh(g)
  if(color)m.material.color.setRGB(color.r,color.g,color.b)
  o.add(m)
 }
 if(!o.children.length)return null
 if(model.frame?.mm>0){o.scale.setScalar(model.frame.mm);info.unit='mm'}
 if(model.frame?.yUp===false)o.rotation.x=-Math.PI/2
 info.note='仅显示读取到的几何，未还原全部构件、依赖或动画'
 return o
}
export async function extra(a,ext,info){
 let m
 switch(ext){
 case 'ma':case 'mb':m=(await import('@rodeo.build/maya')).parseMaya(a,info.name);break
 case 'abc':m=(await import('@rodeo.build/alembic')).readAbc(a,info.name);break
 case 'geo':case 'bgeo':m=(await import('@rodeo.build/houdini')).readHoudiniGeo(a,info.name);break
 case 'nwc':case 'nwd':m=(await import('@rodeo.build/navisworks')).navisworks.read(a,{name:info.name});break
 case 'pln':m=await (await import('@rodeo.build/archicad')).archicad.read(a,{name:info.name});break
 case 'rvt':case 'rfa':{
  const meta=(await import('@rodeo.build/rvt')).readRevit(a,info.name)
  if(meta.release)document.getElementById('format').textContent+=' · Revit '+meta.release
  if(meta.preview?.png)info.png=meta.preview.png
  return
 }
 case 'jt':try{m=(await import('@rodeo.build/jt')).parseJt(a);if(m?.parts?.length)break}catch{}
 case 'x_t':case 'x_b':case 'sat':{
  const {convert}=await import('@margoengine/margo-convert-cad')
  const {glb}=await convert(a,ext.startsWith('x_')?'xt':ext)
  info.note='曲面已三角化，仅用于预览'
  return (await new GLTFLoader().parseAsync(glb instanceof ArrayBuffer?glb:glb.slice().buffer,'')).scene
 }
 case 'e57':{
  const cloud=(await import('@rodeo.build/e57')).parseE57(a)
  if(!cloud.xyz?.length)return;info.unit="m"
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(cloud.xyz,3))
  return new T.Points(g)
 }
 default:return
 }
 return fromParts(await m,info)
}

export async function native(a,ext,info){
 if(!'3dm pln 3dxml 3dxc ad_prt ad_asm brp c3d model cgr ckd sdpc sdac dgn dwf dwfx easm eprt ifczip ipn m3d a3d plasticity pla prc pvz scdoc scdocx dsco shapr skb slvs solidcraft par psm stpz stpa stpx stpxz topprt topasm u3d vda vwx wire xmt_bin xmt_txt z3 z3prt z3asm sldprt sldasm prt asm catpart catproduct ipt iam f3d f3z sat sab x_t x_b jt fcstd nwd nwc skp ifc igs iges brep usd usda usdc usdz rvt rfa'.split(' ').includes(ext))return
 document.getElementById('message').textContent='正在解析工程几何…'
 const r=await fetch('https://input.pupil.invalid/converted')
 if(r.status===424)info.missingReader=true
 if(!r.ok)return
 const b=await r.arrayBuffer()
 info.note='本地转换预览，部分构件可能简化或缺失，请核对外部引用'
 if(ext==='rvt'||ext==='rfa'){
  info.unit='m'
  return (await new GLTFLoader().parseAsync(b,'')).scene
 }
 info.unit='mm'
 return cad([new Uint8Array(b)],'step')
}
