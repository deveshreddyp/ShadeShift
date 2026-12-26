'use strict'
const Planner=(()=>{
  const model=typeof module==='undefined'?Model:require('./model.js')
  const city=typeof module==='undefined'?CITY:require('./city.js')
  const service=city.filter(w=>w.stops.length).map(w=>w.stops[0][2])
  const heat=city.map(w=>w.temp)
  // Mid-distribution ranks avoid letting one transfer hub dominate the plan.
  function rank(a,v){return a.reduce((x,b)=>x+(b<v?1:b===v?.5:0),0)/a.length}
  function candidates(blocked=new Set()){
    return city.flatMap(w=>{
      const st=w.stops.find(s=>!blocked.has(s[0]))
      if(!st)return []
      const [node,stop,routes,x,y,lat,lon]=st
      return [{id:w.id,name:w.name,temp:w.temp,node,stop,routes,x,y,lat,lon,
        hp:rank(heat,w.temp),sp:rank(service,routes)}]
    })
  }
  return {candidates,run:(options,blocked)=>model.solve(candidates(blocked),options)}
})()
if(typeof module!=='undefined')module.exports=Planner
