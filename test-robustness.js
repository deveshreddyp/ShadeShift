'use strict'
// Independent geometric oracle for robustness.js. Uses the same model.sun inputs.
const assert = require('node:assert/strict')
const m = require('./model.js')
const {check} = require('./robustness.js')
const near = (a,b,tol=1e-8) => assert.ok(Math.abs(a-b)<tol,`${a} differs from ${b}`)
const days = [3,4,5,6].map(month=>(Date.UTC(2025,month-1,15)-Date.UTC(2025,0,0))/86400000)
const initial = check()
assert.deepEqual(initial.rows.map(r=>r.day),days)
assert.equal(initial.west,1.25)
near(initial.rows[1].center,m.centered)
near(initial.rows[1].shift,m.integrate('roof',initial.west))
assert.equal(check({bearing:45}).west,1)
assert.equal(check({limit:0}).gain,0)
assert.equal(check({limit:0.24}).west,0)
assert.equal(check({limit:1.24}).west,1)
for(const bad of [{lat:91},{lon:-181},{bearing:NaN},{limit:-0.1},{limit:Infinity}])
  assert.throws(()=>check(bad),RangeError)

// Construct rectangles directly in east/north coordinates. Clip projected
// roof by the four edges of the queue, then measure area by shoelace.
function rect(w,h,angle,x=0,y=0) {
  const c=Math.cos(angle),s=Math.sin(angle)
  return [[-w,-h],[w,-h],[w,h],[-w,h]].map(([a,b])=>[x+(a*c-b*s)/2,y+(a*s+b*c)/2])
}
function clip(poly,[x,y],[u,v]) {
  const side=([a,b])=>(u-x)*(b-y)-(v-y)*(a-x)
  const out=[]
  for(let i=0;i<poly.length;i++) {
    const p=poly[i], q=poly[(i+1)%poly.length], a=side(p), b=side(q)
    if(a>=0) out.push(p)
    if((a>=0)!==(b>=0)) out.push(p.map((val,k)=>val+(q[k]-val)*a/(a-b)))
  }
  return out
}
function hours(site,day,west,steps=20) {
  const angle=(90-site.bearing)*Math.PI/180
  const queue=rect(4,2,angle)
  let sum=0
  for(let k=0;k<steps;k++) {
    const s=m.sun(12+(k+0.5)*5/steps,day,site.lat,site.lon)
    let poly=rect(4.5,2.5,angle,3*s.x-west,3*s.y)
    for(let j=0;j<4;j++) poly=clip(poly,queue[j],queue[(j+1)%4])
    for(let j=0;j<poly.length;j++) {
      const [x,y]=poly[j], [u,v]=poly[(j+1)%poly.length]
      sum+=(x*v-y*u)/2
    }
  }
  return sum*5/steps
}
let count=0, maxDenseError=0
for(const [lat,lon] of [[12.97,77.59],[12.9,77.49],[13.12,77.73]]) {
  for(const bearing of [0,15,45,60,90,105,130,150,179,180,230.5,-72]) {
    const site={lat,lon,bearing,limit:2}
    const center=days.map(day=>hours(site,day,0))
    const options=Array.from({length:9},(_,i)=>{
      const west=i/4
      const shift=days.map(day=>hours(site,day,west))
      const delta=shift.map((value,j)=>value-center[j])
      return {west,shift,worst:Math.min(...delta),gain:delta.reduce((a,b)=>a+b)/4}
    })
    for(const limit of [0,0.75,1.5,2]) {
      const best=options.filter(x=>x.west<=limit)
        .sort((a,b)=>b.worst-a.worst||b.gain-a.gain||a.west-b.west)[0]
      const r=check({...site,limit})
      assert.equal(r.west,best.west)
      assert.ok(r.worst>=0 && r.gain+1e-9>=r.worst)
      near(r.worst,best.worst)
      near(r.gain,best.gain)
      for(const [j,row] of r.rows.entries()) {
        near(row.center,center[j])
        near(row.shift,best.shift[j])
        assert.ok(row.shift>=0 && row.shift<=40)
        if(limit===1.5) {
          for(const [west,coarse] of [[0,row.center],[r.west,row.shift]]) {
            const dense=hours(site,row.day,west,640)
            maxDenseError=Math.max(maxDenseError,Math.abs(coarse-dense))
          }
        }
      }
      count++
    }
  }
}
console.log('Default west (m), mean and minimum gains (m²·h)',initial.west,initial.gain,initial.worst)
console.log('Maximum discrepancy vs 640 time samples at the same offset (m²·h)',maxDenseError)
assert.ok(maxDenseError<0.1)
console.log('PASS.',count,'site, bearing and clearance cases vs polygon clipping.')
