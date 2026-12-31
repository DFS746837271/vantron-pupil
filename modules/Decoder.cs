using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Text;
using System.Runtime.InteropServices;
using System.Drawing;
using System.Drawing.Imaging;
using System.Threading;

internal sealed class Decoder : IDisposable {
 const string Lib="libvlc.dll";
 const CallingConvention C=CallingConvention.Cdecl;
 [DllImport(Lib,CallingConvention=C)] static extern IntPtr libvlc_new(int n,IntPtr[] argv);
 [DllImport(Lib,CallingConvention=C)] static extern void libvlc_release(IntPtr p);
 [DllImport(Lib,CallingConvention=C)] static extern IntPtr libvlc_media_new_path(IntPtr v,byte[] path);
 [DllImport(Lib,CallingConvention=C)] static extern void libvlc_media_add_option(IntPtr m,string option);
 [DllImport(Lib,CallingConvention=C)] static extern void libvlc_media_release(IntPtr m);
 [DllImport(Lib,CallingConvention=C)] static extern IntPtr libvlc_media_player_new_from_media(IntPtr m);
 [DllImport(Lib,CallingConvention=C)] static extern void libvlc_media_player_release(IntPtr p);
 [DllImport(Lib,CallingConvention=C)] static extern int libvlc_media_player_play(IntPtr p);
 [DllImport(Lib,CallingConvention=C)] static extern void libvlc_media_player_stop(IntPtr p);
 [DllImport(Lib,CallingConvention=C)] static extern void libvlc_media_player_set_pause(IntPtr p,int pause);
 [DllImport(Lib,CallingConvention=C)] static extern int libvlc_media_player_get_state(IntPtr p);
 [DllImport(Lib,CallingConvention=C)] static extern long libvlc_media_player_get_length(IntPtr p);
 [DllImport(Lib,CallingConvention=C)] static extern long libvlc_media_player_get_time(IntPtr p);
 [DllImport(Lib,CallingConvention=C)] static extern void libvlc_media_player_set_time(IntPtr p,long ms);
 [DllImport(Lib,CallingConvention=C)] static extern int libvlc_audio_set_volume(IntPtr p,int value);
 [DllImport(Lib,CallingConvention=C)] static extern void libvlc_audio_set_mute(IntPtr p,int mute);
 [DllImport(Lib,CallingConvention=C)] static extern IntPtr libvlc_video_get_track_description(IntPtr p);
 [DllImport(Lib,CallingConvention=C)] static extern void libvlc_track_description_list_release(IntPtr p);
 [DllImport(Lib,CallingConvention=C)] static extern int libvlc_video_set_track(IntPtr p,int id);
 [DllImport(Lib,CallingConvention=C)] static extern int libvlc_video_get_track(IntPtr p);
 [DllImport(Lib,CallingConvention=C)] static extern int libvlc_video_get_size(IntPtr p,uint track,out uint w,out uint h);
 internal Size Original {
  get{uint w,h;if(Active&&libvlc_video_get_size(player,0,out w,out h)==0&&w>0&&h>0&&w<=32768&&h<=32768)return new Size((int)w,(int)h);
   return new Size(sourceW,sourceH);}
 }
 [UnmanagedFunctionPointer(C)] delegate IntPtr LockFn(IntPtr opaque,IntPtr planes);
 [UnmanagedFunctionPointer(C)] delegate void UnlockFn(IntPtr opaque,IntPtr pic,IntPtr planes);
 [UnmanagedFunctionPointer(C)] delegate void ShowFn(IntPtr opaque,IntPtr pic);
 [UnmanagedFunctionPointer(C)] delegate uint FormatFn(ref IntPtr opaque,IntPtr chroma,ref uint w,ref uint h,IntPtr pitches,IntPtr lines);
 [UnmanagedFunctionPointer(C)] delegate void CleanFn(IntPtr opaque);
 [DllImport(Lib,CallingConvention=C)] static extern void libvlc_video_set_callbacks(IntPtr p,LockFn l,UnlockFn u,ShowFn d,IntPtr o);
 [DllImport(Lib,CallingConvention=C)] static extern void libvlc_video_set_format_callbacks(IntPtr p,FormatFn f,CleanFn c);
 readonly LockFn take;
 readonly UnlockFn put;
 readonly ShowFn show;
 readonly FormatFn setup;
 readonly CleanFn free;
 readonly object gate=new object();
 IntPtr lib,player;
 internal int[] pixels;
 internal int width,height,sourceW,sourceH;
 internal volatile int serial;
 internal bool Active {get{return player!=IntPtr.Zero;}}
 internal int State {get{return Active?libvlc_media_player_get_state(player):0;}}
 internal long Length {get{return Active?Math.Max(0,libvlc_media_player_get_length(player)):0;}}
 internal long Clock {get{return Active?Math.Max(0,libvlc_media_player_get_time(player)):0;}set{if(Active)libvlc_media_player_set_time(player,Math.Max(0,value));}}
 internal void Pause(bool pause){if(Active)libvlc_media_player_set_pause(player,pause?1:0);}
 internal void Volume(int v){if(Active){libvlc_audio_set_volume(player,v);libvlc_audio_set_mute(player,v==0?1:0);}}
 internal List<int> Tracks(){
  var ids=new List<int>();if(!Active)return ids;
  IntPtr first=libvlc_video_get_track_description(player);
  if(first!=IntPtr.Zero){
   for(var p=first;p!=IntPtr.Zero;p=Marshal.ReadIntPtr(p,16)){int id=Marshal.ReadInt32(p);if(id>=0)ids.Add(id);}
   libvlc_track_description_list_release(first);
  }
  return ids;
 }
 internal int Track {get{return Active?libvlc_video_get_track(player):-1;}set{if(Active)libvlc_video_set_track(player,value);}}
 // Each native output owns its own aligned buffer, including during a track change.
 sealed class Buffer {
  internal IntPtr storage,aligned;
  internal int w,h,originalW,originalH;
 }
 static Buffer Get(IntPtr o){return (Buffer)GCHandle.FromIntPtr(o).Target;}
 uint Format(ref IntPtr o,IntPtr chroma,ref uint w,ref uint h,IntPtr pitch,IntPtr lines){
  if(w<1||h<1||w>32768||h>32768)return 0;
  double scale=Math.Min(1,Math.Min(1920.0/w,1200.0/h));
  var b=new Buffer{originalW=(int)w,originalH=(int)h};
  b.w=Math.Max(8,((int)Math.Round(w*scale)+7)&~7);b.h=Math.Max(2,(int)Math.Round(h*scale));
  int rows=(b.h+31)&~31;
  try{b.storage=Marshal.AllocHGlobal(b.w*rows*4+32);}catch{return 0;}
  b.aligned=new IntPtr((b.storage.ToInt64()+31)&~31L);
  o=GCHandle.ToIntPtr(GCHandle.Alloc(b));w=(uint)b.w;h=(uint)b.h;
  Marshal.WriteInt32(chroma,0x32335652);Marshal.WriteInt32(pitch,b.w*4);Marshal.WriteInt32(lines,rows);
  return 1;
 }
 internal Decoder(){
  string[] args={"--no-video-title-show","--no-osd","--ignore-config","--no-sub-autodetect-file","--no-metadata-network-access","--no-plugins-cache","--quiet"};
  IntPtr[] argv=args.Select(Marshal.StringToHGlobalAnsi).ToArray();
  try{lib=libvlc_new(argv.Length,argv);}finally{foreach(var p in argv)Marshal.FreeHGlobal(p);}
  if(lib==IntPtr.Zero)throw new Exception("视频解码组件初始化失败");
  setup=Format;
  take=(o,planes)=>{Marshal.WriteIntPtr(planes,Get(o).aligned);return IntPtr.Zero;};
  put=(o,pic,planes)=>{
   var b=Get(o);
   lock(gate){
    if(width!=b.w||height!=b.h){width=b.w;height=b.h;pixels=new int[width*height];}
    sourceW=b.originalW;sourceH=b.originalH;
    Marshal.Copy(b.aligned,pixels,0,pixels.Length);serial++;
   }
  };
  show=(o,pic)=>{};
  free=o=>{if(o!=IntPtr.Zero){Marshal.FreeHGlobal(Get(o).storage);GCHandle.FromIntPtr(o).Free();}};
 }
 // A fragmented MP4 may interleave separate timecode fragments with
 // video. The VLC 3 MP4 reader can stall or replay earlier fragments.
 // Walk only top-level headers so embedded strings cannot select a reader.
 internal static bool FragmentedMp4(string path){
  if(!string.Equals(Path.GetExtension(path),".mp4",StringComparison.OrdinalIgnoreCase))return false;
  try{
   using(var stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete))
   using(var reader=new BinaryReader(stream)){
    bool movie=false;
    for(int i=0;i<128&&stream.Length-stream.Position>=8;i++){
     long offset=stream.Position;
     ulong length=0;
     for(int n=0;n<4;n++)length=(length<<8)|reader.ReadByte();
     string box=Encoding.ASCII.GetString(reader.ReadBytes(4));
     if(i==0&&box!="ftyp")return false;
     if(length==1){
      length=0;
      for(int n=0;n<8;n++)length=(length<<8)|reader.ReadByte();
     }
     if(length<(ulong)(stream.Position-offset)||length>(ulong)(stream.Length-offset))return false;
     if(box=="moov")movie=true;
     if(box=="moof")return movie;
     stream.Position=offset+(long)length;
    }
   }
  }catch(IOException){}catch(UnauthorizedAccessException){}
  return false;
 }
 internal void Play(string path,int volume){
  Stop();
  var media=libvlc_media_new_path(lib,Encoding.UTF8.GetBytes(path+"\0"));
  if(media==IntPtr.Zero)throw new InvalidDataException();
  if(FragmentedMp4(path)){
   libvlc_media_add_option(media,":demux=avformat");
   libvlc_media_add_option(media,":avformat-format=mov");
  }
  player=libvlc_media_player_new_from_media(media);libvlc_media_release(media);
  if(!Active)throw new InvalidDataException();
  libvlc_video_set_callbacks(player,take,put,show,IntPtr.Zero);
  libvlc_video_set_format_callbacks(player,setup,free);
  Volume(volume);
  if(libvlc_media_player_play(player)<0)throw new InvalidDataException();
 }
 internal void Stop(){
  if(Active){libvlc_media_player_stop(player);libvlc_media_player_release(player);player=IntPtr.Zero;}
  lock(gate){serial=0;width=height=0;pixels=null;}
 }
 internal bool Copy(ref int[] frame,out int w,out int h,out int id){
  lock(gate){
   w=width;h=height;id=serial;
   if(pixels==null)return false;
   if(frame==null||frame.Length!=pixels.Length)frame=new int[pixels.Length];
   Array.Copy(pixels,frame,pixels.Length);return true;
  }
 }
 public void Dispose(){Stop();if(lib!=IntPtr.Zero){libvlc_release(lib);lib=IntPtr.Zero;}GC.KeepAlive(this);}
}

