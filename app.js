'use strict'
const $=id=>document.getElementById(id), text=(id,v)=>$(id).textContent=v
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const lakh=c=>'₹'+Number((c/10).toFixed(1))+' lakh', cash=c=>'₹'+(c*10000).toLocaleString('en-IN')
const f=x=>x.toFixed(1), loc=s=>'https://www.openstreetmap.org/?mlat='+s.lat+'&mlon='+s.lon+'#map=18/'+s.lat+'/'+s.lon
const kind=s=>s.kind==='roof'?'Roof':'Tree pair'
let o={...Model.defaults},plan,selected=0,labTrees=false,blocked=new Map(),zoom=1,cx=360,cy=350
const temps=CITY.map(w=>w.temp),lo=Math.min(...temps),hi=Math.max(...temps)
const nStops=CITY.reduce((n,w)=>n+w.stops.length,0),nWards=CITY.filter(w=>w.stops.length).length
function colour(t){
  const colors=[[247,230,165],[253,182,100],[244,121,62],[179,48,43]]
  const v=(t-lo)/(hi-lo)*3,i=Math.min(2,Math.floor(v))
  return 'rgb('+colors[i].map((x,k)=>Math.round(x+(v-i)*(colors[i+1][k]-x))).join(',')+')'
}
function setup(){
  text('minTemp',f(lo)+'°C');text('maxTemp',f(hi)+'°C')
  $('land').innerHTML=CITY.map(w=>'<path id="w'+w.id+'" data-ward="'+w.id+'" fill="'+colour(w.temp)+'" fill-rule="evenodd" d="'+w.path+'"/>').join('')
  $('ward').innerHTML=CITY.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(w=>'<option value="'+w.id+'">'+safe(w.name)+' ('+w.id+')</option>').join('')
  text('extent',nStops.toLocaleString('en-IN')+' stops · '+nWards+'/'+CITY.length+' wards')
  text('methodData','Of 3,934 named stop points, 2,004 have mapped routes and '+nStops.toLocaleString('en-IN')+' fall unambiguously inside the historical boundaries with routes. For '+nWards+' of '+CITY.length+' wards, keep the remaining stop with the most distinct route labels. Exclude one and its next eligible neighbour in that ward can take its place.')
  text('methodScore','Take the heat percentile among all 225 wards and the route percentile among the '+nWards+' original ward leaders. Ties share a midrank. The slider blends both scores, so route counts at a few large hubs cannot dominate every comparison. The weights reflect policy preferences.')
  const choices={roof:[10,15,20,25,30,35,40,45,50],trees:[3,4,5,6,7,8,9,10,12,15,20],limit:[0,.25,.5,.75,1,1.25,1.5,1.75,2],survival:[0,10,25,50,60,70,75,80,90,100]}
  Object.keys(choices).forEach(k=>{
    $(k).innerHTML=choices[k].map(v=>'<option value="'+v+'">'+(k==='limit'?v+' m':k==='survival'?v+'%':cash(v))+'</option>').join('')
  })
  for(const k of ['budget','heat',...Object.keys(choices),'shift']){
    $(k).oninput=()=>{o[k==='shift'?'limit':k]=+$(k).value;render()}
  }
  $('today').onclick=()=>{o.mature=false;render()}
  $('future').onclick=()=>{o.mature=true;render()}
  $('time').oninput=lab
  $('tryRoof').onclick=()=>{labTrees=false;lab()}
  $('tryTree').onclick=()=>{labTrees=true;lab()}
  $('reset').onclick=()=>{o={...Model.defaults};selected=0;blocked.clear();labTrees=false;$('time').value=900;view(1);render()}
  $('ward').onchange=()=>{select(+$('ward').value,true)}
  $('method').onclick=()=>$('notes').showModal()
  $('csv').onclick=$('download').onclick=download
  $('reject').onclick=()=>exclude(selected)
  $('list').onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.dataset.remove)exclude(+b.dataset.remove)
    else if(b.dataset.find){select(+b.dataset.find,true);$('map').scrollIntoView({block:'center'})}
  }
  $('blocked').onclick=e=>{if(e.target.dataset.restore){blocked.delete(e.target.dataset.restore);render()}}
  $('plus').onclick=()=>view(Math.min(6,zoom*1.5))
  $('minus').onclick=()=>view(Math.max(1,zoom/1.5))
  $('home').onclick=()=>view(1)
  mapEvents()
  new ResizeObserver(()=>view(zoom)).observe($('map'))
  render()
}
function exclude(id){
  const site=plan.all.find(s=>s.id===id)
  if(site){blocked.set(site.node,site);render()}
}
function press(id,val){$(id).setAttribute('aria-pressed',!!val)}
function render(){
  for(const k of ['budget','heat','roof','trees','limit','survival'])$(k).value=o[k]
  $('shift').value=o.limit
  plan=Planner.run(o,new Set(blocked.keys()))
  if(!selected)selected=plan.picks[0]?.id||1
  text('hbudget',lakh(o.budget));text('money',cash(o.budget));text('weights',(100-o.heat)+'% routes · '+o.heat+'% heat')
  press('today',!o.mature);press('future',o.mature)
  text('hours',f(plan.hours));text('spend',cash(plan.used)+' used');text('count',plan.picks.length)
  text('mix',plan.roofs+' roofs · '+(plan.picks.length-plan.roofs)+' tree pairs · '+cash(o.budget-plan.used)+' left')
  const change=plan.baseline?100*(plan.score/plan.baseline-1):0
  text('benefit',plan.roofs?'+'+f(plan.extra)+' m²·h vs. centering the same roofs':'Tree shade adjusted for '+o.survival+'% pair success')
  text('west',o.limit+' m')
  $('compare').innerHTML='<div>Weighted shade score<strong>'+f(plan.score)+' points</strong></div><div>Same mix, most routes first<strong>'+f(plan.baseline)+' points</strong></div><div>Change in priority score<strong>+'+f(Math.max(0,change))+'%</strong><small>Depends on your ranking weights</small></div>'
  $('blocked').innerHTML=blocked.size?'Excluded stops · tap to restore &nbsp;'+Array.from(blocked.values()).map(s=>'<button data-restore="'+safe(s.node)+'">'+safe(s.stop)+' ↺</button>').join(''):''
  $('list').innerHTML=plan.picks.map(s=>'<tr><td><button data-find="'+s.id+'">'+safe(s.stop)+' →</button><small>'+safe(s.name)+'</small></td><td>'+f(s.temp)+'°C</td><td>'+s.routes+'</td><td>'+kind(s)+'</td><td>'+cash(s.cost)+'</td><td>'+f(s.hours)+' m²·h</td><td><a href="'+loc(s)+'" target="_blank" rel="noopener">Map →</a><button data-remove="'+s.id+'">Exclude</button></td></tr>').join('')||'<tr><td colspan="7">No eligible design fits. Change the costs, restore sites or increase the budget.</td></tr>'
  select(selected);lab();sweep()
}
function select(id,recenter=false){
  if($('w'+selected))$('w'+selected).classList.remove('focus')
  selected=id
  const ward=CITY[id-1],s=plan.all.find(p=>p.id===id),pick=plan.picks.find(p=>p.id===id)
  $('ward').value=id
  const field=$('w'+id)
  field.classList.add('focus');$('land').append(field)
  $('place').innerHTML='<strong>'+safe(s?s.stop:ward.name)+'</strong>'+ (s?
    '<small>'+f(ward.temp)+'°C surface · '+s.routes+' mapped routes · '+(pick?kind(pick)+' in plan':'Outside plan')+' · <a href="'+loc(s)+'" target="_blank" rel="noopener">Check location →</a></small>':
    '<small>'+f(ward.temp)+'°C surface · No remaining stop with mapped routes</small>')
  text('reject',s?'Exclude this stop':'No candidate');$('reject').disabled=!s
  if(recenter){[cx,cy]=s?[s.x,s.y]:ward.xy;view(Math.max(zoom,1.9))}
  else markers()
}
function markers(){
  const active=plan.all.find(s=>s.id===selected)
  const [x,y]=active?[active.x,active.y]:CITY[selected-1].xy
  const size=Math.min($('map').clientWidth/720,$('map').clientHeight/700)*zoom
  const r=Math.max(4.5,Math.min(8,10/Math.sqrt(plan.picks.length)*2.1))/Math.max(size,.1)
  const items=plan.picks.slice().sort((a,b)=>Number(a.id===selected)-Number(b.id===selected))
  $('pins').innerHTML=items.map(s=>'<g data-ward="'+s.id+'" transform="translate('+s.x+' '+s.y+') scale('+r+')">'+
    (s.kind==='roof'?'<circle r="1" fill="#0a3932" stroke="white" stroke-width=".33"/>':'<rect x="-.9" y="-.9" width="1.8" height="1.8" transform="rotate(45)" fill="#a6ed65" stroke="#133c32" stroke-width=".26"/>')+'</g>').join('')+
    '<circle pointer-events="none" cx="'+x+'" cy="'+y+'" r="'+(1.8*r)+'" stroke="#103e35" fill="none" stroke-width="2.5" vector-effect="non-scaling-stroke"/>'
}
function view(z){
  zoom=z
  $("map").classList.toggle("zoomed",zoom>1)
  cx=Math.min(720-360/z,Math.max(360/z,cx));cy=Math.min(700-350/z,Math.max(350/z,cy))
  $('map').setAttribute('viewBox',[cx-360/z,cy-350/z,720/z,700/z].join(' '))
  if(plan&&selected)markers()
  const km=z>2?2:5
  text('scale',km+' km')
  $('scale').style.width=km*2120/111.2*zoom*Math.min($('map').clientWidth/720,$('map').clientHeight/700)+'px'
}
function mapEvents(){
  const map=$('map'),tip=$('tooltip')
  let start=null
  const find=e=>+e.target.closest('[data-ward]')?.dataset.ward
  map.onpointerdown=e=>{
    start={id:find(e),x:e.clientX,y:e.clientY,cx,cy,scale:map.getScreenCTM().a}
    map.setPointerCapture(e.pointerId);tip.hidden=true
  }
  map.onpointermove=e=>{
    if(start){
      cx=start.cx+(start.x-e.clientX)/start.scale;cy=start.cy+(start.y-e.clientY)/start.scale
      view(zoom);return
    }
    const id=find(e)
    if(!id){tip.hidden=true;return}
    const w=CITY[id-1],s=plan.all.find(s=>s.id===id),p=plan.picks.find(s=>s.id===id)
    tip.innerHTML='<strong>'+safe(w.name)+' · '+f(w.temp)+'°C</strong>'+(s?safe(s.stop)+' · '+s.routes+' routes':'No eligible stop')+(p?' · '+kind(p):'')
    const rect=map.getBoundingClientRect()
    tip.hidden=false
    tip.style.left=Math.min(e.clientX-rect.left+12,rect.width-tip.offsetWidth-8)+'px'
    tip.style.top=Math.max(6,e.clientY-rect.top-tip.offsetHeight-12)+'px'
  }
  map.onpointerup=e=>{
    if(start&&start.id&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<7){
      select(start.id)
      if(e.pointerType==='touch'){
        const w=CITY[start.id-1];text('tooltip',w.name+' · '+f(w.temp)+'°C · See ward details below');tip.style.left='12px';tip.style.top='66px';tip.hidden=false
        clearTimeout(map.hideTip);map.hideTip=setTimeout(()=>tip.hidden=true,2500)
      }
    }
    start=null
  }
  map.onpointercancel=()=>start=null;map.onpointerleave=()=>tip.hidden=true
}
function lab(){
  const t=Number($('time').value)/60
  text('clock',Math.floor(t)+':'+String(+$('time').value%60).padStart(2,'0'))
  press('tryRoof',!labTrees);press('tryTree',labTrees)
  const west=plan.fit.west,kind=labTrees?'trees':'roof'
  text('afterTitle',labTrees?(o.mature?'Mature trees':'New trees'):west+' m west')
  function draw(id,pct,k,w){
    const project=Model.shadow(t,k,w,o.mature)
    const base=k==='roof'?[{x:-w,y:0,w:4.5,h:2.5}]:[-1.1,1.1].map(y=>({x:-2.4,y,r:o.mature?2.1:.65}))
    const shape=c=>c.r?'<circle cx="'+c.x+'" cy="'+(-c.y)+'" r="'+c.r+'"/>':
      '<rect x="'+(c.x-c.w/2)+'" y="'+(-c.y-c.h/2)+'" width="'+c.w+'" height="'+c.h+'"/>'
    $(id).innerHTML='<defs><pattern id="hatch'+id+'" width=".26" height=".26" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><path d="M0 0v.26" stroke="#385644" stroke-width=".07"/></pattern></defs>'+
    '<path d="M-5 2.35H5" stroke="#cca676" stroke-width=".06"/><path d="M-5 2.7H5" stroke="#dcbb8a" stroke-width=".06" stroke-dasharray=".54 .27"/>'+
    '<rect x="-2" y="-1" width="4" height="2" fill="#ffc066"/><g fill="#429481" opacity=".8">'+project.map(shape).join('')+'</g>'+
    '<g stroke="#174938" stroke-width=".04" fill="url(#hatch'+id+')">'+base.map(shape).join('')+'</g>'+
    '<rect x="-2" y="-1" width="4" height="2" fill="none" stroke="#092b22" stroke-dasharray=".2 .09" stroke-width=".065"/>'
    text(pct,Math.round(Model.area(t,k,w,o.mature)/8*100)+'% shaded')
  }
  draw('before','pctA','roof',0);draw('after','pctB',kind,west)
  const hrs=labTrees?Model.tree[+o.mature]*o.survival/100:plan.fit.hours
  text('gain',f(hrs)+' vs '+f(Model.centered)+' m²·h')
  text('explain',labTrees?'The view assumes both trees grow. The five-hour total applies '+o.survival+'% pair success. Change maturity in the plan.':
  'Over five hours, the best permitted shift adds '+f(100*(hrs/Model.centered-1))+'% shade inside the queue with the same roof area.')
}
function download(){
  const rows=[['OSM node','Stop','Ward ID','Ward name','Latitude','Longitude','Ward surface C','Mapped route labels','Priority (0-1)','Design','Cost INR','Modeled shade m2 h','Budget INR','Heat weight %','Tree maturity','Pair success %','Roof west m','Map','Existing shade 12 14 16','Waiting counts','Footpath clearance','Utility conflict','Quote INR','Decision']]
  for(const s of plan.picks)rows.push([s.node,s.stop,s.id,s.name,s.lat,s.lon,s.temp,s.routes,s.priority.toFixed(4),kind(s),s.cost*10000,s.hours.toFixed(2),o.budget*10000,o.heat,o.mature?'mature':'new',o.survival,s.kind==='roof'?plan.fit.west:'',loc(s),'','','','','',''])
  rows.push(['© OpenStreetMap contributors via Anybus, ODbL 1.0','https://www.openstreetmap.org/copyright','Ward heat via UrbanPulse Bengaluru / Landsat','BBMP OpenCity 2023','Illustrative costs. Survey required.'])
  function cell(v){const x=String(v);return '"'+(/^\s*[=+@-]/.test(x)?"'":'')+x.replaceAll('"','""')+'"'}
  const file=new Blob(['\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download='ShadeShift-visits.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

function sweep(){
  if(!$('stability').open)return
  const hidden=new Set(blocked.keys())
  const runs=[0,25,50,75,100].map(heat=>new Set(Planner.run({...o,heat},hidden).picks.map(p=>p.node)))
  $('sweep').innerHTML=plan.picks.map(s=>'<tr><td>'+safe(s.stop)+'</td>'+runs.map(set=>'<td>'+(set.has(s.node)?'<span aria-label="Selected">●</span>':'<span aria-label="Excluded">–</span>')+'</td>').join('')+'</tr>').join('')
}
$('stability').ontoggle=sweep
setup()
