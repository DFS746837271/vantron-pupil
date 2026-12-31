export async function headers(x,{el,decode,note,prefix}){
 const a=await prefix(8192),v=new DataView(a.buffer),s=decode(a.subarray(0,128))
 const u=i=>v.getUint32(i,true),f=i=>v.getFloat32(i,true)
 function describe(title,summary){
  el('h3',title);el('section',summary)
  note('文件参数 · 未渲染内容')
  return '文件参数'
 }
 if(x==='slc'&&s.includes('-SLCVER')){
  return describe('SLC 切片',decode(a.subarray(0,Math.min(2048,a.indexOf(26)===-1?128:a.indexOf(26)))).replace(/\s+-([A-Z])/g,'\n-$1'))
 }
 if(['ctb','photon'].includes(x)&&[0x12fd0019,0x12fd0086].includes(u(0))){
  return describe('光固化打印参数',u(52)+' × '+u(56)+' px\n'+u(68)+' 层　·　层高 '+Number(f(32).toFixed(4))+' mm')
 }
 if(x==='psdt'&&s.startsWith('8BPS'))return describe('Photoshop 模板',v.getUint32(18)+' × '+v.getUint32(14)+' px · '+v.getUint16(22)+' 位 · '+v.getUint16(12)+' 通道')
 if(x==='abr'&&[1,2,6,7,10].includes(v.getUint16(0)))return describe('Photoshop 笔刷','版本 '+v.getUint16(0)+(v.getUint16(0)<3?' · '+v.getUint16(2)+' 支':''))
 if(x==='grd'&&s.startsWith('8BGR'))return describe('Photoshop 渐变','版本 '+v.getUint16(4))
 if(x==='csh'&&s.startsWith('cush'))return describe('自定义形状','版本 '+v.getUint32(4)+' · '+v.getUint32(8)+' 个形状')
 if(x==='pat'&&s.startsWith('8BPT'))return describe('Photoshop 图案',v.getUint32(6)+' 个图案')
 if(x==='djvu'&&s.startsWith('AT&TFORM')){
  const i=s.indexOf('INFO')
  if(i>0&&i<90)return describe('DjVu 页面',v.getUint16(i+8)+' × '+v.getUint16(i+10)+' px')
 }
 if(['mobi','azw3'].includes(x)&&decode(a.subarray(60,68))==='BOOKMOBI')return describe('电子书',decode(a.subarray(0,32)).split('\0')[0]+' · '+v.getUint16(76)+' 条记录')
 if(x==='pag'&&s.startsWith('PAG'))return describe('PAG 动画','文件版本 '+a[3])
 if(x==='riv'&&s.startsWith('RIVE')&&a[4]<128&&a[5]<128)return describe('Rive 动画','文件版本 '+a[4]+'.'+a[5])
 if(['hus','vip'].includes(x)&&[0x00c8af5b,0x0190fc5d].includes(u(0)))return describe('刺绣参数',u(4)+' 针 · '+u(8)+' 色')
 if(x==='ait'&&s.startsWith('%PDF-'))return describe('Illustrator 模板','兼容 PDF '+s.slice(5,8))
}
