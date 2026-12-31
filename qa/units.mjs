import assert from 'node:assert/strict'
import {stepScale,modelScale} from '../modules/units.js'
import fs from 'node:fs'
const si=(prefix='.MILLI.')=>'#20=(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT('+prefix+',.METRE.));'
const parts="#1=ADVANCED_BREP_SHAPE_REPRESENTATION('dummy;O''Brian',(#8),#2);\n#2=(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNIT_ASSIGNED_CONTEXT((#20,#22,#23))REPRESENTATION_CONTEXT('',''));\n#22=(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.));#23=(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT());"
const inch="#20=(CONVERSION_BASED_UNIT('INCH',#32)LENGTH_UNIT()NAMED_UNIT(#44)); #32=LENGTH_MEASURE_WITH_UNIT(LENGTH_MEASURE(2.54E1),#33);#33=(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.));"
const mixed="#4=SHAPE_REPRESENTATION('second',(#8),#5);#5=(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNIT_ASSIGNED_CONTEXT((#24,#22,#23)));#24=(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT($,.METRE.));"
const text=s=>"ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('comment;#20=(LENGTH_UNIT()SI_UNIT($,.METRE.));'),'2;1');ENDSEC;DATA;/* SI_UNIT(.CENTI.,.METRE.); */"+s+"\nENDSEC;END-ISO-10303-21;"
for(const [name,s,f] of [
 ['mm',parts+si(),1],['cm',(parts+si('.CENTI.')).toLowerCase(),10],['meter',parts+si('$'),1000],['micron',parts+si('.MICRO.'),.001],
 ['inch',parts+inch,25.4],['mixed',parts+si()+mixed,undefined],['missing',parts,undefined],['unrelated',parts+si()+mixed.slice(mixed.indexOf('#5=')),1],
 ['angle-only',parts.replace('#20,','')+si(),undefined],['cycle',parts+inch.replace('E1),#33','E1),#20'),undefined],
 ['complex',parts+inch.replace('LENGTH_MEASURE_WITH_UNIT(LENGTH_MEASURE(2.54E1),#33);','(LENGTH_MEASURE_WITH_UNIT()MEASURE_WITH_UNIT(LENGTH_MEASURE(25.4),#33));'),25.4]]){
 const file=text(s),result=await stepScale(Buffer.from(file))
 assert.equal(result.factor,f,name)
 if(process.env.WRITE_FIXTURES&&['mm','inch','mixed'].includes(name))fs.writeFileSync('qa/'+name+'.step',file)
}
if(fs.existsSync('qa/test-meter.step'))assert.equal((await stepScale(fs.readFileSync('qa/test-meter.step'))).factor,1000)
for(const [key,scale] of [[null,1],['millimeter',1],['micron',.001],['centimeter',10],['inch',25.4],['foot',304.8],['meter',1000]])assert.equal(modelScale('3MF',{models:[key]}).factor,scale)
assert(!modelScale('3MF',{models:['inch','millimeter']}).factor)
for(const scale of [1,2.54,100,.1])assert.equal(modelScale('FBX',{fbx:scale}).factor,scale*10)
for(const kind of ['STL','OBJ','PLY','MAX','C4D','BLEND','FBX'])assert.equal(modelScale(kind,{}),null)
for(const kind of ['GLB','GLTF'])assert.equal(modelScale(kind,{}).factor,1000)
console.log('All model unit checks passed')
