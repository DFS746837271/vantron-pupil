using System;
using System.IO;
using System.Linq;
using System.Diagnostics;
internal sealed partial class Catalog {
 public static void Main(){
  var sw=Stopwatch.StartNew();
  using(var c=new Catalog(new string[0],Path.GetTempPath())){
   for(int b=0;b<25000;b++){
    var rows=new DiskEntry[40];
    for(int i=0;i<40;i++)rows[i]=new DiskEntry{
     name=(i==0?"员工合同":"Project_")+b+"_"+i+(i%2==0?".pdf":".PSD"),
     size=b*40+i,modified=133456720000000000+b};
    c.Publish(System.IO.Path.Combine(System.IO.Path.GetTempPath(),"PupilBenchmark",b.ToString())+"\\",rows);
   }
   Console.WriteLine("built {0} names in {1}ms, {2} MB heap",c.Count,sw.ElapsedMilliseconds,GC.GetTotalMemory(true)/1048576);
   foreach(var text in new[]{"合同","Project_24","*.pdf","ext:psd","合同 2025","不存在",""}){
    var hits=c.Search(new Query{q=text});
    Console.WriteLine("{0} -> {1} hits in {2}ms",text,hits.total,hits.ms);
   }
  }
 }
}

