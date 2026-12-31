using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;

internal static class MediaTypes {
 internal const string Pictures="jpg jpeg png webp bmp gif avif tif tiff heic heif";
 internal const string Documents="pdf psd psb ai svg svgz cdr cmx eps";
 internal const string CAD="dwg dxf";
 internal const string NativeModels="glb gltf obj stl ply fbx 3mf step stp blend max c4d";
 internal const string ModelReaders="vox 3dm skp ifc igs iges brep fcstd 3ds ma mb abc usd usda usdc usdz dae kmz x3d wrl amf gcode las laz e57 pcd splat spz nwd nwc pln x_t x_b sat jt geo bgeo sldprt prt catpart ipt f3d rvt sldasm asm catproduct iam f3z sab rfa 3dxml 3dxc ad_prt ad_asm brp c3d model cgr ckd sdpc sdac dgn dwf dwfx easm eprt ifczip ipn m3d a3d plasticity pla prc pvz scdoc scdocx dsco shapr skb slvs solidcraft par psm stpz stpa stpx stpxz topprt topasm u3d vda vwx wire xmt_bin xmt_txt z3 z3prt z3asm";
 internal const string ModelContainers="drs ztl zpr hip dsf duf zprj uasset unity prefab ls ls1 ls2 ls3 ls4 ls5 ls6 ls7 ls8 ls9 ls10 ls11 ls12 ls2023 ls2024 ls2025 ls2026";
 internal const string More="indd idml fig xd sketch procreate clip kra xcf afdesign afphoto plt hpgl nc cnc tap dst pes jef exp vp3 pec lbrn lbrn2 art dcs ps ofd cr2 cr3 nef nrw arw raf dng rw2 orf exr hdr tga dds jxl jp2 ico cur doc docx xls xlsx csv ppt pptx ppsx wps et dps xmind mm vsd vsdx drawio txt md rtf mogrt srt ass vtt zip rar 7z tar ard cf2 cff2 ddes dxb cdrt cdt abr pat csh aco ase grd psdt ait indt cpt afpub pub sla svga lottie pag apng tgs riv swf hus xxx sew vip pcs shv plx zpac plot wpt ett dpt dotx xltx potx docm xlsm pptm odt ods odp epub mobi azw3 eml msg djvu xps oxps caj jfif jpe jxr icns pnm ppm pgm pbm pfm qoi dpx cin crw sr2 srf pef iiq 3fr fff ctb photon sl1 slc gz tgz bz2 xz cab zst lzh iso";
 internal const string Extensions=ModelReaders+" "+ModelContainers+" "+More;
 internal static bool Draft(string path){
  string n=Path.GetFileName(path);
  return string.Equals(n,"draft_content.json",StringComparison.OrdinalIgnoreCase)||string.Equals(n,"draft_info.json",StringComparison.OrdinalIgnoreCase);
 }
 internal static string ResolveProject(string path){
  if(string.IsNullOrWhiteSpace(path)||path.Length<3||path[1]!=':'||!Directory.Exists(path))return path;
  try{
   if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)return path;
   foreach(var name in new[]{"draft_content.json","draft_info.json"})if(Local(Path.Combine(path,name)))return Path.Combine(path,name);
   if(Ext(path)=="dra")return Directory.EnumerateFiles(path,"*.drp").FirstOrDefault(Local)??path;
  }catch{}
  return path;
 }
 internal const string Models=NativeModels+" "+Extensions;
 static bool AnimatedAvif(string path){
  if(Ext(path)!="avif"||!Local(path))return false;
  try{
   using(var f=File.OpenRead(path)){
    byte[] b=new byte[128];int n=f.Read(b,0,b.Length);
    if(n<16||BitConverter.ToUInt32(b,4)!=0x70797466)return false;
    int end=Math.Min(n,System.Net.IPAddress.NetworkToHostOrder(BitConverter.ToInt32(b,0)));
    for(int i=8;i+4<=end;i+=4)if(i!=12&&BitConverter.ToUInt32(b,i)==0x73697661)return true;
   }
  }catch{}
  return false;
 }
 internal static bool Extra(string path){return !String.IsNullOrEmpty(path)&&path.IndexOfAny(Path.GetInvalidPathChars())<0&&(Has(Extensions,Ext(path))||AnimatedAvif(path)||(Ext(path)=="json"&&!Draft(path)));}
 internal const string Fonts="ttf otf ttc woff woff2";
 internal const string Movies="mp4 mov webm mkv avi m4v flv f4v asf wmv wtv dvr-ms mpg mpeg mpe m1v m2v m2p vob ts mts m2ts m2t mpegts trp mxf dv dif mod tod 3gp 3g2 3gpp 3gpp2 rm rmvb ogm ogv ogg divx xvid qt amv nut y4m ivf h264 avc 264 h265 hevc 265 mjpeg mjpg m4s mp3 wav flac m4a";
 internal const string Camera="osv lrf lrv insv insp 360 thm";
 internal const string Projects="prproj pproj aep aepx aet aetx drp dra veg fcpxml sesx aup3";
 internal static readonly HashSet<string> All=new HashSet<string>((Movies+" "+Camera+" "+Projects).Split(' '),StringComparer.OrdinalIgnoreCase);
 internal static bool Has(string types,string ext){return (" "+types+" ").Contains(" "+ext+" ");}
 internal static string Ext(string path){return Path.GetExtension(path).TrimStart('.').ToLowerInvariant();}
 internal static bool Accept(string file){return !string.IsNullOrWhiteSpace(file)&&file.Length<32767&&file.IndexOfAny(Path.GetInvalidPathChars())<0&&(All.Contains(Ext(file))||Draft(file));}
 internal static bool Project(string file){return Draft(file)||Has(Projects,Ext(file));}
 internal static bool Still(string file){return Has("jpg jpeg png bmp insp thm",Ext(file));}
 internal static bool Source(string file){return (Accept(file)&&!Project(file))||Still(file);}
 internal static bool Local(string file){
  if(string.IsNullOrEmpty(file)||file.Length<4||file[1]!=':'||file[2]!='\\'||file.IndexOf(':',2)>=0)return false;
  try{
   var kind=new DriveInfo(file.Substring(0,3)).DriveType;
   if(kind!=DriveType.Fixed&&kind!=DriveType.Removable&&kind!=DriveType.CDRom)return false;
   return File.Exists(file)&&!File.GetAttributes(file).HasFlag(FileAttributes.ReparsePoint);
  }catch{return false;}
 }
 internal static string Filters(string list){return string.Join(";",list.Split(' ').Distinct().Select(x=>"*."+x));}
}

// Only this one user preference is shared with the separate WinForms player.
internal static class PlayerTheme {
 static string Pref {
  get {
   string local=Environment.GetEnvironmentVariable("LOCALAPPDATA");
   if(String.IsNullOrWhiteSpace(local))local=Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
   return Path.Combine(local,"VantronPupil","appearance.txt");
  }
 }
 internal static void Save(string value){
  if(value!="light"&&value!="dark")throw new ArgumentException();
  var path=Pref;
  Directory.CreateDirectory(Path.GetDirectoryName(path));
  File.WriteAllText(path,value);
 }
 internal static bool Light(){
  try{
   var file=new FileInfo(Pref);
   return file.Exists&&file.Length<=16&&File.ReadAllText(file.FullName)=="light";
  }catch{return false;}
 }
}
