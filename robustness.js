'use strict'
// A separate field check for a fixed roof and curb direction. Requires model.js.
const Robustness = (() => {
  const model = typeof module === 'undefined' ? Model : require('./model.js')
  // Non-leap year day numbers. All times are IST.
  const dates = [['15 Mar',74],['15 Apr',105],['15 May',135],['15 Jun',166]]
  const eps = 1e-9

  function check({lat=12.97, lon=77.59, bearing=90, limit=1.5}={}) {
    if (![lat,lon,bearing,limit].every(Number.isFinite) || Math.abs(lat)>90 ||
        Math.abs(lon)>180 || limit<0 || limit>3) throw RangeError('Invalid site or clearance')

    // Long axis follows curb. Shift in world coordinates *before* rotating
    // the projected roof center into the frame of the waiting area.
    const angle = (bearing % 180)*Math.PI/180
    const east = Math.sin(angle), north = Math.cos(angle)
    // The roof extends 0.25 m beyond each edge of a centered queue.
    const overlap = (span,d) => Math.max(0, Math.min(span,span+0.25-Math.abs(d)))
    const samples = dates.map(([label,day]) => {
      const sun = Array.from({length:20}, (_,k) => model.sun(12+(k+0.5)/4,day,lat,lon))
      function hours(west) {
        let total=0
        for (const s of sun) {
          const x=3*s.x-west, y=3*s.y
          total+=overlap(4,east*x+north*y)*overlap(2,north*x-east*y)
        }
        return total/4
      }
      return {label,day,center:hours(0),hours}
    })

    // Gains are differences in m²·h. A loss must stay negative. A centered
    // roof is always feasible, so a harmful shift cannot win the worst day.
    let best
    for (let west=0; west<=limit; west+=0.25) {
      const rows=samples.map(({label,day,center,hours})=>({label,day,center,shift:hours(west)}))
      const gains=rows.map(r=>r.shift-r.center)
      const worst=Math.min(...gains), gain=gains.reduce((a,b)=>a+b,0)/gains.length
      // Iterating upward makes the smaller offset win a complete tie.
      if (!best || worst>best.worst+eps ||
          (Math.abs(worst-best.worst)<=eps && gain>best.gain+eps))
        best={west,rows,gain,worst}
    }
    return best
  }
  return {check}
})()
if (typeof module!=='undefined') module.exports=Robustness
