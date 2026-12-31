import {inflateSync,strFromU8} from 'fflate'
const xml=s=>{
 if(s.length>8*1048576||/<!ENTITY/i.test(s))throw Error('文档过大或包含特殊实体')
 const doc=new DOMParser().parseFromString(s,'application/xml')
 if(doc.querySelector('parsererror'))throw Error('文档结构无法识别')
 return doc
}
const tags=(d,k)=>Array.from(d.getElementsByTagNameNS('*',k))
const collate=(a,b)=>a.name.localeCompare(b.name,'en',{numeric:true})
function csv(s){
 const rows=[],sep=s.split('\n',1)[0].includes('\t')?'\t':','
 let v='',row=[],q=false
 for(let i=0;i<=s.length&&rows.length<500;i++){
  const c=s[i]??'\n'
  if(c==='"'){if(q&&s[i+1]==='"'){v+='"';i++}else q=!q}
  else if(!q&&(c===sep||c==='\n')){
   if(row.length<50)row.push(v.trimEnd());v=''
   if(c==='\n'){rows.push(row);row=[]}
  }else if(v.length<2048)v+=c
 }
 return rows
}
function legacySheet(a){
 const d=new DataView(a.buffer,a.byteOffset,a.length),rows=[],strings=[]
 let count=0
 for(let i=0;i+4<=a.length&&count<10000;){
  const code=d.getUint16(i,true),size=d.getUint16(i+2,true);i+=4
  if(i+size>a.length)break
  const u=k=>d.getUint16(i+k,true)
  if(code===252){
   for(let j=8;j+3<=size&&strings.length<12000;){
    const n=u(j),flags=a[i+j+2],wide=flags&1;j+=3
    if(flags&12||j+n*(1+wide)>size)break
    strings.push(new TextDecoder(wide?'utf-16le':'windows-1252').decode(a.subarray(i+j,i+j+n*(1+wide))))
    j+=n*(1+wide)
   }
  }
  if(code===10&&count)break
  if(size>=10&&u(0)<500&&u(2)<50&&[253,515,638,6].includes(code)){
   let val
   if(code===253)val=strings[d.getUint32(i+6,true)]
   else if(code===638){
    const n=d.getInt32(i+6,true),v=new DataView(new ArrayBuffer(8))
    v.setInt32(4,n&~3,true);val=(n&2?n>>2:v.getFloat64(0,true))/(n&1?100:1)
   }else if(size>=14)val=d.getFloat64(i+6,true)
   if(val!=null&&!Number.isNaN(val)){(rows[u(0)]??=[])[u(2)]=val;count++}
  }
  i+=size
 }
 return rows.filter(Boolean)
}
async function legacy(a,table,body){
 if(a[0]!==208||a[1]!==207)throw Error('不支持的旧版容器')
 const mod=await import('cfb'),cfb=mod.default||mod,doc=cfb.read(a,{type:'array'})
 const stream=name=>{const data=doc.FileIndex.find(x=>x.name===name)?.content;return data&&new Uint8Array(data)}
 const sheet=stream('Workbook')||stream('Book')
 if(sheet&&table(legacySheet(sheet)))return '旧版工作表 · 部分单元格'
 const word=stream('WordDocument'),ppt=stream('PowerPoint Document')
 if(word){
  const view=new DataView(word.buffer,word.byteOffset,word.length),start=view.getUint32(24,true),end=view.getUint32(28,true)
  if(view.getUint16(10,true)&256)throw Error('加密文档')
  const data=word.subarray(start,Math.min(end,start+2000000))
  if(data.length){
   const ascii=data.filter((c,i)=>i<1000&&c>31&&c<127).length
   const enc=ascii>700?'windows-1252':'utf-16le'
   if(body(new TextDecoder(enc).decode(data).replaceAll('\r','\n')))return '旧版文档 · 文本节选'
  }
 }
 const raw=ppt||stream('VisioDocument')||stream('Contents')||stream('CONTENT')
 if(raw){
  const lines=[]
  for(const start of [0,1]){
   const text=new TextDecoder('utf-16le').decode(raw.subarray(start,8000000))
   for(const m of text.matchAll(/[\u4e00-\u9fffA-Za-z0-9，。！？：；（）《》、_.\- ]{4,}/g)){
    if(/[a-zA-Z\u4e00-\u9fff]{2}/.test(m[0]))lines.push(m[0])
    if(lines.length>1000)break
   }
   if(lines.length)break
  }
  if(body(lines.join('\n')))return '可读文本片段 · 顺序可能不完整'
 }
 throw Error('无法提取旧版文档正文')
}
function rtf(s){
 return s.replace(/\{\\(?:fonttbl|colortbl|stylesheet|pict|object)\b[^{}]*\}/g,'').replace(/\\(par|line)\b/g,'\n').replace(/\\tab\b/g,'\t')
 .replace(/\\u(-?\d+)\??/g,(_,n)=>String.fromCharCode(+n&65535))
 .replace(/(?:\\'[a-f\d]{2})+/ig,t=>new TextDecoder(/ansicpg936/.test(s)?'gbk':'windows-1252').decode(Uint8Array.from(t.match(/[a-f\d]{2}/gi),v=>parseInt(v,16))))
 .replace(/\\[a-z]+-?\d* ?/gi,'').replace(/[{}]/g,'')
}
export async function documentView(x,ui){
 const {paper,el,note,bytes,decode,members}=ui
 let left=400000
 function body(t){
  const s=t.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').trim().slice(0,left)
  if(!s)return false
  left-=s.length;el('section',s);return true
 }
 function table(rows){
  if(!rows.length)return false
  const tbl=el('table')
  tbl.style.minWidth=Math.min(5000,Math.max(...rows.slice(0,500).map(r=>r.length))*120)+'px'
  paper.style.overflow='auto'
  let used=0
  for(const row of rows.slice(0,500)){
   const tr=el('tr',null,tbl)
   for(const v of row.slice(0,50)){
    if(++used>10000)return true
    el('td',String(v??'').slice(0,1024),tr)
   }
  }
  return true
 }
 note('只读内容预览 · 省略复杂排版，不执行公式或宏')
 if(['txt','md','srt','ass','vtt','rtf','csv','drawio','mm'].includes(x)){
  const t=decode(await bytes('source',12*1048576))
  if(x==='csv'){table(csv(t));return '表格 · 最多 500 行'}
  if(x==='mm'||x==='drawio'){
   const d=xml(t)
   if(x==='mm')body(tags(d,'node').map(n=>n.getAttribute('TEXT')).join('\n'))
   else{
    const pages=tags(d,'diagram')
    for(const page of pages.length?pages.slice(0,30):[d]){
     let tree=page
     if(page!==d&&!page.children.length){
      const a=Uint8Array.from(atob(page.textContent.trim()),c=>c.charCodeAt(0))
      tree=xml(decodeURIComponent(strFromU8(inflateSync(a,{out:new Uint8Array(4*1048576)}))))
     }
     body(tags(tree,'mxCell').map(n=>(n.getAttribute('value')||'').replace(/<[^>]+>/g,' ')).join('\n'))
    }
   }
   if(!paper.childElementCount)throw Error('无可读节点')
   return '节点文字'
  }
  body(x==='rtf'?rtf(t):t)
  note('纯文本预览 · 最多 40 万字符');return x==='rtf'?'RTF 文本':'文本'
 }
 let pack
 try{pack=await members()}catch{return legacy(await bytes('source',20*1048576),table,body)}
 const {files,xml:read}=pack
 const find=re=>files.filter(f=>re.test(f.name)).sort(collate)
 const first=re=>find(re)[0]
 const doc=first(/^word\/document.xml$/i)
 if(doc){
  const d=xml(await read(doc))
  const s=tags(d,'p').map(p=>tags(p,'t').map(n=>n.textContent).join('')).join('\n')
  if(body(s))return '文档正文'
 }
 const sheets=find(/^xl\/worksheets\/sheet\d+\.xml$/i)
 if(sheets.length){
  const shared=first(/^xl\/sharedStrings\.xml$/i)
  const strings=shared?tags(xml(await read(shared)),'si').map(n=>n.textContent):[]
  const bar=el('nav'),pick=el('select',null,bar)
  for(const f of sheets.slice(0,50))el('option','工作表 '+(pick.length+1),pick)
  const cache=new Map()
  async function view(){
   const idx=pick.selectedIndex
   for(const n of paper.querySelectorAll('table,section'))n.remove()
   try{
    if(!cache.has(idx)){
     const d=xml(await read(sheets[idx])),rows=[]
     for(const r of tags(d,'row').slice(0,500)){
      const row=[]
      for(const c of tags(r,'c').slice(0,50)){
       let col=0
       for(const ch of c.getAttribute('r')?.match(/^[A-Z]+/)?.[0]||'')col=26*col+ch.charCodeAt(0)-64
       if(col>50)continue
       const t=c.getAttribute('t'),v=tags(c,'v')[0]?.textContent||''
       row[col?col-1:row.length]=String(t==='s'?strings[+v]??'':t==='inlineStr'?tags(c,'t').map(n=>n.textContent).join(''):v).slice(0,1024)
      }
      rows.push(row)
     }
     if(cache.size>=3)cache.delete(cache.keys().next().value)
     cache.set(idx,rows)
    }
    if(idx===pick.selectedIndex&&!table(cache.get(idx)))body('空工作表')
   }catch{body('此表过大或无法读取，请用其他应用打开。')}
  }
  pick.onchange=view;await view();note('最多显示前 500 行、50 列、1 万个单元格 · 数值按文件缓存显示')
  return '工作表'
 }
 if(x==='xmind'&&first(/^content\.json$/i)){
  const tree=JSON.parse(await read(first(/^content\.json$/i))),lines=[]
  const visit=(node,n=0)=>{
   if(!node||n>50||lines.length>10000)return
   if(node.title)lines.push('　'.repeat(n)+node.title)
   for(const list of Object.values(node.children||{}))if(Array.isArray(list))for(const child of list)visit(child,n+1)
  }
  for(const sheet of tree)visit(sheet.rootTopic)
  if(body(lines.join('\n')))return '思维导图大纲'
 }
 if(x==='sketch'){
  const preview=first(/previews\/.*\.png$/i)
  if(preview&&await ui.showImage(await pack.read(preview)))return '内嵌预览'
 }
 if(['odt','ods','odp','epub','xps','oxps'].includes(x)){
  const chapters=find(x==='epub'?/\.x?html?$/i:x.endsWith('xps')?/\.fpage$/i:/^content\.xml$/i)
  for(const f of chapters.slice(0,60)){
   if(!left||f.size>4*1048576)break
   const d=xml(await read(f))
   const nodes=d.querySelectorAll('p,h,h1,h2,h3,li,Glyphs')
   body(Array.from(nodes,n=>n.getAttribute('UnicodeString')||n.textContent).join('\n'))
  }
  if(paper.querySelector('section'))return '正文节选 · 省略排版'
  throw Error('未找到可读正文')
 }
 const pages=find(/^(ppt\/slides\/slide\d+\.xml|visio\/pages\/page\d+\.xml|stories\/story_.*\.xml|.*pages\/page_\d+\/content\.xml|content\.xml)$/i)
 for(const f of pages.slice(0,80)){
  if(!left)break
  const d=xml(await read(f)),parts=[]
  for(const k of ['t','TextCode','Text','Content','title'])for(const n of tags(d,k))parts.push(n.textContent)
  if(parts.length){if(pages.length>1)el('h3','第 '+(pages.indexOf(f)+1)+' 页 / 节');body(parts.join('\n'))}
 }
 if(!paper.querySelector('section'))throw Error('未找到文档正文')
 return '文字提取 · 最多 80 页或节'
}
