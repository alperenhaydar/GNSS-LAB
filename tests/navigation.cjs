'use strict';
// Run with node tests/navigation.cjs from any directory. No third-party packages.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({window:{},console});for(const file of ['catalog.js','navigation.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../js',file),'utf8'),ctx,{filename:file});
const lab=ctx.window.Lab;lab.lang='en';
function run(id,settings={}){const model=lab.modules[id],p=Object.fromEntries(model.fields.map(field=>[field.key,field.value]));return model.calc({...p,...settings},0)}
const val=(v,name)=>v.metrics.find(row=>row[0]===name)[1];
function near(x,y,tol){assert.ok(Math.abs(x-y)<tol,`${x} differs from ${y} (tol ${tol})`)}
for(let i=9;i<=18;i++){const v=run(i);assert.ok(v.metrics.length>=2,'tool '+i);for(const plot of v.plots){for(const s of plot.series){assert.equal(s.x.length,s.y.length);assert.ok(s.y.every(Number.isFinite))}}}
const pseudo=run(9,{sx:26378137,sy:0,sz:0,rx:6378137,ry:0,rz:0,clock:1,svClock:0,iono:0,trop:0,mp:0,noise:0});near(val(pseudo,'Sözde mesafe|Pseudorange'),20000000+299.792458,1e-6);
const phase=run(10,{range:1e6,frequency:1575.42,clock:0,iono:5,trop:0,slip:0,noise:0,ambiguity:0});assert.equal(val(phase,'P − L'),10);
const clk=run(11,{noise:0,bias:0,drift:1,driftrate:0,duration:1000});near(val(clk,'Zaman hatası|Time error'),1,1e-8);
const message=lab.modules[12].fields[0].value;assert.equal(val(run(12),'Eşlik geçti|Parity passed'),'10 / 10');
const flipped=message.slice(0,5)+(message[5]==='1'?'0':'1')+message.slice(6);assert.equal(val(run(12,{message:flipped}),'Eşlik geçti|Parity passed'),'9 / 10');
assert.throws(()=>run(12,{message:'123'}));assert.throws(()=>run(14,{method:'if',f1:1200,f2:1200}));
const combo=run(14,{method:'if',range:2e7,tec:50,clk:0,trop:0,noise1:0,noise2:0});near(val(combo,'Düzeltilmiş ölçüm|Corrected measurement'),2e7,1e-6);
const equator=run(15,{lat:0,lon:0,height:0});assert.equal(val(equator,'X'),6378137);assert.equal(val(equator,'Y'),0);
const pole=run(15,{mode:'xyz',vx:0,vy:0,vz:6356752.314245});assert.equal(val(pole,'φ'),90);near(val(pole,'h'),0,1e-5);
const noiseless=run(16,{sigma:0});near(val(noiseless,'3D'),0,1e-5);near(val(noiseless,'b'),30,1e-5);
assert.throws(()=>run(16,{mode:'manual',observations:Array(4).fill('15600000 20000000 14000000 21000000 1').join('\n')}));
const d=lab.dop([[0,0],[120,0],[240,0],[0,90]]);near(d.hdop,Math.sqrt(4/3),1e-12);near(d.vdop,Math.sqrt(4/3),1e-12);near(d.tdop,Math.sqrt(1/3),1e-12);near(d.gdop,Math.sqrt(3),1e-12);
const h=val(run(18,{seed:1}),'CEP50');run(18,{seed:2});assert.equal(val(run(18,{seed:1}),'CEP50'),h);
near(val(run(18,{sigma:0,clock:300,iono:0,trop:0,multi:0}),'RMSE · 3D'),0,1e-6);
console.log('Tools 9–18: baseline, pseudorange bias, phase sign, clock slope, LNAV parity, IF cancellation, WGS84, WLS, DOP, seed reproducibility and common-clock rejection passed.');
