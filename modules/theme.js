
// Load before the React shell mounts. A single preference feeds the title bar,
// settings and the decorative canvas, including other open WebViews.
const themeKey='vp.desk.theme'
const themeRoot=document.documentElement
const themeListeners=new Set()
const getTheme=()=>themeRoot.dataset.theme
function subscribeTheme(cb){themeListeners.add(cb);return ()=>themeListeners.delete(cb)}
// Keep the last requested palette while WebView2 captures the previous frame.
// A second click during a sweep is applied after it, without interrupting a frame.
let requestedTheme='dark',themeSweep=null,themeSource=null
function commitTheme(next){
 if(next===getTheme())return
 themeRoot.classList.add('vp-theme-change')
 themeRoot.dataset.theme=next
 themeListeners.forEach(fn=>fn())
 requestAnimationFrame(()=>requestAnimationFrame(()=>themeRoot.classList.remove('vp-theme-change')))
}
function applyTheme(value,source){
 requestedTheme=value==='light'?'light':'dark'
 themeSource=source
 if(themeSweep||requestedTheme===getTheme())return
 if(!source||!document.startViewTransition||document.hidden||
    themeRoot.classList.contains('reduce-motion')||matchMedia('(prefers-reduced-motion: reduce)').matches){
  commitTheme(requestedTheme)
  return
 }
 const box=source.getBoundingClientRect()
 const next=requestedTheme
 themeRoot.style.setProperty('--vp-x',box.width?box.left+box.width/2+'px':'50%')
 themeRoot.style.setProperty('--vp-y',box.height?box.top+box.height/2+'px':'50%')
 if(document.querySelector('.ds-hero canvas'))dsScene(next)
 themeRoot.classList.add('vp-theme-sweep')
 const finish=()=>{
  themeSweep=null
  themeRoot.classList.remove('vp-theme-sweep')
  themeRoot.style.removeProperty('--vp-x')
  themeRoot.style.removeProperty('--vp-y')
  if(requestedTheme!==getTheme())applyTheme(requestedTheme,themeSource)
  else themeSource=null
 }
 try{
  themeSweep=document.startViewTransition(()=>commitTheme(next))
  themeSweep.ready.catch(()=>{})
  themeSweep.finished.then(finish,()=>{commitTheme(requestedTheme);finish()})
 }catch{
  commitTheme(requestedTheme)
  finish()
 }
}
try{applyTheme(localStorage.getItem(themeKey))}catch{applyTheme('dark')}
window.addEventListener('storage',e=>{if(e.key===themeKey)applyTheme(e.newValue)})
let themeSync=Promise.resolve()
function selectTheme(next,source){
 if(next===requestedTheme)return
 applyTheme(next,source)
 try{localStorage.setItem(themeKey,next)}catch{}
 // Mirror the user's choice even when a transition is still pending.
 themeSync=themeSync.then(()=>fetch(findUrl,{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action:'theme',q:next}),signal:AbortSignal.timeout(3000)})).catch(()=>{})
}
// Both outlines share five cubic segments. The upper-right arc curves inward
// as the disc grows, turning it into a crescent without replacing the SVG.
const sunOutline='M12 7.2C13.27 7.2 14.49 7.71 15.39 8.61C16.29 9.51 16.8 10.73 16.8 12C16.8 14.65 14.65 16.8 12 16.8C9.35 16.8 7.2 14.65 7.2 12C7.2 9.35 9.35 7.2 12 7.2Z'
const moonOutline='M9.6 3.25C8.72 6.16 9.56 9.65 11.8 11.9C14.05 14.15 17.65 15.05 20.8 14.2C19.85 18.02 16.32 21 12 21C7.03 21 3 16.97 3 12C3 7.84 5.72 4.32 9.6 3.25Z'
function themeIcon(f,value){
 const sun=value==='light'
 return f.jsxs('svg',{viewBox:'0 0 24 24',width:19,height:19,fill:'none',stroke:'currentColor',strokeWidth:1.65,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true,'data-orb':sun?'sun':'moon',
  children:[
   f.jsx('path',{className:'vp-orb',d:sun?sunOutline:moonOutline}),
   f.jsx('path',{className:'vp-rays',d:'M12 1.65v2.4m0 15.9v2.4M1.65 12h2.4m15.9 0h2.4M4.68 4.68l1.7 1.7m11.24 11.24 1.7 1.7M4.68 19.32l1.7-1.7m11.24-11.24 1.7-1.7'}),
   f.jsx('path',{className:'vp-star',d:'M17 3.1v5.8M14.1 6h5.8'})
  ]})
}
export function ThemeButton({f,R,settings=false}){
 const current=R.useSyncExternalStore(subscribeTheme,getTheme)
 if(settings)return f.jsxs('div',{className:'vp-theme-row',children:['界面主题',
  f.jsx('div',{role:'group','aria-label':'界面主题',children:['light','dark'].map(value=>f.jsxs('button',{
   type:'button','aria-pressed':value===current,onClick:e=>selectTheme(value,e.currentTarget),children:[themeIcon(f,value),value==='light'?'浅色':'黑色']},value))})]})
 const to=current==='light'?'dark':'light'
 const label=to==='light'?'切换到浅色主题':'切换到黑色主题'
 return f.jsx('button',{type:'button',className:'vp-theme-toggle',title:label,'aria-label':label,onClick:e=>selectTheme(requestedTheme==='dark'?'light':'dark',e.currentTarget),children:themeIcon(f,current)})
}

// Sample decoded artwork only. Never bake the paper into document pixels,
// cached thumbnails, colour conversion or exported files.
export const isCorel=file=>file.kind==='CDR'||file.kind==='CMX'
export function setCorelPaper(img){
 const probe=document.createElement('canvas')
 let paper='white',sparse=false
 try{
  const scale=256/Math.max(img.naturalWidth,img.naturalHeight)
  probe.width=Math.max(1,Math.round(img.naturalWidth*scale))
  probe.height=Math.max(1,Math.round(img.naturalHeight*scale))
  const g=probe.getContext('2d',{willReadFrequently:true})
  g.drawImage(img,0,0,probe.width,probe.height)
  const pixels=g.getImageData(0,0,probe.width,probe.height).data
  let alpha=0,pale=0,ink=0
  for(let i=0;i<pixels.length;i+=4){
   const a=pixels[i+3]
   if(!a)continue
   const y=(pixels[i]*54+pixels[i+1]*183+pixels[i+2]*19)/256
   alpha+=a
   if(y>178)pale+=a
   if(y<55)ink+=a
  }
  if(alpha&&pale>alpha*.65)paper='charcoal'
  sparse=alpha>0&&alpha<probe.width*probe.height*255*.035&&(pale>.98*alpha||ink>.98*alpha)
 }catch{}finally{probe.width=0}
 img.dataset.paper=paper
 img.classList.toggle('vp-hairline',sparse)
}
