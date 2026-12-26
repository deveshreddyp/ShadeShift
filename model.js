// All distances in m, time in decimal hours IST, cost in units of ₹10,000.
'use strict'
const Model = (() => {
  const {cos,sin,PI} = Math, rad = PI/180
  // NOAA fractional-year approximation. Day 105 in a non-leap year.
  function sun(t,day=105,lat=12.97,lon=77.59) {
    const g = (2*PI/365)*(day-1+(t-12)/24)
    const eq = 229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g))
    const d = .006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)+.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g)
    const a = (15*(t-12)+(eq+4*lon-330)/4)*rad, p=lat*rad
    const up=sin(p)*sin(d)+cos(p)*cos(d)*cos(a)
    if(up<=0) throw RangeError('Sun below horizon')
    return {x:cos(d)*sin(a)/up, y:(sin(p)*cos(d)*cos(a)-cos(p)*sin(d))/up, altitude:Math.asin(up)/rad}
  }
  function shadow(t,kind,west=0,mature=false) {
    const s=sun(t)
    if(kind==='roof')return [{x:s.x*3-west,y:s.y*3,w:4.5,h:2.5}]
    const h=mature?3.5:2
    return [-1.1,1.1].map(y=>({x:s.x*h-2.4,y:s.y*h+y,r:mature?2.1:.65}))
  }
  function area(t,kind,west=0,mature=false,n=16) {
    const shapes=shadow(t,kind,west,mature)
    if(kind==='roof'){
      const {x,y,w,h}=shapes[0]
      const intersect=(p,l,k)=>Math.max(0,Math.min(p+l/2,k/2)-Math.max(p-l/2,-k/2))
      return intersect(x,w,4)*intersect(y,h,2)
    }
    let count=0
    for(let i=0;i<n*2;i++)for(let j=0;j<n;j++){
      const x=(i+.5)*2/n-2,y=(j+.5)*2/n-1
      if(shapes.some(c=>(x-c.x)**2+(y-c.y)**2<=c.r*c.r))count++
    }
    return 4*count/n**2
  }
  function integrate(kind,west,mature=false,n=16,steps=20) {
    let sum=0
    for(let k=0;k<steps;k++)sum+=area(12+(k+.5)*5/steps,kind,west,mature,n)
    return sum*5/steps
  }
  const centered=integrate('roof',0), tree=[integrate('trees',0,false),integrate('trees',0,true)]
  function design(limit=1.5) {
    let best=0,west=0
    for(let w=0;w<=limit;w+=.25){
      const hours=integrate('roof',w)
      if(hours>best){best=hours;west=w}
    }
    return {west,hours:best}
  }
  const defaults={budget:200,roof:25,trees:8,heat:60,mature:false,limit:1.5,survival:75}
  function rank(sites,o) {
    return sites.map(s=>({...s,priority:(s.hp*o.heat+s.sp*(100-o.heat))/100}))
      .sort((a,b)=>b.priority-a.priority || b.routes-a.routes || a.id-b.id)
  }
  // All wards have the same choice of types. At most one type per candidate.
  function solve(sites,options={},blocked=new Set()){
    const o={...defaults,...options}
    if(new Set(sites.map(s=>s.id)).size!==sites.length)throw RangeError("Candidate ward IDs must be unique")
    if(![o.heat,o.survival].every(v=>v>=0&&v<=100)||o.limit<0||o.limit>3)throw RangeError("Bad planning assumption")
    const fit=design(o.limit),all=rank(sites,o), pool=all.filter(s=>!blocked.has(s.id))
    const types=[{kind:'roof',cost:o.roof,hours:fit.hours},{kind:'trees',cost:o.trees,hours:tree[+o.mature]*o.survival/100}]
    if(!Number.isInteger(o.budget)||o.budget<0||types.some(x=>!Number.isInteger(x.cost)||x.cost<=0))throw RangeError('Bad budget or cost')
    const dp=Array(o.budget+1).fill(null)
    dp[0]={score:0,used:0,hours:0,prev:null}
    for(const s of pool){
      for(let b=o.budget;b>=0;b--){
        for(const opt of types){
          const prev=dp[b-opt.cost]
          if(!prev)continue
          const value=opt.hours*s.priority,score=value+prev.score
          if(value>0 && (!dp[b]||score>dp[b].score+1e-9))
            dp[b]={used:b,score,hours:prev.hours+opt.hours,prev,pick:{...s,...opt,value}}
        }
      }
    }
    const best=dp.reduce((a,c)=>c&&c.score>a.score+1e-9?c:a,dp[0])
    const picks=[]
    for(let p=best;p.prev;p=p.prev)picks.push(p.pick)
    picks.sort((a,b)=>b.value-a.value||a.id-b.id)
    const roofs=picks.filter(x=>x.kind==='roof').length
    const busy=pool.slice().sort((a,b)=>b.routes-a.routes||a.id-b.id).slice(0,picks.length)
    const baseline=busy.reduce((v,s,i)=>v+s.priority*picks[i].hours,0)
    return {all,picks,fit,roofs,used:best.used,hours:best.hours,score:best.score,baseline,extra:roofs*(fit.hours-centered),busy}
  }
  return {sun,shadow,area,integrate,centered,tree,design,defaults,solve}
})()
if(typeof module!=='undefined')module.exports=Model
