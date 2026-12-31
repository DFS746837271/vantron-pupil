// File signature inspection and native drop routing.
let extraTool
const byteLabel=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB'
function extraFiles(win,accept,note){
 const input=win.querySelector('.vx-picker')
 input.onchange=()=>{const batch=Array.from(input.files);input.value='';if(batch.length)accept(batch)}
 win.querySelectorAll('.vx-select').forEach(el=>el.onclick=()=>input.click())
 win.ondragover=e=>e.preventDefault()
 win.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length)accept(Array.from(e.dataTransfer.files))}
 extraTool=()=>note('请点击「选择文件」，可选择任意后缀的文件')
 win.addEventListener('close',()=>{extraTool=null},{once:true})
}
const vxName=(file,kind)=>{
 let raw=file.name.replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'_')
 let stem=raw.replace(/\.(?:tmp|temp|download|part|bin|dat|crdownload)$/i,'')
 if(stem===raw||kind.aliases.includes(stem.split('.').pop().toLowerCase()))stem=stem.replace(/\.[^.]+$/,'')
 return (stem.slice(0,148).trim()||'文件')+'-识别.'+kind.ext
}
const vxFileIcon='<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linejoin="round"><path d="M5 2.5h9l5 5v14H5zM14 3v5h5M8 13h8m-8 4h5"/></svg>'
function inspectDialog(){
 const win=toolDialog('inspect','真实文件格式识别','inspect',
 '<div class="vx-content"><input class="vx-picker" multiple type="file" hidden>'+
 '<div class="vx-zero"><div class="vx-emblem">'+sym('inspect')+'</div><b>识别文件内容</b><small>支持无后缀、后缀错误及 .temp 等文件</small><button class="vx-select vt-primary">'+sym('plus')+'选择文件</button></div>'+
 '<div class="vx-bar" hidden><button class="vx-select">'+sym('plus')+'选择文件</button><span class="vx-count"></span><button class="vx-clear">清空</button></div>'+
 '<div class="vx-files" hidden></div><div class="vx-foot"><span class="vx-note" role="status">本机识别，原文件保留</span><button hidden class="vx-zip vt-primary">打包另存</button></div></div>')
 const $=q=>win.querySelector(q),list=$('.vx-files'),note=s=>$('.vx-note').textContent=s
 const results=[]
 let reading=false
 async function read(files){
  if(reading){note('请等待当前识别完成');return}
  reading=true;$('.vx-zero').hidden=true;list.hidden=$('.vx-bar').hidden=false
  $('.vx-clear').disabled=$('.vx-zip').disabled=true
  for(const file of files){
   if(!win.open)break
   const row=document.createElement('div')
   row.className='vx-file'
   row.innerHTML='<div class="vx-glyph">'+vxFileIcon+'</div><div class="vx-brief"><b></b><small></small></div><div class="vx-guess"><b>正在识别…</b><small></small></div><span class="vx-tag"></span><button disabled>另存为</button>'
   list.append(row)
   const q=t=>row.querySelector(t)
   q('b').textContent=file.name;q('b').title=file.name
   const ext=file.name.lastIndexOf('.')>0?file.name.split('.').pop().toLowerCase():''
   q('small').textContent=(ext?'.'+ext:'无后缀')+'　'+byteLabel(file.size)
   let kind
   try{kind=await identifyFormat(file)}catch{kind=sigKind('','读取失败','请检查文件和读取权限','',false)}
   const match=kind.ext&&kind.aliases.includes(ext),ok=kind.safe&&!!kind.ext&&!match
   const label=kind.ext&&!kind.label.toLowerCase().startsWith(kind.ext)?kind.ext.toUpperCase()+' · '+kind.label:kind.label
   q('.vx-guess b').textContent=label;q('.vx-guess b').title=label
   q('.vx-guess small').textContent=kind.proof;q('.vx-guess small').title=kind.proof
   q('.vx-tag').textContent=!kind.safe?'需核对':match?'一致':ext?'后缀不符':'缺少后缀'
   if(ok){
    row.classList.add('vx-wrong')
    const name=vxName(file,kind),button=q('button')
    button.disabled=false;button.title=name;button.textContent='另存 .'+kind.ext
    button.onclick=async()=>{try{await saveAs(name,async()=>file,note)}catch(e){note(e.message)}}
    results.push({name,blob:file})
   }else q('button').style.visibility='hidden'
   $('.vx-count').textContent=list.children.length+' 个文件'
  }
  reading=false;$('.vx-clear').disabled=$('.vx-zip').disabled=false
  $('.vx-zip').hidden=results.length<2
  note(results.length?results.length+' 项可另存 · 仅更正后缀，文件内容不变':'已完成 · 不确定的格式请核对源文件')
 }
 $('.vx-clear').onclick=()=>{results.length=0;list.replaceChildren();$('.vx-zero').hidden=false;$('.vx-zip').hidden=$('.vx-bar').hidden=list.hidden=true;note('本机识别，原文件保留')}
 $('.vx-zip').onclick=async()=>{
  const all=new Set(),snapshot=results.slice()
  if(snapshot.reduce((n,r)=>n+r.blob.size,0)>134217728){note('总计超过 128 MB，请分批或单独另存');return}
  const entries=snapshot.map(r=>{
   let i=1,n=r.name
   while(all.has(n.toLowerCase()))n=r.name.replace(/(\.[^.]+)$/,()=>'-'+(++i)+r.name.slice(r.name.lastIndexOf('.')))
   all.add(n.toLowerCase());return {name:n,blob:r.blob}
  })
  try{await saveAs('格式识别.zip',()=>archive(entries),note)}catch(e){note(e.message)}
 }
 extraFiles(win,read,note)
}
