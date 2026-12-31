using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;
using System.Diagnostics;

internal sealed class Query {
 public string[] media {get;set;}
 public string q {get;set;}
 public string drive {get;set;}
 public string format {get;set;}
 public string kind {get;set;}
 public bool paths {get;set;}
 public int page {get;set;}
 public string sort {get;set;}
 public bool desc {get;set;}
 public string action {get;set;}
 public string dir {get;set;}
 public string name {get;set;}
 public bool folder {get;set;}
}
internal sealed class Result {
 public int total,page;
 public long ms;
 public Row[] rows;
 public object state;
 public Dictionary<string,int> formats;
}
internal sealed class Row {
 public string name,dir,date,stamp;
 public bool folder,link,preview,openable;
 public long size;
}
internal sealed partial class Catalog {
 const int PageSize=60;
 static readonly string[] Formats=(" "+MediaTypes.Pictures+" "+MediaTypes.Documents+" "+MediaTypes.CAD+" "+MediaTypes.Models+" "+MediaTypes.Fonts+" "+MediaTypes.Movies+" "+MediaTypes.Camera+" "+MediaTypes.Projects).Split(' ');
 static readonly Dictionary<string,ushort> Codes=Enumerable.Range(1,Formats.Length-1).ToDictionary(i=>Formats[i],i=>checked((ushort)i),Paths);
 static ushort FormatCode(string name){
  int dot=name.LastIndexOf('.');
  ushort id;
  return dot>=0&&name.Length-dot<=16&&Codes.TryGetValue(name.Substring(dot+1),out id)?id:(ushort)0;
 }
 internal static bool Previewable(string name){return FormatCode(name)!=0;}
 // Only hand known data files to the shell. Programs, scripts and shortcuts remain locate-only.
 static readonly HashSet<string> Documents=new HashSet<string>((
  "xls xlsx xlsb xlsm xlt xltx ods et csv tsv doc docx docm dot dotx rtf odt wps wpt " +
  "ppt pptx pptm pps ppsx odp dps pub vsd vsdx mpp txt log md json xml yaml yml epub mobi caj ofd " +
  "zip rar 7z tar gz bz2 xz tgz mp3 wav flac aac m4a wma opus aiff ape mid m4b " +
  "ico raw dng cr2 cr3 nef arw raf orf rw2 jxl jp2 jfif tga exr hdr dds ps " +
  "skp 3ds 3dm igs iges rvt sldprt sldasm eml msg indesign indd fig xmind mind").Split(' '),Paths);
 internal static bool SystemDocument(string name){
  int dot=name.LastIndexOf('.');
  return dot>=0&&Documents.Contains(name.Substring(dot+1));
 }
 struct Hit {
  public Batch batch;
  public int at;
  public DiskEntry entry {get{return batch.entries[at];}}
  public int rank;
  public Row Format(){
   string date="";
   try{if(entry.modified>0)date=DateTime.FromFileTime(entry.modified).ToString("yyyy-MM-dd HH:mm",CultureInfo.InvariantCulture);}catch(ArgumentOutOfRangeException){}
   return new Row{name=entry.name,dir=batch.path,folder=entry.Folder,link=entry.link,
    preview=entry.format!=0&&!entry.Folder&&!entry.link,openable=!entry.link&&(entry.Folder||entry.format!=0||SystemDocument(entry.name)),size=entry.size,date=date,stamp=entry.modified.ToString(CultureInfo.InvariantCulture)};
  }
 }
 sealed class Term {
  readonly string text;
  readonly bool wildcard,ext,sensitive;
  readonly string suffix;
  internal readonly bool usePath,whole;
  internal Term(string raw,bool paths){
   ext=raw.StartsWith("ext:",StringComparison.OrdinalIgnoreCase);
   if(ext)raw=raw.Substring(4).TrimStart('.');
   text=raw.Replace('/','\\');
   wildcard=text.IndexOfAny(new[]{'*','?'})>=0;
   if(wildcard&&text.Length>2&&text[0]=='*'&&text[1]=='.'&&text.IndexOfAny(new[]{'*','?'},1)<0)
    suffix=text.Substring(1);
   sensitive=text.All(c=>char.ToUpperInvariant(c)==char.ToLowerInvariant(c));
   whole=!ext&&text.IndexOf('\\')>=0;
   usePath=paths&&!ext&&!whole;
  }
  static bool Same(char a,char b){return a==b||char.ToUpperInvariant(a)==char.ToUpperInvariant(b);}
  // Iterative glob. No user input is compiled as a regular expression.
  bool Glob(string value){
   int i=0,j=0,last=-1,at=0;
   while(i<value.Length){
    if(j<text.Length&&text[j]=='*'){last=j++;at=i;}
    else if(j<text.Length&&(text[j]=='?'||Same(value[i],text[j]))){i++;j++;}
    else if(last>=0){j=last+1;i=++at;}
    else return false;
   }
   while(j<text.Length&&text[j]=='*')j++;
   return j==text.Length;
  }
  internal int Match(string value){
   if(ext){
    int dot=value.LastIndexOf('.');
    return dot>=0&&value.Length-dot-1==text.Length&&value.EndsWith(text,StringComparison.OrdinalIgnoreCase)?1:-1;
   }
   if(suffix!=null)return value.EndsWith(suffix,StringComparison.OrdinalIgnoreCase)?1:-1;
   if(wildcard)return Glob(value)?1:-1;
   int pos=value.IndexOf(text,sensitive?StringComparison.Ordinal:StringComparison.OrdinalIgnoreCase);
   if(pos<0)return -1;
   return pos>0?2:value.Length==text.Length?0:1;
  }
 }
 // Small pages use a bounded heap. For deep pages partition compact row references.
 sealed class Top {
  readonly List<Hit> heap=new List<Hit>();
  readonly int limit;
  readonly string sort;
  readonly int sign;
  readonly bool relevance,deep;
  internal int total;
  internal Top(Query q){limit=PageSize*(q.page+1);deep=q.action=="assets"&&limit>2048;sort=q.sort;sign=q.desc?-1:1;relevance=string.IsNullOrEmpty(sort);}
  int Compare(Hit a,Hit b){
   int cmp;
   if(relevance){
    cmp=a.rank.CompareTo(b.rank);
    if(cmp!=0)return cmp;
    cmp=b.entry.modified.CompareTo(a.entry.modified);
    if(cmp!=0)return cmp;
    cmp=Paths.Compare(a.entry.name,b.entry.name);
    return cmp!=0?cmp:Paths.Compare(a.batch.path,b.batch.path);
   }
   switch(sort){
    case "date":cmp=a.entry.modified.CompareTo(b.entry.modified);break;
    case "size":cmp=a.entry.size.CompareTo(b.entry.size);break;
    case "name":cmp=Paths.Compare(a.entry.name,b.entry.name);break;
    case "path":cmp=Paths.Compare(a.batch.path,b.batch.path);break;
    default:cmp=a.rank.CompareTo(b.rank);break;
   }
   if(cmp!=0)return sign*cmp;
   cmp=Paths.Compare(a.entry.name,b.entry.name);
   return cmp!=0?cmp:Paths.Compare(a.batch.path,b.batch.path);
  }
  internal void Add(Batch batch,int at,int rank){
   var h=new Hit{at=at,batch=batch,rank=rank};
   total++;
   if(deep){heap.Add(h);return;}
   int i=heap.Count;
   if(i<limit){
    heap.Add(h);
    while(i>0){
     int parent=(i-1)/2;
     if(Compare(heap[parent],h)>=0)break;
     heap[i]=heap[parent];i=parent;
    }
   }else{
    if(Compare(h,heap[0])>=0)return;
    i=0;
    while(2*i+1<limit){
     int child=2*i+1;
     if(child+1<limit&&Compare(heap[child],heap[child+1])<0)child++;
     if(Compare(heap[child],h)<=0)break;
     heap[i]=heap[child];i=child;
    }
   }
   heap[i]=h;
  }
  void Partition(int left,int right,int index,IComparer<Hit> order){
   for(int depth=0;left<right;depth++){
    if(depth==40||right-left<48){heap.Sort(left,right-left+1,order);return;}
    var pivot=heap[left+(right-left)/2];
    int i=left,j=right;
    while(i<=j){
     while(Compare(heap[i],pivot)<0)i++;
     while(Compare(heap[j],pivot)>0)j--;
     if(i<=j){var tmp=heap[i];heap[i++]=heap[j];heap[j--]=tmp;}
    }
    if(index<=j)right=j;
    else if(index>=i)left=i;
    else return;
   }
  }
  internal Row[] Page(int page){
   int start=page*PageSize,n=Math.Min(PageSize,heap.Count-start);
   if(n<=0)return new Row[0];
   if(deep){
    var order=Comparer<Hit>.Create(Compare);
    if(start>0)Partition(0,heap.Count-1,start,order);
    if(start+n<heap.Count)Partition(start,heap.Count-1,start+n-1,order);
    heap.Sort(start,n,order);
   }else heap.Sort(Compare);
   var result=new Row[n];
   for(int i=0;i<n;i++)result[i]=heap[start+i].Format();
   return result;
  }
 }
 internal Result Search(Query query){
  var sw=Stopwatch.StartNew();
  var parsed=Regex.Matches((query.q??"").Trim(),"\"([^\"]+)\"|[^\\s\"]+");
  var terms=parsed.Cast<Match>().Select(m=>new Term(m.Groups[1].Success?m.Groups[1].Value:m.Value,query.paths)).ToArray();
  var inParent=new bool[terms.Length];
  bool files=query.kind=="file",folders=query.kind=="folder";
  object state=State;
  var top=new Top(query);
  bool scan=query.action=="assets";
  var formats=scan?new Dictionary<string,int>(Paths):null;
  var counts=scan?new int[Formats.Length]:null;
  ushort wanted=0;
  if(scan&&!string.IsNullOrEmpty(query.format)&&!Codes.TryGetValue(query.format,out wanted))wanted=ushort.MaxValue;
  foreach(var batch in Snapshot(query.drive)){
   if(stopped)break;
   for(int i=0;i<terms.Length;i++)inParent[i]=terms[i].usePath&&terms[i].Match(batch.path)>=0;
   for(int k=0;k<batch.entries.Length;k++){
    var entry=batch.entries[k];
    if((files&&entry.Folder)||(folders&&!entry.Folder))continue;
    if(scan&&(entry.Folder||entry.link||entry.format==0))continue;
    int rank=0;
    for(int i=0;i<terms.Length;i++){
     int score=terms[i].Match(terms[i].whole?batch.path+entry.name:entry.name);
     if(score<0){if(!inParent[i]){rank=-1;break;}score=3;}
     rank+=score;
    }
    if(rank<0)continue;
    if(scan){
     counts[entry.format]++;
     if(wanted!=0&&entry.format!=wanted)continue;
    }
    top.Add(batch,k,rank);
   }
  }
  if(scan)for(int i=1;i<counts.Length;i++)if(counts[i]!=0)formats.Add(Formats[i],counts[i]);
  int page=Math.Min(query.page,Math.Max(0,(top.total-1)/PageSize));
  return new Result{formats=formats,page=page,total=top.total,rows=top.Page(page),state=state,ms=sw.ElapsedMilliseconds};
 }
}
