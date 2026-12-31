using System;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Collections.Generic;

internal static class CorelPreview {
 const int MiB=1024*1024;
 // Bound the central directory before ZipArchive allocates the entry list.
 // Only classic, single-volume ZIPs are supported by this preview reader.
 static bool DirectoryOK(FileStream file){
  byte[] tail=new byte[65557];
  file.Position=file.Length-tail.Length;
  for(int pos=0;pos<tail.Length;){
   int read=file.Read(tail,pos,tail.Length-pos);
   if(read<=0)return false;
   pos+=read;
  }
  for(int i=tail.Length-22;i>=0;i--){
   if(tail[i]!=80||BitConverter.ToUInt32(tail,i)!=0x06054b50)continue;
   int count=BitConverter.ToUInt16(tail,i+10);
   long size=BitConverter.ToUInt32(tail,i+12),start=BitConverter.ToUInt32(tail,i+16);
   return BitConverter.ToUInt16(tail,i+20)==tail.Length-i-22&&
     BitConverter.ToUInt32(tail,i+4)==0&&BitConverter.ToUInt16(tail,i+8)==count&&
     count>0&&count<=8192&&size<=2*MiB&&start+size==file.Length-tail.Length+i;
  }
  return false;
 }
 static byte[] Bytes(ZipArchiveEntry entry,int max){
  if(entry==null||entry.Length<=0||entry.Length>max||entry.CompressedLength>max+1024)return null;
  using(var s=entry.Open()){
   var data=new byte[(int)entry.Length];
   for(int n=0;n<data.Length;){
    int read=s.Read(data,n,data.Length-n);
    if(read==0)return null;
    n+=read;
   }
   return s.ReadByte()==-1?data:null;
  }
 }
 static int BigEndian(byte[] b,int i){
  return b[i]<<24|b[i+1]<<16|b[i+2]<<8|b[i+3];
 }
 static object Frame(ZipArchiveEntry entry,int pages,bool overview,bool alternate){
  try{
   var b=Bytes(entry,4*MiB);
   if(b==null||b.Length<45||BitConverter.ToUInt64(b,0)!=0x0a1a0a0d474e5089UL||
      BigEndian(b,8)!=13||BigEndian(b,12)!=0x49484452||BigEndian(b,b.Length-8)!=0x49454e44)return null;
   int w=BigEndian(b,16),h=BigEndian(b,20);
   if(w<=0||h<=0||w>8192||h>8192||w*h>16000000)return null;
   return new {ok=true,data=Convert.ToBase64String(b),width=w,height=h,pages,overview,alternate};
  }catch(InvalidDataException){return null;}
 }
 public static object Read(Query q){
  try{
   if(q.media==null||q.media.Length!=1||!MediaTypes.Local(q.media[0])||MediaTypes.Ext(q.media[0])!="cdr")
    return new {error="请从本地磁盘打开 CDR 文件"};
   using(var stream=new FileStream(q.media[0],FileMode.Open,FileAccess.Read,FileShare.Read)){
    if(stream.Length<=80L*MiB)return new {error="文件已变化，请刷新后重新打开"};
    if(!DirectoryOK(stream))return new {error="此大型 CDR 不支持内嵌预览，请用 CorelDRAW 打开"};
    stream.Position=0;
    using(var zip=new ZipArchive(stream,ZipArchiveMode.Read)){
     var type=Bytes(zip.GetEntry("mimetype"),128);
     if(type==null||!Encoding.ASCII.GetString(type).Trim().Equals("application/x-vnd.corel.zcf.draw.document+zip",StringComparison.OrdinalIgnoreCase))
      return new {error="未识别到 CorelDRAW 文档标记"};
     var pictures=new Dictionary<string,ZipArchiveEntry>(StringComparer.OrdinalIgnoreCase);
     foreach(var e in zip.Entries)
      if(e.FullName.StartsWith("previews/",StringComparison.OrdinalIgnoreCase))pictures[e.FullName]=e;
     ZipArchiveEntry thumb,page;
     pictures.TryGetValue("previews/thumbnail.png",out thumb);
     int pages=0;
     while(pictures.ContainsKey("previews/page"+(pages+1)+".png"))pages++;
     if(q.page>=Math.Max(pages,1))return new {error="该页没有内嵌预览"};
     pictures.TryGetValue("previews/page"+(q.page+1)+".png",out page);
     // A single-page document can have artwork outside the print page.
     // On multipage documents preserve page order, never substitute another page.
     bool overview=pages<=1&&thumb!=null&&(page==null||q.q!="page");
     bool alternate=pages==1&&thumb!=null;
     var frame=Frame(overview?thumb:page,Math.Max(pages,1),overview,alternate);
     if(frame==null&&alternate)frame=Frame(overview?page:thumb,1,!overview,false);
     if(frame!=null)return frame;
     return new {error="缺少可用的内嵌预览，请用 CorelDRAW 打开或导出 PDF"};
    }
   }
  }catch(Exception){return new {error="无法读取 CDR 内嵌预览，请检查文件是否完整或被占用"};}
 }
}
