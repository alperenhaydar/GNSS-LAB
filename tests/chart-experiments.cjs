'use strict';
const assert=require('node:assert/strict');
global.window=global;
for(const file of ['catalog','charts','signals','navigation'])require('../js/'+file+'.js');
function defaults(id){return Object.fromEntries(Lab.modules[id].fields.map(f=>[f.key,f.value]))}
const domain=Lab.chartRange(-1,1,null);
assert.ok(domain[0]<-1&&domain[1]>1);
assert.equal(Lab.chartRange(-1.01,1.01,domain),domain);
for(const [min,max] of [[0,0],[1e-12,1e-12],[-251,-141],[1e-14,2e-14],[-7e6,2e7],[20200000,20200001]]){const [lo,hi]=Lab.chartRange(min,max);assert.ok(lo<min&&hi>max)}
const parms=defaults(3);
function sample(overrides={},frame=0){return Lab.modules[3].calc({...parms,...overrides},frame).plots}
const baseline=sample(),scaled=sample({amp:2}),quarterTurn=sample({phase:90});
const vals=(plots,j)=>plots[j].series[0].y;
const near=(x,y,tol=1e-9)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
near(vals(baseline,0)[0],1);near(vals(quarterTurn,0)[0],0);
const modSignal=vals(baseline,2);
modSignal.forEach((v,i)=>{near(v,vals(baseline,0)[i]*vals(baseline,1)[i]);near(vals(scaled,2)[i],2*v)});
vals(scaled,5).forEach((db,i)=>near(db-vals(baseline,5)[i],20*Math.log10(2),1e-7));
assert.equal(baseline[1].series[0].type,'step');near(baseline[3].series[0].x[1],20);
near(sample({dataRate:100})[3].series[0].x[1],10);
near(vals(sample({doppler:500}),4).at(-1),180);
for(const signal of ['0','2','3','9','15','21'])for(const spc of [4,7,32])for(const plot of sample({signal,spc,noise:.3,amp:10},12)){
 for(const s of plot.series){assert.ok(s.x.every(Number.isFinite)&&s.y.every(Number.isFinite));assert.equal(s.x.length,s.y.length)}
}
console.log('PASS · axis headroom and stability, carrier amplitude and phase, chip modulation, data rate, Doppler, PSD power scaling, six signal profiles and sample rates');
