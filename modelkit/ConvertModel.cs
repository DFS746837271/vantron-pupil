using System;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;

internal static class ConvertModel {
 internal static bool Extract(string archive,string exe,bool rvt){
  string tar=Path.Combine(Environment.SystemDirectory,"tar.exe");
  if(!File.Exists(tar)||!File.Exists(archive))return false;
  string args="-xOf \""+archive+"\" "+Path.GetFileName(exe);
  long length=rvt?26266624:479606784;
  var expected=rvt?"6F1180BCF1ABB9B2961851B32830F516B0A43F34D390BC3095B0E92B0F806568":"6363DCDE92D91BA174DABD47ACB9DE19C7D8BA387B6B9E5BBADE890A0E34A0A0";
  using(var dst=new FileStream(exe,FileMode.CreateNew,FileAccess.Write,FileShare.None,65536))
  using(var hash=SHA256.Create())
  using(var proc=Process.Start(new ProcessStartInfo(tar,args){UseShellExecute=false,RedirectStandardOutput=true,WorkingDirectory=Path.GetDirectoryName(exe),CreateNoWindow=true})){
   try{
    var input=proc.StandardOutput.BaseStream;
    byte[] buffer=new byte[131072];
    int count;
    while((count=input.Read(buffer,0,buffer.Length))>0){
     if(dst.Position+count>length)return false;
     hash.TransformBlock(buffer,0,count,null,0);
     dst.Write(buffer,0,count);
    }
    hash.TransformFinalBlock(buffer,0,0);
    return proc.WaitForExit(5000)&&proc.ExitCode==0&&dst.Position==length&&BitConverter.ToString(hash.Hash).Replace("-","")==expected;
   }finally{if(!proc.HasExited){proc.Kill();proc.WaitForExit(2000);}}
  }
 }
 internal static Stream Read(string file){
  var ext=MediaTypes.Ext(file);
  bool rvt=ext=="rvt"||ext=="rfa";
  if(!rvt&&!MediaTypes.Has("3dm pln 3dxml 3dxc ad_prt ad_asm brp c3d model cgr ckd sdpc sdac dgn dwf dwfx easm eprt ifczip ipn m3d a3d plasticity pla prc pvz scdoc scdocx dsco shapr skb slvs solidcraft par psm stpz stpa stpx stpxz topprt topasm u3d vda vwx wire xmt_bin xmt_txt z3 z3prt z3asm sldprt sldasm prt asm catpart catproduct ipt iam f3d f3z sat sab x_t x_b jt fcstd nwd nwc skp ifc igs iges brep usd usda usdc usdz",ext))return null;
  var baseDir=AppDomain.CurrentDomain.BaseDirectory;
  string folder=Path.Combine(Path.GetTempPath(),"VantronModel-"+Guid.NewGuid().ToString("N"));
  Directory.CreateDirectory(folder);
  try{
   string exe=Path.Combine(folder,rvt?"rvt-gltf.exe":"cadmpeg.exe"),target=Path.Combine(folder,rvt?"part.glb":"part.step");
   if(!Extract(Path.Combine(baseDir,rvt?"rvt.tar.xz":"cad.tar.xz"),exe,rvt))return null;
   string args=(rvt?"":"convert ")+"\""+file+"\" -o \""+target+"\"";
   using(var proc=Process.Start(new ProcessStartInfo(exe,args){UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=folder})){
    if(!proc.WaitForExit(90000)){proc.Kill();proc.WaitForExit(3000);return null;}
    if(proc.ExitCode!=0||!File.Exists(target)||new FileInfo(target).Length>384L*1048576)return null;
   }
   string spool=folder+(rvt?".glb":".step");
   File.Move(target,spool);
   try{return new FileStream(spool,FileMode.Open,FileAccess.Read,FileShare.Read|FileShare.Delete,65536,FileOptions.DeleteOnClose|FileOptions.SequentialScan);}
   catch{File.Delete(spool);throw;}
  }catch{return null;}
  finally{
   try{
    foreach(string p in Directory.GetFiles(folder))File.Delete(p);
    Directory.Delete(folder);
   }catch{}
  }
 }
}
