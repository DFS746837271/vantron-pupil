// All scales are millimetres per coordinate unit. Raw mesh vertices are never rescaled.
const factors={'mm':1,'cm':10,'m':1000,'英寸':25.4,'英尺':304.8,'μm':.001,'dm':100,'km':1e6}
const closeScale=(a,b)=>Math.abs(a-b)<=Math.max(a,b)*1e-8
function known(factor,source){
 if(!Number.isFinite(factor)||factor<=0)return null
 const unit=Object.keys(factors).find(k=>closeScale(factor,factors[k]))
 return {factor:unit?factors[unit]:factor,unit:unit||Number(factor.toPrecision(8))+' mm/单位',source}
}
export function modelScale(kind,info){
 if(kind==='GLTF'||kind==='GLB')return known(1000,kind+' 规范')
 if(kind==='FBX'){
  const f=info?.fbx
  return typeof f==='number'||typeof f==='string'?known(Number(f)*10,'FBX 文件'):null
 }
 if(kind==='3MF'&&Array.isArray(info?.models)&&info.models.length){
  const names={micron:.001,millimeter:1,centimeter:10,meter:1000,inch:25.4,foot:304.8}
  const values=info.models.map(k=>k===null?1:names[String(k).trim().toLowerCase()])
  if(values.some(x=>!Number.isFinite(x)))return null
  if(values.some(x=>x!==values[0]))return {reason:'3MF 内的模型使用不同单位，请核对。'}
  return known(values[0],info.models.every(k=>k===null)?'3MF 规范默认':'3MF 文件')
 }
 return null
}

// ISO 10303-21. Retain the small graph of unit entities and the contexts that
// actually describe shapes. Ignore text literals, comments, annotations and angles.
export async function stepScale(buffer){
 const bytes=new Uint8Array(buffer),decoder=new TextDecoder('windows-1252')
 const refs=new Map(),contexts=new Map(),shapes=new Set(),twoD=new Set()
 const invalid={reason:'STEP 长度单位无法确认，请核对。'}
 const mixed={reason:'STEP 含有不同长度单位，请分别核对各零件。'}
 const id=s=>s.replace(/^#0*/,'#')
 function visit(record){
  if(!/UNIT|REPRESENTATION/i.test(record))return
  const pair=/^\s*(#\d+)\s*=\s*([\s\S]*)$/.exec(record)
  if(!pair)return
  const n=id(pair[1]),s=pair[2].toUpperCase().replace(/\s/g,'')
  if(/^[A-Z0-9_]*SHAPE_REPRESENTATION\(/.test(s)){
   const m=/(#\d+)\)$/.exec(s)
   if(m)shapes.add(id(m[1]))
   return
  }
  if(s.includes('GEOMETRIC_REPRESENTATION_CONTEXT(2)')){twoD.add(n);return}
  if(s.includes('GLOBAL_UNIT_ASSIGNED_CONTEXT(')){
   const m=/GLOBAL_UNIT_ASSIGNED_CONTEXT\(\(([^()]*)\)\)/.exec(s)
   contexts.set(n,(m?.[1].match(/#\d+/g)||[]).map(id));return
  }
  if(/LENGTH_UNIT\(|SI_UNIT\(|CONVERSION_BASED_UNIT\(|MEASURE_WITH_UNIT\(/.test(s)&&!s.includes('UNCERTAINTY_MEASURE_WITH_UNIT(')){
   if(refs.has(n))throw Error('重复的 STEP 单位记录')
   refs.set(n,s)
  }
 }
 // Chunk the scan and yield between chunks. The stream can contain quoted
 // semicolons, escaped quotes, comments and very long tessellation arrays.
 let plain=0,piece='',mode=0,skip=false,deadline=performance.now()+12
 const append=end=>{
  if(skip)return
  if(piece.length+end-plain>1024*1024){skip=true;return}
  piece+=decoder.decode(bytes.subarray(plain,end))
 }
 for(let i=0;i<bytes.length;i++){
  if(!(i&65535)&&performance.now()>deadline){
   await new Promise(r=>setTimeout(r,0));deadline=performance.now()+12
  }
  const v=bytes[i]
  if(mode===1){
   if(v===39){if(bytes[i+1]===39)i++;else{mode=0;plain=i+1}}
   continue
  }
  if(mode===2){
   if(v===42&&bytes[i+1]===47){i++;mode=0;plain=i+1}
   continue
  }
  if(v===39){append(i);mode=1}
  else if(v===47&&bytes[i+1]===42){append(i);mode=2;i++}
  else if(v===59){
   append(i);if(!skip)visit(piece)
   plain=i+1;piece='';skip=false
   if(refs.size+contexts.size+shapes.size>100000)return invalid
  }
 }
 if(mode||!contexts.size)return invalid
 const si={'$':1000,'.MILLI.':1,'.CENTI.':10,'.DECI.':100,'.MICRO.':.001,'.NANO.':1e-6,'.PICO.':1e-9,'.DECA.':1e4,'.HECTO.':1e5,'.KILO.':1e6,'.MEGA.':1e9}
 function resolve(n,depth=0){
  if(depth>10)return NaN
  const value=refs.get(n)||''
  const base=/SI_UNIT\((\$|\.[A-Z]+\.),\.METRE\.\)/.exec(value)
  if(base)return si[base[1]]??NaN
  const link=/CONVERSION_BASED_UNIT\(,(#\d+)\)/.exec(value)
  if(!link)return NaN
  const measure=refs.get(id(link[1]))||''
  const part=/(?:LENGTH_)?MEASURE_WITH_UNIT\((?:(?:POSITIVE_)?LENGTH_MEASURE\()?([+-]?(?:\d+\.?\d*|\.\d+)(?:E[+-]?\d+)?)\)?,(#\d+)\)/.exec(measure)
  if(!part)return NaN
  return Number(part[1])*resolve(id(part[2]),depth+1)
 }
 const used=[...shapes].filter(n=>!twoD.has(n))
 let scale
 for(const n of used.length?used:contexts.keys()){
  const ids=contexts.get(n)
  if(!ids?.length||ids.some(v=>!refs.has(v)))return invalid
  const lengths=ids.filter(v=>/LENGTH_UNIT\(|SI_UNIT\([^,]*,\.METRE\.\)/.test(refs.get(v)))
  if(lengths.length!==1)return lengths.length?mixed:invalid
  const value=resolve(lengths[0])
  if(!(value>0&&Number.isFinite(value)))return invalid
  if(scale!==undefined&&!closeScale(value,scale))return mixed
  scale=value
 }
 return known(scale,'STEP 文件')||invalid
}

const scales=new Map()
async function fileScale(file,info){
 if(file.kind!=='STEP')return modelScale(file.kind,info)
 const large=localStorage.getItem('large')==='1',k=key(file)+'/'+large
 if(scales.has(k))return scales.get(k)
 if(scales.size>=48)scales.delete(scales.keys().next().value)
 const task=(async()=>{
  const buf=await window.__TAURI_INTERNALS__.invoke('picture',{id:file.id,small:false,large})
  return stepScale(buf)
 })().catch(()=>{scales.delete(k);return {reason:'未能读取 STEP 原始单位，可手动确认。'}})
 scales.set(k,task)
 return task
}
