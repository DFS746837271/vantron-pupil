using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Security.Cryptography;

// Rendered previews only. The key changes when the file is replaced or edited.
internal static class ScanCache {
 static readonly string Root=Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA")??Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"VantronPupil","ScanThumbs");
 static string Key(string file){
  var f=new FileInfo(file);
  using(var hash=SHA256.Create()){
   byte[] key=Encoding.UTF8.GetBytes(f.FullName.ToUpperInvariant()+"\n"+f.Length+"\n"+f.LastWriteTimeUtc.Ticks);
   return Path.Combine(Root,BitConverter.ToString(hash.ComputeHash(key)).Replace("-","")+".thumb");
  }
 }
 internal static byte[] Load(string file){
  try{
   var key=Key(file);
   if(File.Exists(key)&&new FileInfo(key).Length<=90000)return File.ReadAllBytes(key);
  }catch{}
  return null;
 }
 internal static void Trim(int keep){
  try{
   var dir=new DirectoryInfo(Root);
   if(!dir.Exists||(dir.Attributes&FileAttributes.ReparsePoint)!=0)return;
   foreach(var f in dir.GetFiles("*.thumb").Where(f=>f.Name.Length==70&&f.Name.Take(64).All(Uri.IsHexDigit)).OrderByDescending(f=>f.LastWriteTimeUtc).Skip(keep))
    try{f.Delete();}catch(IOException){}
  }catch{}
 }
 internal static void Save(string file,byte[] bytes){
  try{
   if(bytes.Length<4||bytes.Length>90000||bytes[0]!=255||bytes[1]!=216||bytes[2]!=255||!MediaTypes.Local(file))return;
   if((Directory.CreateDirectory(Root).Attributes&FileAttributes.ReparsePoint)!=0)return;
   using(var stream=new FileStream(Key(file),FileMode.CreateNew,FileAccess.Write,FileShare.None))
    stream.Write(bytes,0,bytes.Length);
   Trim(256);
  }catch{}
 }
}
