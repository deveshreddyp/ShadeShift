'use strict'
// Reproduce claims with the exact city snapshot used by the interactive app.
const assert=require('node:assert/strict')
const planner=require('./plan'),city=require('./city'),m=require('./model')
assert.equal(city.length,225)
assert.equal(planner.candidates().length,200)
const stops=city.flatMap(w=>w.stops)
assert.equal(stops.length,1672)
assert.equal(new Set(stops.map(s=>s[0])).size,stops.length)
for(const [i,w] of city.entries()){
  assert.equal(i+1,w.id)
  assert.ok(w.temp>=36 && w.temp<43)
  for(const [j,s] of w.stops.entries()){
    assert.ok(s[2]>0 && (!j||w.stops[j-1][2]>=s[2]))
    assert.ok(s[5]>12 && s[5]<14 && s[6]>77 && s[6]<78)
  }
}
const initial=planner.run(),list=new Set(initial.picks.map(p=>p.node))
assert.equal(initial.roofs,8)
assert.equal(initial.hours.toFixed(1),'214.3')
assert.equal(initial.extra.toFixed(1),'43.8')
assert.equal(initial.picks[0].stop,'Kengeri Police Station')
const without=planner.run({},new Set([initial.picks[0].node]))
assert.ok(!without.picks.some(s=>s.node===initial.picks[0].node))
assert.equal(without.picks[0].stop,'Kengeri Railway Station')
console.log('3pm centered vs shifted (%)',...[0,1.5].map(x=>Math.round(m.area(15,'roof',x)/8*100)))
console.log('Plan score and route-first score',initial.score,initial.baseline)
const checks=[]
for(const heat of [0,40,50,60,70,80,100]){
  const r=planner.run({heat})
  checks.push({heat,kept:r.picks.filter(s=>list.has(s.node)).length,roofs:r.roofs,score:r.score.toFixed(2)})
}
console.table(checks)
const maturity=[]
let cases=0
for(const survival of [0,25,50,75,100]){
  const r=planner.run({mature:true,survival})
  maturity.push({survival,roofs:r.roofs,pairs:r.picks.length-r.roofs,shade:r.hours.toFixed(2)})
  for(const budget of [50,90,200,350,600])for(const heat of [0,25,60,80,100])for(const mature of [false,true]){
    const p=planner.run({mature,budget,heat,survival})
    assert.ok(p.used<=budget && p.used===p.picks.reduce((a,s)=>a+s.cost,0))
    assert.equal(new Set(p.picks.map(s=>s.id)).size,p.picks.length)
    assert.ok(p.hours>=0 && p.hours<=40*p.picks.length)
    assert.ok(p.score+1e-7>=p.baseline)
    if(heat===0)assert.ok(Math.abs(p.score-p.baseline)<1e-6)
    cases++
  }
}
console.table(maturity)
console.log('PASS.',cases,'city scenarios and default shortlist regression.')
const gaps=city.filter(w=>w.stops.length===0)
assert.equal(gaps.length,25)
assert.equal(gaps.filter(w=>w.temp>=41).length,9)
const mean=(list,key)=>list.reduce((a,b)=>a+b[key],0)/list.length
assert.equal(mean(initial.picks,'temp').toFixed(1),'41.6')
assert.equal(mean(initial.busy,'temp').toFixed(1),'39.1')
assert.equal(mean(initial.picks,'routes').toFixed(1),'17.1')
assert.equal(mean(initial.busy,'routes').toFixed(1),'111.8')
assert.equal(initial.busy.filter(x=>list.has(x.node)).length,1)
const check=require('./robustness').check
assert.equal(check(initial.picks[0]).west,1.25)
assert.equal(check({...initial.picks[0],bearing:45}).west,.75)
console.log('PASS. Survey queue, policy trade-off and Kengeri example.')
