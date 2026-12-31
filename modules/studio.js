// Local vector artwork and small, stateless UI components.
export function studioOpen(f,open,disabled,videos=false){
 const option=(mode,caption,d)=>f.jsxs('button',{
  className:mode==='files'?'primary':'outline',disabled,
  title:caption+(mode==='files'?' (Ctrl + O)':''),'aria-label':caption,onClick:()=>videos&&mode==='files'?playMovie():open(mode),
  children:[f.jsx('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.65,strokeLinejoin:'round',strokeLinecap:'round','aria-hidden':true,children:f.jsx('path',{d})}),f.jsx('span',{children:caption})]
 },mode)
 return f.jsxs(f.Fragment,{children:[
  option('files',videos?'打开视频或工程':'打开文件','M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 14h6m-3-3v6'),
 ]})
}
let currentNav
export function studioMark(element){
 if(!element)return
 const old=currentNav;currentNav=element
 if(!old?.isConnected||old===element)return
 const delta=old.offsetTop-element.offsetTop
 element.style.setProperty('--move-from',Math.max(-84,Math.min(84,delta))+'px')
}
// Artwork is inline so the layers animate separately without loading another resource.
const studioArt=`<svg viewBox="0 0 360 240" fill="none" xmlns="http://www.w3.org/2000/svg" stroke-linejoin="round" stroke-linecap="round">
 <defs>
  <linearGradient id="st-back" x1="0" x2=".4" y2="1"><stop stop-color="#717277"/><stop offset=".5" stop-color="#39393d"/><stop offset="1" stop-color="#171719"/></linearGradient>
  <linearGradient id="st-silver" x1="0" x2=".94" y2=".9"><stop stop-color="#fff"/><stop offset=".4" stop-color="#dbdbdd"/><stop offset="1" stop-color="#737478"/></linearGradient>
  <linearGradient id="st-face" x1=".58" y1="0" x2=".67" y2="1"><stop stop-color="#545558"/><stop offset=".12" stop-color="#444548"/><stop offset=".61" stop-color="#27272a"/><stop offset="1" stop-color="#19191b"/></linearGradient>
  <linearGradient id="st-edge" x1=".12" x2=".6" y2="1"><stop stop-color="#fff"/><stop offset=".25" stop-color="#d7d7d8"/><stop offset=".5" stop-color="#919194"/><stop offset=".9" stop-color="#414144"/><stop offset="1" stop-color="#77777a"/></linearGradient>
  <linearGradient id="st-line" x1="0" x2="1" y2="0"><stop stop-color="#fff" stop-opacity=".12"/><stop offset=".5" stop-color="#eee"/><stop offset="1" stop-color="#fff" stop-opacity=".07"/></linearGradient>
  <radialGradient id="st-shadow"><stop stop-color="#000" stop-opacity=".8"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  <pattern id="st-grid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M0 10V0H10" stroke="#ffffff" stroke-opacity=".18" stroke-width=".8"/></pattern>
  <clipPath id="st-crop"><rect x="132" y="20" width="96" height="105" rx="5"/></clipPath>
  <path id="st-lid" d="M55 111Q54 99 67 99H145Q154 99 160 105L169 113Q174 118 182 118H293Q305 118 303 131L293 204Q292 216 279 216H80Q68 216 67 204Z"/>
 </defs>
 <ellipse cx="180" cy="218" rx="164" ry="17" fill="url(#st-shadow)"/>
 <path d="M67 199 61 85Q60 74 72 74H283Q297 74 296 87L294 199Z" fill="url(#st-back)" stroke="url(#st-edge)" stroke-width="1.4"/>
 <g class="st-card st-left"><g transform="rotate(-15 137 145)">
  <rect x="96" y="40" width="96" height="117" rx="7" fill="url(#st-silver)" stroke="#fff"/>
  <text x="110" y="86" font-family="Georgia,serif" font-size="40" fill="#222225">Aa</text>
  <path stroke="#555559" stroke-width="2" d="M111 99h61m-61 9h47m-47 9h56"/></g></g>
 <g class="st-card st-right"><g transform="rotate(15 220 145)">
  <rect x="171" y="40" width="96" height="117" rx="7" fill="#28292c" stroke="#d0d1d4" stroke-width="1.3"/>
  <rect x="172" y="41" width="94" height="115" rx="6" fill="url(#st-grid)"/>
  <g transform="translate(232 81)" stroke="#eeeef0" stroke-width="1.2"><path d="M0-25 22-12V13L0 26-22 13V-12Z" fill="#c7c8ce" fill-opacity=".09"/><path d="M-22-12 0 1 22-12M0 1V26"/><path d="M0-25V0L-22 13M0 0 22 13" stroke-dasharray="2 3" opacity=".48"/></g></g></g>
 <g class="st-card st-main"><g transform="rotate(-3 180 120)">
  <rect x="128" y="16" width="104" height="121" rx="8" fill="#eeeef0" stroke="#fff"/>
  <g clip-path="url(#st-crop)"><rect x="132" y="20" width="96" height="105" fill="#171719"/><image href="/prints.png" width="226" height="169.5" x="67" y="-8" transform="rotate(-6 180 73)"/></g>
 </g></g>
 <g class="st-lid">
  <use href="#st-lid" fill="#131315" stroke="#111113" stroke-width="3" transform="translate(0 3)"/>
  <use href="#st-lid" fill="url(#st-face)" stroke="url(#st-edge)" stroke-width="1.5"/>
  <path d="M60 112Q59 104 68 104H145Q151 104 157 109L166 117Q172 123 182 123H292" stroke="url(#st-line)" opacity=".38"/>
  <path d="M78 213H281" stroke="url(#st-line)" opacity=".26"/>
  <g transform="translate(180 166) scale(1 .93)" stroke="url(#st-silver)" stroke-width="2.3"><path d="M0-17 20-7 0 3 -20-7Z" fill="#fff" fill-opacity=".09"/><path d="M-19 1 0 11 19 1M-19 9 0 19 19 9"/></g>
 </g>
</svg>`
export function studioFolder(f){
 return f.jsx('span',{className:'st-folder',dangerouslySetInnerHTML:{__html:studioArt}})
}

// Persist the two library panels independently. Keep full-screen viewers separate.
function PanelToggle({react,jsx,side}){
 const key='vp.panel.'+side
 const [shown,setShown]=react.useState(()=>localStorage.getItem(key)!=='off')
 const label=(shown?'收起':'展开')+(side==='left'?'左侧导航':'文件信息')
 return jsx.jsx('button',{className:'st-panel-'+side,'aria-label':label,title:label,'aria-expanded':shown,
  onClick:()=>{setShown(!shown);localStorage.setItem(key,shown?'off':'on')},
  children:jsx.jsx('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true,
   children:jsx.jsx('path',{d:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z'+(side==='left'?'M9 4v16':'M15 4v16')})})
 })
}
export function studioToggle(jsx,react,side){return jsx.jsx(PanelToggle,{jsx,react,side})}
