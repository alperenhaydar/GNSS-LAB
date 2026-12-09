'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const ctx=vm.createContext({console,Date,Math,window:{},localStorage:{getItem:()=>null},
 satellite:require('../assets/vendor/satellite.min.js')});
for(const file of ['js/catalog.js','data/orbit-data.js','js/orbit.js']){
 vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
 if(file.startsWith('data/'))ctx.OrbitData=ctx.window.OrbitData;
}
const {Lab,OrbitData}=ctx.window, o=Lab.orbit;
function near(actual,expected,tolerance){
 assert.ok(Math.abs(actual-expected)<=tolerance,actual+' vs '+expected);
}
const parsed=o.parseCatalogue(OrbitData.csv);
assert.ok(parsed.records.length>6);assert.equal(new Set(parsed.records.map(s=>s.sys)).size,6);
assert.equal(new Set(parsed.records.map(s=>s.id)).size,parsed.records.length);
for(const r of parsed.records){
 const pv=o.position(r,r.epoch,{latitude:0,longitude:0,height:0});
 assert.ok(pv.alt>10000 && pv.alt<50000);
 assert.ok(pv.v>2 && pv.v<6);assert.ok(pv.range>0 && Math.abs(pv.el)<=90);
}
const r=parsed.records[0], valid=r.row;
assert.throws(()=>o.parseCatalogue(JSON.stringify({...valid,MEAN_MOTION:0})));
assert.throws(()=>o.parseCatalogue(JSON.stringify({...valid,REF_FRAME:'GCRF'})));
assert.throws(()=>o.parseCatalogue(JSON.stringify({...valid,ECCENTRICITY:'abc'})));
assert.equal(o.parseCatalogue(JSON.stringify({...valid,EPOCH:valid.EPOCH+'Z'})).records.length,1);
const split=o.splitTrack([[20,170],[20,179],[21,-179],[21,-170],null,[23,12],[22,13]]);
assert.equal(split.length,3);
console.log('Orbit checks passed: '+parsed.records.length+' real satellite records, '+parsed.skipped+' excluded; six constellations; epoch propagation; parser validation; date line.');