// Inverse lookup for a perspective viewport. Evaluate geometry only after
// a view change. Reuse the lookup and subpixel weights across video frames.
internal sealed class Projection {
 internal const int W=960,H=540,Planet=4;
 internal double yaw,pitch,angle=88;
 internal int mode; // flat, equirectangular, single / dual fisheye, little planet
 internal int[] output;
 int[] map;
 ushort[] weights;
 bool dirty=true;
 int sw,sh,builtMode;
 internal void Reset(){
  yaw=mode==Planet?90:0;pitch=mode==Planet?-6:0;angle=mode==Planet?80:88;dirty=true;
 }
 internal void Rotate(double dx,double dy,double dz){
  yaw=((yaw+dx)%360+360)%360;pitch=Math.Max(-86,Math.Min(86,pitch+dy));
  angle=Math.Max(35,Math.Min(115,angle+dz));dirty=true;
 }

 // Heuristic for a small, low-centred planet in a landscape export. Look for
 // circular edges around the ground and radial structures farther out, in
 // several different directions. Never change normal playback on detection.
 static int Gray(int c){return ((c>>16&255)*77+(c>>8&255)*150+(c&255)*29)>>8;}
 internal static bool LooksLikePlanet(int[] src,int w,int h){
  if(src==null||h<120||w<1.2*h||w>2.5*h)return false;
  int d=Math.Max(1,(int)Math.Round(h/180.0)),step=Math.Max(1,h/180);
  var sum=new double[16];var mass=new double[16];
  for(int y=d;y<h-d;y+=step)for(int x=d;x<w-d;x+=step){
   double dx=x-w*.5,dy=y-h*.67,r2=dx*dx+dy*dy,rr=r2/(h*(double)h);
   bool outer=rr>.42*.42;
   if(!outer&&(rr<.135*.135||rr>.26*.26))continue;
   int i=y*w+x,gx=Gray(src[i+d])-Gray(src[i-d]),gy=Gray(src[i+d*w])-Gray(src[i-d*w]);
   int mag=gx*gx+gy*gy;if(mag<225)continue;
   double dot=dx*gx+dy*gy,weight=Math.Min(100,Math.Sqrt(mag));
   int cell=((int)((Math.Atan2(dy,dx)+Math.PI)*4/Math.PI)%8)+(outer?8:0);
   sum[cell]+=(2*dot*dot/(r2*mag)-1)*weight;mass[cell]+=weight;
  }
  int ring=0,spokes=0;
  for(int n=0;n<8;n++){
   if(mass[n]>600&&sum[n]>.10*mass[n])ring++;
   if(mass[n+8]>1200&&sum[n+8]<-.065*mass[n+8])spokes++;
  }
  return ring>=5&&spokes>=4;
 }

