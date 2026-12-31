using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Collections.Generic;
using System.Xml.Linq;

// Read only basic AE item links and layer times. No expression, script or plug-in execution.
internal sealed partial class Playlist {
 sealed class AeItem {
  internal int kind,id;
  internal string file;
  internal readonly List<byte[]> layers=new List<byte[]>();
  internal void Record(string type,byte[] data){
   if(type=="idta"&&data.Length>=20){kind=data[0]*256+data[1];id=Big(data,16);}
   if(type=="ldta"&&data.Length>=44&&layers.Count<500)layers.Add(data);
  }
 }
 static int Big(byte[] b,int i){return b[i]<<24|b[i+1]<<16|b[i+2]<<8|b[i+3];}
 static long Ms(byte[] b,int i){int den=Big(b,i+4);return den>0?(long)Big(b,i)*1000/den:long.MinValue;}
 void AeName(AeItem item,string text){
  if(item==null||item.kind!=7||text.Length>8192)return;
  string name=Link(text.Trim('\0',' ','\r','\n'));
  if(name!=null&&item.file==null)item.file=name;
  var match=attr.Match(text);
  if(match.Success){
   name=Link(System.Net.WebUtility.HtmlDecode(match.Groups[1].Value));
   if(name!=null)item.file=name;
  }
 }
 void ReadChunks(byte[] bytes,int left,int right,AeItem current,List<AeItem> records,int depth){
  if(depth>48||records.Count>30000)return;
  for(int i=left;i<=right-8;){
   int len=Big(bytes,i+4),start=i+8;
   if(len<0||len>right-start)return;
   string type=Encoding.ASCII.GetString(bytes,i,4);
   if(type=="LIST"&&len>=4){
    AeItem child=current;
    if(Encoding.ASCII.GetString(bytes,start,4)=="Item"){child=new AeItem();records.Add(child);}
    ReadChunks(bytes,start+4,start+len,child,records,depth+1);
   }else if(current!=null){
    if((type=="idta"||type=="ldta")&&len>=20){
     var buf=new byte[Math.Min(64,len)];Array.Copy(bytes,start,buf,0,buf.Length);current.Record(type,buf);
    }else if(type=="Utf8"&&len<=8192)AeName(current,Encoding.UTF8.GetString(bytes,start,len));
   }
   i=start+len+(len&1);
  }
 }
 void AeXml(XDocument doc,List<AeItem> records){
  foreach(var obj in doc.Descendants().Where(x=>x.Name.LocalName=="Item").Take(30000)){
   var item=new AeItem();records.Add(item);
   foreach(var chunk in obj.Descendants().Where(x=>x.Ancestors().FirstOrDefault(p=>p.Name.LocalName=="Item")==obj)){
    string type=chunk.Name.LocalName;
    if(type=="idta"||type=="ldta"){
     string hex=Tag(chunk,"bdata");
     if(hex.Length<40)continue;
     var buf=new byte[Math.Min(64,hex.Length/2)];
     try{for(int i=0;i<buf.Length;i++)buf[i]=Convert.ToByte(hex.Substring(2*i,2),16);item.Record(type,buf);}catch(FormatException){}
    }else if(type=="string"||type=="Utf8")AeName(item,chunk.Value);
    else if(type=="fileReference")AeName(item,Tag(chunk,"fullpath"));
   }
  }
 }
 void AeCuts(List<AeItem> records){
  var footage=new Dictionary<int,string>();
  foreach(var item in records)if(item.kind==7&&item.id>0&&item.file!=null)footage[item.id]=item.file;
  foreach(var comp in records.Where(r=>r.kind==4)){
   var cuts=new List<Tuple<long,Piece>>();
   foreach(var l in comp.layers){
    if(items.Count+cuts.Count>=500)break;
    string path;
    if(!footage.TryGetValue(Big(l,40),out path))continue;
    long start=Ms(l,12),a=Ms(l,20),b=Ms(l,28);
    if(start==long.MinValue||a<0||b<=a||b-a>86400000)continue;
    cuts.Add(Tuple.Create(start+a,new Piece(path,"AE 素材时序 · 合成 "+(series+1)){start=a,span=b-a,series=series+1}));
   }
   if(cuts.Count>0){series++;items.AddRange(cuts.OrderBy(x=>x.Item1).Select(x=>x.Item2));}
  }
 }
}
