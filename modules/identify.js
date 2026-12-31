// Identify by structure first. Never use the existing extension to choose a format.
const sigText=(bytes)=>new TextDecoder('latin1').decode(bytes)
const sigRead=async(f,start,length)=>new Uint8Array(await f.slice(start,start+length).arrayBuffer())
const sigView=b=>new DataView(b.buffer,b.byteOffset,b.length)
const sigKind=(ext,label,proof,aliases='',safe=true)=>({ext,label,proof,aliases:[ext,...aliases.split(' ').filter(Boolean)],safe})
async function sigZip(file){
 const archive=sigKind('zip','ZIP 容器','ZIP 文件头，内部类型未确认','',false)
 const n=Math.min(file.size,65557),a=await sigRead(file,file.size-n,n),v=sigView(a)
 let at=n-22
 for(;at>=0;at--)if(v.getUint32(at,true)===0x06054b50&&at+22+v.getUint16(at+20,true)===n)break
 if(at<0)return archive
 const count=v.getUint16(at+10,true),size=v.getUint32(at+12,true),start=v.getUint32(at+16,true)
 if(count===65535||size>4194304||start+size>file.size-n+at)return archive
 const b=await sigRead(file,start,size),w=sigView(b),names=new Set()
 for(let i=0,j=0;i<count;i++){
  if(j+46>b.length||w.getUint32(j,true)!==0x02014b50)return archive
  const k=w.getUint16(j+28,true)
  if(j+46+k>b.length)return archive
  names.add(sigText(b.subarray(j+46,j+46+k)).toLowerCase())
  j+=46+k+w.getUint16(j+30,true)+w.getUint16(j+32,true)
 }
 const has=k=>names.has(k)
 if(has('[content_types].xml')){
  for(const [path,ext,macro,label] of [['word/document.xml','docx','docm','Word 文档'],['xl/workbook.xml','xlsx','xlsm','Excel 表格'],['ppt/presentation.xml','pptx','pptm','PowerPoint 演示文稿']]){
   if(!has(path))continue
   const macros=has(path.split('/')[0]+'/vbaproject.bin')
   return sigKind(macros?macro:ext,label+(macros?' · 包含宏':''),'ZIP 目录含 '+path,'',!macros)
  }
  if([...names].some(s=>s.startsWith('3d/')&&s.endsWith('.model')))return sigKind('3mf','3MF 三维模型','ZIP 目录含 3D 模型')
 }
 if(has('3d/3dmodel.model'))return sigKind('3mf','3MF 三维模型','ZIP 目录含 3D 模型')
 if(has('androidmanifest.xml'))return sigKind('apk','Android 安装包','含 AndroidManifest.xml','',false)
 if(has('meta-inf/manifest.mf'))return sigKind('jar','Java 归档','含 MANIFEST.MF','',false)
 if(has('content/riffdata.cdr')||has('content/root.dat')&&has('metadata/metadata.xml')&&has('previews/thumbnail.png'))return sigKind('cdr','CorelDRAW 文档','CorelDRAW 文档结构')
 if(has('ofd.xml'))return sigKind('ofd','OFD 版式文件','ZIP 目录含 OFD.xml')
 if(has('document.json')&&has('meta.json')&&has('user.json'))return sigKind('sketch','Sketch 设计稿','设计稿目录结构')
 if(has('meta-inf/container.xml')&&has('mimetype'))return sigKind('epub','EPUB 电子书','电子书容器目录')
 if(has('mimetype')&&has('content.xml')){
  const mime=sigText(await sigRead(file,0,256)).match(/application\/vnd\.oasis\.opendocument\.(text|presentation|spreadsheet)/)
  if(mime)return sigKind(({text:'odt',spreadsheet:'ods',presentation:'odp'})[mime[1]],'OpenDocument 文档','包内 MIME 标记')
 }
 return sigKind('zip','ZIP 压缩包','ZIP 文件头及中央目录')
}
export async function identifyFormat(file){
 const b=await sigRead(file,0,65536),v=sigView(b),s=sigText(b),ascii=(t,i=0)=>s.startsWith(t,i)
 const hex=(h,i=0)=>h.match(/../g).every((x,k)=>b[i+k]===parseInt(x,16))
 const kind=sigKind
 const unknown=(proof='未找到可确认的文件标记')=>kind('','无法确认',proof,'',false)
 if(!file.size)return unknown('空文件')
 if(ascii('MZ')){
  const pe=b.length>=64?v.getUint32(60,true):0
  if(pe>=64&&pe+24<=b.length&&hex('50450000',pe)){
   const dll=!!(v.getUint16(pe+22,true)&8192)
   return kind(dll?'dll':'exe',dll?'Windows 动态库':'Windows 程序','PE 文件，仅提示类型，不提供运行或恢复','sys scr com',false)
  }
  return kind('','可能是程序文件','MZ 标记，请核对来源','',false)
 }
 if(hex('7f454c46'))return kind('','ELF 程序或动态库','程序文件头，请勿直接运行','',false)
 if(hex('1f8b08')&&typeof DecompressionStream!=='undefined'){
  let reader
  try{
   reader=file.stream().pipeThrough(new DecompressionStream('gzip')).getReader()
   const front=await reader.read()
   if(front.value&&/<PremiereData[\s>]/.test(new TextDecoder().decode(front.value.slice(0,2048))))return kind('prproj','Premiere Pro 工程','Gzip · PremiereData','pproj')
  }catch{}finally{reader?.cancel().catch(()=>{})}
 }
 if(hex('504b0304')||hex('504b0506'))return sigZip(file)
 if(hex('d0cf11e0a1b11ae1')&&b.length>=512){
  const bits=v.getUint16(30,true),offset=(v.getUint32(48,true)+1)*2**bits
  if((bits===9||bits===12)&&offset<file.size){
   const d=await sigRead(file,offset,2**bits),names=[]
   for(let k=0;k+128<=d.length;k+=128)if(d[k+66]===2)names.push(new TextDecoder('utf-16le').decode(d.slice(k,k+64)).split('\0')[0])
   for(const [n,e,l] of [['WordDocument','doc','Word 文档'],['Workbook','xls','Excel 表格'],['Book','xls','Excel 表格'],['PowerPoint Document','ppt','PowerPoint 文档']])if(names.includes(n))return kind(e,l,'OLE 目录含 '+n)
  }
  return kind('','OLE 复合文档','可能是 Office、加密文档或三维工程，无法确定具体类型','',false)
 }
 if(ascii('8BPS')&&b.length>=26&&[1,2].includes(v.getUint16(4)))return kind(b[5]===2?'psb':'psd','Photoshop 文档','8BPS · 版本 '+b[5])
 if(ascii('RIFX')&&ascii('Egg!',8))return kind('aep','After Effects 工程','RIFX · Egg!','aet')
 if(ascii('RIFF')&&b.length>=12){
  const id=s.slice(8,12)
  for(const [prefix,e,l] of [['WEBP','webp','WebP 图片'],['WAVE','wav','WAV 音频'],['AVI ','avi','AVI 视频'],['CDR','cdr','CorelDRAW 文档'],['CMX','cmx','CMX 文档']])if(id.startsWith(prefix))return kind(e,l,'RIFF · '+id)
 }
 if(ascii('ftyp',4)&&b.length>=16){
  const brands=s.slice(8,Math.min(120,v.getUint32(0)))
  for(const [match,e,l,alias] of [[/avif|avis/,'avif','AVIF 图片'],[/heic|heix|hevc|hevx/,'heic','HEIC 图片','heif'],[/mif1|msf1/,'heif','HEIF 图片','heic'],[/qt  /,'mov','QuickTime 视频'],[/M4A /,'m4a','M4A 音频'],[/isom|mp4|M4V |iso[2-9]/,'mp4','MP4 媒体','m4v insv lrv lrf osv 360']])if(match.test(brands))return kind(e,l,'ftyp · '+s.slice(8,12),alias)
 }
 if(hex('1a45dfa3'))return /webm/.test(s.slice(0,256))?kind('webm','WebM 视频','EBML · WebM'):/matroska/.test(s.slice(0,256))?kind('mkv','Matroska 媒体','EBML · Matroska','mka'):unknown('EBML 容器')
 for(const [h,e,l,a=''] of [
  ['89504e470d0a1a0a0000000d49484452','png','PNG 图片','apng'],['ffd8ff','jpg','JPEG 图片','jpeg jpe jfif'],['474946383761','gif','GIF 图片'],['474946383961','gif','GIF 图片'],
  ['49492a00','tif','TIFF 图像容器','tiff dng nef arw cr2'],['4d4d002a','tif','TIFF 图像容器','tiff dng nef arw'],
  ['377abcaf271c','7z','7-Zip 压缩包'],['526172211a07','rar','RAR 压缩包'],['1f8b08','gz','Gzip 压缩流','gzip tgz svgz'],
  ['664c6143','flac','FLAC 音频'],['4f676753','ogg','Ogg 媒体','ogv opus oga'],['494433','mp3','MP3 音频'],
  ['774f4646','woff','WOFF 字体'],['774f4632','woff2','WOFF2 字体'],['4f54544f','otf','OpenType 字体'],['74746366','ttc','字体集合'],
  ['424c454e444552','blend','Blender 工程'],['676c5446','glb','二进制 glTF 模型'],
  ['4b617964617261204642582042696e617279','fbx','FBX 三维模型'],['7b5c727466','rtf','RTF 文档']
 ])if(hex(h))return kind(e,l,'文件头 '+h.slice(0,12).toUpperCase()+(h.length>12?'…':''),a)
 if(hex('00000100')&&b.length>21&&v.getUint16(4,true)>0&&v.getUint32(18,true)<file.size)return kind('ico','Windows 图标','ICO 图像目录')
 if(hex('00010000')&&b.length>28&&v.getUint16(4)>0&&/^[\w ]{4}$/.test(s.slice(12,16)))return kind('ttf','TrueType 字体','sfnt 字体表')
 if(ascii('BM')&&b.length>=26&&v.getUint32(10,true)<file.size)return kind('bmp','BMP 位图','BM 像素数据偏移')
 if(/^AC10\d\d/.test(s))return kind('dwg','AutoCAD 图纸',s.slice(0,6))
 if(/%PDF-\d\.\d/.test(s.slice(0,1024)))return /IllustratorPrivateData|AIPrivateData/.test(s)?kind('ai','Illustrator 文档','PDF 兼容 · AI 私有数据','pdf'):kind('pdf','PDF 文档','PDF 文件头，可能包含兼容设计稿','ai')
 if(ascii('%!PS'))return s.includes('Adobe_Illustrator')?kind('ai','Illustrator 文档','PostScript · Illustrator','eps'):kind(s.slice(0,100).includes('EPSF')?'eps':'ps','PostScript 文档','%!PS 标记','ai')
 if(ascii('ustar',257))return kind('tar','TAR 归档','ustar 标记')
 if(b.length>=84&&v.getUint32(80,true)>0&&v.getUint32(80,true)*50+84===file.size)return kind('stl','二进制 STL 模型','三角面数与长度相符')
 const txt=new TextDecoder().decode(b).trimStart()
 if(/^ISO-10303-21\s*;/i.test(txt))return kind('step','STEP 三维模型','ISO-10303-21','stp')
 if(/^(?:0\s+SECTION\s+2\s+|AutoCAD Binary DXF)/i.test(txt))return kind('dxf','DXF 图纸','DXF 段标记')
 if(/^solid\b[^]*?\bfacet\s+normal\b/i.test(txt))return kind('stl','STL 模型','solid · facet normal')
 if(/^ply\s+format\s+(ascii|binary_)/.test(txt))return kind('ply','PLY 模型','PLY 格式标记')
 let markup=txt.replace(/^<\?xml[^>]+>\s*/i,'')
 for(let i=0;i<64;i++){
  if(markup.startsWith('<!--')){
   const end=markup.indexOf('-->')
   if(end<0)break
   markup=markup.slice(end+3).trimStart()
  }else if(/^<!doctype svg\b/i.test(markup))markup=markup.replace(/^<!DOCTYPE svg[^>]*>\s*/i,'')
  else break
 }
 if(/^<svg[\s>]/i.test(markup))return kind('svg','SVG 矢量图','SVG 根元素')
 if(/^\{/.test(txt)&&/"asset"\s*:\s*\{[^}]*"version"\s*:/.test(txt)&&/"(nodes|meshes|scenes)"\s*:/.test(txt))return kind('gltf','glTF 模型','glTF 模型结构')
 return unknown()
}
