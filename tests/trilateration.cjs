'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('../js/catalog.js');require('../js/formulas.js');require('../js/trilateration.js');
Lab.lang='en';
const m=Lab.modules[20],defaults=Object.fromEntries(m.fields.map(f=>[f.key,f.value]));
function calc(p){return m.calc({...defaults,...p})}
assert.equal(Lab.catalog[19][0],'trilateration');
const xy=calc({}).metrics;assert.deepEqual(xy.slice(0,3).map(row=>Number(row[1])),[40,30,0]);
for(const [x,y] of [[0,0],[12,-7],[-15,45],[80,0],[110,65]]){
 const sol=calc({rA:Math.hypot(x,y),rB:Math.hypot(x-80,y),rC:Math.hypot(x,y-60)}).metrics;
 assert.deepEqual(sol.slice(0,3).map(row=>Number(row[1])),[x,y,0]);
}
const noisy=calc({rC:55}).metrics;
assert.ok(Number(noisy[2][1])>0&&Number(noisy[2][1])<5/Math.sqrt(3));
assert.equal(calc({yC:0}).metrics.length,0);
assert.equal(calc({xB:0}).metrics.length,0);
console.log('PASS · exact ranges, zero range, outside triangle, inconsistent ranges, collinear and coincident anchors.');
