import * as T from 'three'
import {gunzipSync} from 'fflate'

export function daz(a,info){
 if(a[0]===31&&a[1]===139){
  const size=new DataView(a.buffer).getUint32(a.length-4,true)
  if(size>256*1048576||!size)return
  a=gunzipSync(a,{out:new Uint8Array(size)})
 }
 const doc=JSON.parse(new TextDecoder().decode(a)),out=new T.Group()
 for(const obj of doc.geometry_library||[]){
  const p=obj.vertices?.values,faces=obj.polylist?.values
  if(!p?.length||!faces?.length)continue
  const g=new T.BufferGeometry(),indices=[]
  for(const f of faces)for(let j=4;j<f.length;j++)indices.push(f[2],f[j-1],f[j])
  g.setAttribute('position',new T.Float32BufferAttribute(p.flat(),3));g.setIndex(indices)
  out.add(new T.Mesh(g))
 }
 info.note='仅显示文件内嵌基础网格，未载入外部资源、姿势和变形。'
 info.unit='cm'
 return out
}
export function unity(text,info){
 const meshes=new Map(),nodes=new Map(),out=new T.Group()
 const shapes={10202:()=>new T.BoxGeometry(),10206:()=>new T.CylinderGeometry(.5,.5,2),10207:()=>new T.SphereGeometry(.5),10208:()=>new T.CapsuleGeometry(.5,1),10209:()=>new T.PlaneGeometry(10,10).rotateX(-Math.PI/2),10210:()=>new T.PlaneGeometry()}
 for(const [,type,id,data] of text.matchAll(/^--- !u!(4|33) &(-?\d+)[^\n]*\n([\s\S]*?)(?=^--- !u!|(?![\s\S]))/gm)){
  const game=data.match(/m_GameObject:\s*\{fileID:\s*(-?\d+)/)?.[1]
  if(!game)continue
  if(type==='33'){
   const m=data.match(/m_Mesh:\s*\{fileID:\s*(\d+),\s*guid:\s*0000000000000000e000000000000000/)
   if(m&&shapes[m[1]])meshes.set(game,m[1])
   continue
  }
  const o=new T.Group()
  for(const [field,target] of [['Position',o.position],['Scale',o.scale],['Rotation',o.quaternion]]){
   const row=data.split('m_Local'+field+':')[1]?.split('\n')[0]||''
   for(const [,k,v] of row.matchAll(/([xyzw]):\s*([+.\deE-]+)/g))target[k]=Number(v)
  }
  nodes.set(id,{game,o,parent:data.match(/m_Father:\s*\{fileID:\s*(-?\d+)/)?.[1]})
 }
 for(const {game,o,parent} of nodes.values()){
  if(meshes.has(game))o.add(new T.Mesh(shapes[meshes.get(game)]()))
  const group=nodes.get(parent)?.o||out
  let depth=0
  for(let p=group;p;p=p.parent)if(p===o||++depth>256)throw Error('无效层级')
  group.add(o)
 }
 out.scale.z=-1
 info.note='仅显示 Unity 自带基础体，未载入外部网格、脚本或材质。'
 return out
}
