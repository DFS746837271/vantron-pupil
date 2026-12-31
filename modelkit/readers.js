import {daz,unity} from './scenes.js'
import * as T from 'three'
import {unzipSync} from 'fflate'
import {Rhino3dmLoader} from 'three/addons/loaders/3DMLoader.js'
import {TDSLoader} from 'three/addons/loaders/TDSLoader.js'
import {ColladaLoader} from 'three/addons/loaders/ColladaLoader.js'
import {AMFLoader} from 'three/addons/loaders/AMFLoader.js'
import {VRMLLoader} from 'three/addons/loaders/VRMLLoader.js'
import {USDLoader} from 'three/addons/loaders/USDLoader.js'
import {KMZLoader} from 'three/addons/loaders/KMZLoader.js'
import {PCDLoader} from 'three/addons/loaders/PCDLoader.js'
import {GCodeLoader} from 'three/addons/loaders/GCodeLoader.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {STLLoader} from 'three/addons/loaders/STLLoader.js'
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js'
import {loadSpz} from 'spz-js'
const text=a=>new TextDecoder().decode(a)
const cap=2500000
export function unzip(a,filter){
 let total=0
 return unzipSync(a,{filter:e=>{
  if(!filter(e.name))return false
  if((total+=e.originalSize)>384*1048576)throw Error('解压后数据过大')
  return true
 }})
}
const geom=(p,idx)=>{
 const g=new T.BufferGeometry()
 g.setAttribute('position',p instanceof Float32Array?new T.BufferAttribute(p,3):new T.Float32BufferAttribute(p,3))
 if(idx)g.setIndex(idx instanceof Uint32Array||idx instanceof Uint16Array?new T.BufferAttribute(idx,1):new T.Uint32BufferAttribute(idx,1))
 return g
}
export async function readSplat(response,size){
 if(!response.ok||!size||size%32)throw Error('非标准 SPLAT')
 const stride=Math.ceil(size/32/cap)*32,count=Math.ceil(size/stride)
 const p=new Float32Array(count*3),c=new Uint8Array(count*3)
 const linear=Uint8Array.from({length:256},(_,v)=>Math.round(255*(v/255)**2.2))
 const reader=response.body.getReader()
 let offset=0,next=0,j=0,tail=new Uint8Array()
 try{
  while(true){
   const {done,value}=await reader.read()
   if(done)break
   if(offset+tail.length+value.length>size)throw Error('文件已变化')
   let data=value
   if(tail.length){
    data=new Uint8Array(value.length+tail.length)
    data.set(tail);data.set(value,tail.length)
   }
   const view=new DataView(data.buffer,data.byteOffset,data.byteLength)
   for(;next+32<=offset+data.length;next+=stride){
    const i=next-offset
    for(let k=0;k<3;k++){p[j]=view.getFloat32(i+4*k,true);c[j++]=linear[data[i+24+k]]}
   }
   const used=data.length-data.length%32
   offset+=used;tail=data.slice(used)
  }
  if(offset!==size||j!==p.length)throw Error('文件不完整')
  const g=geom(p)
  g.setAttribute('color',new T.BufferAttribute(c,3,true))
  return new T.Points(g)
 }finally{await reader.cancel().catch(()=>{})}
}
function mesh(p,i){return new T.Mesh(geom(p,i))}
function points(p,c){
 const g=geom(p)
 if(c?.length===p.length)g.setAttribute('color',new T.Float32BufferAttribute(c,3))
 return new T.Points(g)
}
const script=src=>new Promise((resolve,reject)=>{
 const el=document.createElement('script')
 el.src=src;el.onload=resolve;el.onerror=reject;document.head.append(el)
})
export async function cad(files,ext){
 await script('occt-import-js.js')
 const lib=await window.occtimportjs(),out=new T.Group()
 for(const data of files){
  const key=ext==='step'?'ReadStepFile':ext==='igs'||ext==='iges'?'ReadIgesFile':'ReadBrepFile'
  const r=lib[key](data,{linearUnit:'millimeter'})
  if(r.success)for(const m of r.meshes)out.add(mesh(m.attributes.position.array,m.index.array))
 }
 return out
}
async function ifc(a){
 const {IfcAPI}=await import('web-ifc')
 const api=new IfcAPI()
 api.SetWasmPath(new URL('./',location.href).href,true)
 await api.Init()
 const id=api.OpenModel(a,{COORDINATE_TO_ORIGIN:true}),out=new T.Group(),cache=new Map()
 if(id<0)throw Error('无法读取 IFC')
 try{
  api.StreamAllMeshes(id,m=>{
   for(let i=0;i<m.geometries.size();i++){
    const item=m.geometries.get(i),key=item.geometryExpressID
    if(!cache.has(key)){
     const g=api.GetGeometry(id,key),v=api.GetVertexArray(g.GetVertexData(),g.GetVertexDataSize()),idx=api.GetIndexArray(g.GetIndexData(),g.GetIndexDataSize()),p=new Float32Array(v.length/2)
     for(let j=0;j<v.length;j+=6)p.set(v.subarray(j,j+3),j/2)
     cache.set(key,geom(p,idx));g.delete()
    }
    const obj=new T.Mesh(cache.get(key));obj.applyMatrix4(new T.Matrix4().fromArray(item.flatTransformation));out.add(obj)
   }
  })
 }finally{api.CloseModel(id)}
 return out
}
async function laser(a,compressed){
 const d=new DataView(a.buffer)
 if(text(a.slice(0,4))!=='LASF')throw Error('LAS 文件头无效')
 let n=d.getUint32(107,true),stride=d.getUint16(105,true),offset=d.getUint32(96,true)
 if(!n&&d.byteLength>=255)n=Number(d.getBigUint64(247,true))
 if(!n||n>60000000||stride<20||stride>65535)throw Error('点云规模或记录长度超限')
 let l,zip,src,dst
 const packed=compressed||!!(a[104]&128),step=Math.ceil(n/cap),p=new Float32Array(Math.ceil(n/step)*3)
 const scales=[131,139,147].map(x=>d.getFloat64(x,true))
 try{
  if(packed){
   await script('laz-perf.js')
   l=await window.createLazPerf()
   src=l._malloc(a.length);l.HEAPU8.set(a,src);zip=new l.LASZip();zip.open(src,a.length)
   if(zip.getPointLength()!==stride||zip.getCount()!==n)throw Error('压缩点云记录无效')
   dst=l._malloc(stride)
  }else if(offset+stride*n>a.length)throw Error('点云数据不完整')
  let first=[]
  for(let i=0,j=0;i<n;i++){
   if(packed)zip.getPoint(dst)
   if(i%step)continue
   for(let k=0;k<3;k++){
    const v=packed?l.HEAP32[(dst>>2)+k]:d.getInt32(offset+i*stride+k*4,true)
    if(!i)first.push(v)
    p[j++]=(v-first[k])*scales[k]
   }
  }
  return points(p)
 }finally{zip?.delete();if(src)l._free(src);if(dst)l._free(dst)}
}
function x3d(str){
 const doc=new DOMParser().parseFromString(str,'application/xml')
 function vec(v){return v?.trim().split(/[\s,]+/).map(Number)||[]}
 const out=new T.Group()
 for(const node of doc.querySelectorAll('IndexedFaceSet,IndexedTriangleSet,TriangleSet,IndexedLineSet,PointSet,Box,Sphere,Cylinder,Cone')){
  const p=vec(node.querySelector('Coordinate')?.getAttribute('point')),idx=vec(node.getAttribute('coordIndex')||node.getAttribute('index'))
  let o
  if(node.tagName==='Box')o=new T.Mesh(new T.BoxGeometry(...(node.hasAttribute('size')?vec(node.getAttribute('size')):[2,2,2])))
  else if(node.tagName==='Sphere')o=new T.Mesh(new T.SphereGeometry(+node.getAttribute('radius')||1))
  else if(node.tagName==='Cylinder'||node.tagName==='Cone'){
   const r=+node.getAttribute('radius')||+node.getAttribute('bottomRadius')||1
   o=new T.Mesh(new T.CylinderGeometry(node.tagName==='Cone'?0:r,r,+node.getAttribute('height')||2,32))
  }else if(!p.length)continue
  else if(node.tagName==='PointSet')o=points(p)
  else if(node.tagName==='IndexedFaceSet'||node.tagName==='IndexedLineSet'){
   const inds=[],line=node.tagName==='IndexedLineSet'
   let start=-1,prev=-1
   for(const i of idx){
    if(i<0){start=prev=-1;continue}
    if(prev>=0){if(line)inds.push(prev,i);else if(start!==prev)inds.push(start,prev,i)}
    if(start<0)start=i
    prev=i
   }
   o=line?new T.LineSegments(geom(p,inds)):mesh(p,inds)
  }else o=mesh(p,idx.length?idx:null)
  for(let t=node.parentElement;t;t=t.parentElement)if(t.tagName==='Transform'){
   const tr=vec(t.getAttribute('translation')),s=vec(t.getAttribute('scale')),r=vec(t.getAttribute('rotation'))
   const m=new T.Matrix4().compose(tr.length?new T.Vector3(...tr):new T.Vector3(),r.length?new T.Quaternion().setFromAxisAngle(new T.Vector3(...r).normalize(),r[3]):new T.Quaternion(),s.length?new T.Vector3(...s):new T.Vector3(1,1,1))
   o.applyMatrix4(m)
  }
  out.add(o)
 }
 return out
}
function maya(s){
 const out=new T.Group()
 for(const chunk of s.split(/createNode\s+/).filter(x=>x.startsWith('mesh '))){
  const p=[],edges=[],idx=[]
  for(const cmd of chunk.split(';')){
   const m=cmd.match(/"\.(vt|ed|fc)(?:\[([0-9]+)(?::\d+)?\])?"([^]*)/)
   if(!m)continue
   if(m[1]==='fc'){
    for(const f of m[3].matchAll(/\bf\s+(\d+)((?:\s+-?\d+)+)/g)){
     const ids=f[2].trim().split(/\s+/).slice(0,+f[1]).map(Number).map(e=>e<0?edges[(-e-1)*3+1]:edges[e*3])
     for(let i=2;i<ids.length;i++)idx.push(ids[0],ids[i-1],ids[i])
    }
   }else{
    const dest=m[1]==='vt'?p:edges
    let k=Number(m[2]||0)*3
    if(k>30000000)throw Error('网格索引过大')
    for(const n of m[3].replace(/-type\s+"[^"]+"/g,'').trim().split(/\s+/))dest[k++]=Number(n)
   }
  }
  if(idx.length&&p.length)out.add(mesh(p,idx))
 }
 return out
}
export async function parse(a,ext,info){
 const b=a.buffer
 switch(ext){
 case 'duf':case 'dsf':return daz(a,info)
 case 'prefab':case 'unity':return unity(text(a),info)
 case '3dm':{
  const loader=new Rhino3dmLoader().setLibraryPath('./')
  try{
   const o=await new Promise((ok,fail)=>{setTimeout(()=>fail(Error('rhino timeout')),35000);loader.parse(b,ok,fail)})
   const unit=o.userData.settings?.modelUnitSystem
   info.unit=({2:'mm',3:'cm',4:'m',8:'in',9:'ft'})[unit?.value??unit]
   return o
  }finally{loader.dispose()}
 }
 case 'skp':{
  const {buildScene,toGLB}=await import('openskp')
  const bytes=toGLB(buildScene(b))
  info.unit='m'
  return (await new GLTFLoader().parseAsync(bytes.buffer||bytes,'')).scene
 }
 case 'ifc':info.unit='m';return ifc(a)
 case 'iges':case 'igs':info.unit='mm';return cad([a],ext)
 case 'brep':return cad([a],ext)
 case '3ds':return new TDSLoader().parse(b,'')
 case 'dae':return new ColladaLoader().parse(text(a),'').scene
 case 'kmz':return new KMZLoader().parse(b).scene
 case 'x3d':return x3d(text(a))
 case 'wrl':return new VRMLLoader().parse(text(a),'')
 case 'amf':return new AMFLoader().parse(b)
 case 'vox':{
  if(text(a.subarray(0,4))!=='VOX '||a.length>48*1048576)throw Error('VOX 文件不支持')
  const v=new DataView(a.buffer)
  for(let i=20;i+12<=a.length;){
   const n=v.getUint32(i+4,true)
   if(v.getUint32(i)===0x58595a49){
    const total=v.getUint32(i+12,true)
    if(!total||total>cap||total*4+4>n||i+n+12>a.length)throw Error('体素数量异常')
    const p=new Float32Array(3*total)
    for(let j=0;j<total;j++){
     const k=i+16+j*4
     p[j*3]=a[k];p[j*3+1]=a[k+2];p[j*3+2]=-a[k+1]
    }
    info.note='首个模型 · 体素中心点，未应用场景变换'
    return new T.Points(geom(p))
   }
   i+=12+n
  }
  throw Error('无体素')
 }
 case 'gcode':info.note='显示打印路径，不是实体表面';return new GCodeLoader().parse(text(a))
 case 'usd':case 'usdc':case 'usda':case 'usdz':return new USDLoader().parse(text(a.slice(0,5))==='#usda'?text(a):b)
 case 'pcd':return new PCDLoader().parse(b)
 case 'las':case 'laz':return laser(a,ext==='laz')

 case 'ma':info.note='仅显示已写入文件的局部多边形网格';return maya(text(a))
 case 'spz':{
  info.note='点云模式，仅显示高斯中心'
  const cloud=await loadSpz(b);return points(cloud.positions)
 }
 }
 const head=text(a.slice(0,160)).trim()
 if(head.startsWith('ISO-10303-21'))return cad([a],'step')
 if(a[0]===80&&a[1]===75){
  const data=unzip(a,n=>/\.(brp|brep|stl|glb|obj|step|stp|dae|3mf)$/i.test(n))
  const parts=Object.entries(data).sort((a,b)=>b[1].length-a[1].length)
  if(!parts.length)return
  info.note='工程内嵌几何，可能缺少装配位置或部件'
  const breps=parts.filter(([n])=>/\.br[e]?p$/i.test(n)).map(e=>e[1])
  if(breps.length)return cad(breps,'brep')
  const [file,raw]=parts[0],kind=file.split('.').pop().toLowerCase()
  if(kind==='glb')return (await new GLTFLoader().parseAsync(raw.buffer,'')).scene
  if(kind==='obj')return new OBJLoader().parse(text(raw))
  if(kind==='stl')return new T.Mesh(new STLLoader().parse(raw.buffer))
  if(kind==='dae')return new ColladaLoader().parse(text(raw),'').scene
  if(kind==='3mf'){const {ThreeMFLoader}=await import('three/addons/loaders/3MFLoader.js');return new ThreeMFLoader().parse(raw.buffer)}
  return cad([raw],'step')
 }
}
