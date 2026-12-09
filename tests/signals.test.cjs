/* Run with Node.js. The site itself does not require Node.js. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
global.window=global;
require(path.resolve(__dirname,'../js/catalog.js'));
require(path.resolve(__dirname,'../js/signals.js'));
const {ca,lfsr,cyclic,acquisition,dllRun}=Lab.signalMath;
const params=(id,overrides={})=>Object.assign(Object.fromEntries(Lab.modules[id].fields.map(f=>[f.key,f.value])),overrides);
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<=eps, `${a} differs from ${b}`);
assert.equal(ca(1).code.slice(0,10).join(''),'1100100000'); // IS-GPS-200, Table 3-Ia: 1440 octal
for(let prn=1;prn<=32;prn++){
 const a=ca(prn);
 assert.equal(a.code.length,1023);assert.equal(a.code.reduce((s,v)=>s+v),512);
 const cc=cyclic(a.bipolar,null,a);near(cc[0][0],1023);
 assert.ok(cc.slice(1).every(v=>[-65,-1,63].includes(Math.round(v[0]))));
}
for(const form of ['fib','gal'])assert.equal(lfsr(params(2,{form})).period,31);
assert.equal(lfsr(params(2,{seed:'0'})).period,1);
assert.throws(()=>lfsr(params(2,{seed:'1000000'})));
assert.throws(()=>lfsr(params(2,{taps:'2,2'})));
const p=params(7,{delay:1021,doppler:-500,epochs:3,noise:0}),q=acquisition(p);
assert.equal(q.delay,1021);assert.equal(q.bins[q.band],-500);near(q.best,1);
const track=dllRun(params(8,{noise:0}),300);
assert.ok(Math.abs(track.hist.at(-1))<.001);
const rf=Lab.modules[5].calc(params(5,{dist:1,freq:1000}));
near(rf.metrics.find(([name])=>name==='FSPL')[1],92.447783,1e-5);
const direct=Lab.modules[6].calc(params(6,{nf:35})),baseline=Lab.modules[6].calc(params(6));
assert.deepEqual(direct.metrics,baseline.metrics);
near(baseline.metrics.find(([q])=>q==='N₀')[1],-203.9752,.001);
for(let i=1;i<=8;i++){
 const result=Lab.modules[i].calc(params(i),10);
 assert.ok(result.metrics.length>0&&result.plots.length>0);
 for(const plot of result.plots)for(const s of plot.series){assert.equal(s.x.length,s.y.length);assert.ok(s.y.every(Number.isFinite))}
}
console.log('PASS · PRN 1–32, FFT correlation, LFSR, acquisition, DLL, RF, thermal noise, default graphs');