 // The crop fits a circle of radius min(w,h)/2. Its missing spherical cap
 // must stay outside the viewport. Maximise the pole dot product on each
 // edge analytically so even a narrow cut-out between corners is avoided.
 static double Edge(double a,double g,double s,double span){
  double t=g<=0?(a<0?-span:span):Math.Max(-span,Math.Min(span,a*s/g));
  return (a*t+g)/Math.Sqrt(s+t*t);
 }
 static bool Fits(double p,double cy,double sy,double tx,double ty,double st,double ct,double limit){
  double sp=Math.Sin(p),cp=Math.Cos(p);
  double a=sy*st,b=ct*cp+st*cy*sp,c=ct*sp-st*cy*cp;
  if(c>0&&Math.Abs(a)<=tx*c&&Math.Abs(b)<=ty*c)return false;
  return Edge(a,c+Math.Abs(b)*ty,1+ty*ty,tx)<limit &&
         Edge(b,c+Math.Abs(a)*tx,1+tx*tx,ty)<limit;
 }
 static double SafePitch(double p,double cy,double sy,double f,double st,double ct,double k,double bound){
  double tx=.5*W/f,ty=.5*H/f,limit=(bound*bound-k*k)/(bound*bound+k*k);
  double lo=-Math.PI/2,hi=Math.PI/2;
  for(int n=0;n<15;n++){
   double mid=(lo+hi)*.5;
   if(Fits(mid,cy,sy,tx,ty,st,ct,limit))lo=mid;else hi=mid;
  }
  return Math.Min(p,lo);
 }
 void Build(int w,int h){
  sw=w;sh=h;builtMode=mode;dirty=false;
  if(output==null){output=new int[W*H];map=new int[W*H];weights=new ushort[W*H];}
  double ya=yaw*Math.PI/180,pi=pitch*Math.PI/180;
  double cy=Math.Cos(ya),sy=Math.Sin(ya),f=0.5*W/Math.Tan(angle*Math.PI/360);
  // Tilted stereographic projection. Approximate horizon radius and
  // vertical offset in units of the short side of the exported frame.
  const double radiusFraction=.265,offset=.165;
  double st=offset/radiusFraction,ct=Math.Sqrt(1-st*st),k=radiusFraction*ct*Math.Min(w,h);
  if(mode==Planet)pi=SafePitch(pi,cy,sy,f,st,ct,k,.495*Math.Min(w,h));
  double cp=Math.Cos(pi),sp=Math.Sin(pi);
  System.Threading.Tasks.Parallel.For(0,H,y=>{
   double a=(H*.5-y-.5)/f,b=a*cp+sp,z=cp-a*sp;
   for(int x=0;x<W;x++){
    double xx=(x+.5-W*.5)/f,px=xx*cy+z*sy,pz=z*cy-xx*sy;
    double u,v;
    int index=y*W+x;
    if(mode==1){
     u=(.5+Math.Atan2(px,pz)/(2*Math.PI))*w;
     v=(.5-Math.Atan2(b,Math.Sqrt(px*px+pz*pz))/Math.PI)*h;
    }else if(mode==Planet){
     double scale=k/(Math.Sqrt(1+a*a+xx*xx)-b*ct+pz*st);
     u=w*.5+px*scale;v=h*.5-(pz*ct+b*st)*scale;
    }else{
     bool back=pz<0;double radius=Math.Sqrt(px*px+b*b);
     if(back&&mode==2){map[index]=-1;continue;}
     double r=Math.Atan2(radius,Math.Abs(pz))/Math.PI*Math.Min(mode==3?w*.5:w,h)/Math.Max(radius,1e-9);
     u=(mode==3?(back?.75:.25):.5)*w+(back?-px:px)*r;
     v=h*.5-b*r;
     map[index]=Math.Max(0,Math.Min(h-1,(int)v))*w+Math.Max(0,Math.Min(w-1,(int)u));
     continue;
    }
    // Wrap only longitude in equirectangular video, never a planet crop.
    u-=.5;v=Math.Max(0,Math.Min(h-1,v-.5));
    if(mode==1){if(u<0)u+=w;else if(u>=w)u-=w;}
    else u=Math.Max(0,Math.Min(w-1,u));
    int ix=(int)u,iy=(int)v;
    map[index]=iy*w+ix;
    weights[index]=(ushort)(((int)((v-iy)*256)<<8)|(int)((u-ix)*256));
   }
  });
 }
 static int Mix(int a,int b,int t){
  unchecked{
   int rb=((a&0xff00ff)*(256-t)+(b&0xff00ff)*t);
   int g=(a&0xff00)*(256-t)+(b&0xff00)*t;
   return ((rb>>8)&0xff00ff)|((g>>8)&0xff00);
  }
 }
 internal int[] Apply(int[] data,int w,int h){
  if(mode==0)return data;
  if(dirty||builtMode!=mode||sw!=w||sh!=h)Build(w,h);
  if(mode==1||mode==Planet){
   System.Threading.Tasks.Parallel.For(0,16,row=>{
    for(int i=row*(W*H/16),end=i+W*H/16;i<end;i++){
     int p=map[i],q=p+1;
     if(q%w==0)q=mode==1?q-w:p;
     int dy=p<data.Length-w?w:0,tx=weights[i]&255,ty=weights[i]>>8;
     output[i]=Mix(Mix(data[p],data[q],tx),Mix(data[p+dy],data[q+dy],tx),ty);
    }
   });
  }else for(int i=0;i<map.Length;i++)output[i]=map[i]<0?0:data[map[i]];
  return output;
 }
}
