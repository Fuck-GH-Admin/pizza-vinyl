import * as audio from './audio.js'
import {wrap,distance,minWidth,locate,resize,move} from './model.js'

const canvas=document.querySelector('canvas'), g=canvas.getContext('2d')
const picker=document.querySelector('input'), status=document.querySelector('output')
const tau=2*Math.PI, paper='#f6f4ee', ink='#202130'
const palette=['#5455e8','#ff704a','#ffca3b','#30b69c','#ff90bb','#83c8ff','#b18bf8','#9dc849']
let slices=[{width:1,color:'#dad9d4'}], origin=.09, colorIndex=0
let gesture,drop,pick,busy,hover,notice,request,last=0
let scale=1, resume=false, lastLift=-1
const saved=[]
function remember(state){
  saved.push(state)
  // Reclaim decoded buffers when they are no longer visible.
  if(saved.length>5)saved.shift()
}
function snapshot(){return {slices,origin}}
function apply(state){slices=state.slices;origin=state.origin;paint()}
function angle(){return wrap(audio.position()/audio.TURN)}
function tell(message){
  clearTimeout(notice);status.textContent=message
  notice=setTimeout(()=>{status.textContent=''},3200)
}
function paint(){if(!request)request=requestAnimationFrame(draw)}
function size(){
  const n=Math.round(canvas.clientWidth*Math.min(devicePixelRatio||1,3))
  canvas.width=canvas.height=n
  paint()
}
new ResizeObserver(size).observe(canvas)
function disk(r,color){
  g.beginPath();g.arc(0,0,r,0,tau);g.fillStyle=color;g.fill()
}
function arc(r,a,b,thick,color){
  g.beginPath();g.arc(0,0,r,a,b);g.lineWidth=thick;g.strokeStyle=color;g.stroke()
}
function wedge(start,width,r,color){
  g.fillStyle=color;g.beginPath();g.moveTo(0,0)
  g.arc(0,0,r,-tau*(start+width),-tau*start);g.closePath();g.fill()
}
function draw(now){
  request=0
  const dt=Math.min(60,now-last);last=now
  const focus=drop||busy
  if(focus&&lastLift!==focus.index)scale=1
  lastLift=focus?.index??-1
  const goal=focus?1.075:1
  scale+=(goal-scale)*(1-Math.exp(-dt/65))
  const n=canvas.width,R=n*.424
  g.setTransform(R,0,0,R,n/2,n/2);g.clearRect(-1.3,-1.3,2.6,2.6)
  const turning=audio.running(), blank=slices.length===1&&!slices[0].track
  g.save();g.rotate(tau*(angle()-origin)-Math.PI/2)
  const lift=focus?.index??hover?.index
  const expanded=focus?scale:hover?.zone==='rim'&&!gesture?1.014:1
  const radius=Math.max(1,expanded)
  disk(.998,ink)
  let start=0,selected
  for(const [i,s] of slices.entries()){
    if(i===lift)selected={start,...s}
    wedge(start,s.width,1,s.color)
    start+=s.width
  }
  if(blank){
    // A two-color illustration previews the very first bisection.
    wedge(0,.5,1,palette[0]);wedge(.5,.5,1,palette[1])
  }
  if(selected&&expanded>1){
    if(blank){
      wedge(0,.5,expanded,palette[0]);wedge(.5,.5,expanded,palette[1])
    }else wedge(selected.start,selected.width,expanded,selected.color)
  }
  g.lineCap='round'
  for(const r of [.33,.35,.58,.76,.78,.93])
    arc(r,0,tau,.0027,'rgba(28,24,54,.17)')
  for(const [r,a,b] of [[.42,.2,1.42],[.46,4,5.5],[.64,2.7,4.4],[.68,2.98,3.43],[.83,.46,2.12],[.87,4.83,5.7]])
    arc(r,a,b,.007,'rgba(255,255,255,.53)')
  if(!blank){
    start=0
    for(const [i,s] of slices.entries()){
      if(slices.length>1){
        const active=gesture?.zone==='seam'?gesture.index===i:hover?.zone==='seam'&&hover.index===i
        g.save();g.rotate(-tau*start)
        g.beginPath();g.moveTo(.13,0);g.lineTo(.999,0)
        g.lineWidth=active?.016:.006;g.strokeStyle=paper;g.stroke()
        g.restore()
      }
      start+=s.width
    }
  }
  if(focus){
    const center=selected.start+(focus.fraction<.5?0:selected.width/2)
    wedge(center,selected.width/2,radius,'rgba(255,255,255,.26)')
  }
  g.restore()
  // A single stationary stylus. The spindle is also the transport.
  g.lineCap='round'
  g.beginPath();g.moveTo(0,-1.127);g.lineTo(0,-.699)
  g.lineWidth=.035;g.strokeStyle=paper;g.stroke()
  g.lineWidth=.019;g.strokeStyle=ink;g.stroke()
  disk(.161,paper);disk(.142,ink)
  if(busy){
    arc(.076,now/180,now/180+4,.015,paper)
  }else if(gesture?.moved&&gesture.zone==='seam'){
    const value=slices[gesture.index].width*100
    g.save();g.scale(.001,.001);g.font='bold 71px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillStyle=paper
    g.fillText(Math.round(value)+'%',0,0);g.restore()
  }else if(blank){
    g.beginPath();g.moveTo(-.046,0);g.lineTo(.046,0);g.moveTo(0,-.046);g.lineTo(0,.046)
    g.strokeStyle=paper;g.lineWidth=.016;g.stroke()
  }else if(turning||resume){
    g.fillStyle=paper;g.fillRect(-.041,-.046,.027,.092);g.fillRect(.014,-.046,.027,.092)
  }else{
    g.beginPath();g.moveTo(.058,0);g.lineTo(-.032,-.053);g.lineTo(-.032,.053);g.closePath()
    g.fillStyle=paper;g.fill()
  }
  if(turning||busy||Math.abs(goal-scale)>.001)paint()
}
function hit(e){
  const b=canvas.getBoundingClientRect(), R=b.width*.424
  const x=(e.clientX-b.left-b.width/2)/R,y=(e.clientY-b.top-b.height/2)/R
  const r=Math.hypot(x,y),point=wrap(angle()-.25-Math.atan2(y,x)/tau)
  const area=locate(slices,origin,point)
  const base={...area,r,point}
  const touch=e.pointerType==='touch'
  if(r>1.045)return {...base,zone:'outside'}
  if(r<Math.max(.16,23/R))return {...base,zone:'hub'}
  if(slices.length>1){
    if(r>1-Math.max(.108,(touch?22:14)/R))return {...base,zone:'rim'}
    const w=slices[area.index].width
    const gap=Math.min(area.fraction,1-area.fraction)*w*tau*r*R
    if(gap<Math.min(touch?16:9,.31*w*tau*r*R))
      return {...base,zone:'seam',index:(area.index+(area.fraction>.5?1:0))%slices.length}
  }
  return {...base,zone:'face'}
}
function hold(){
  resume=audio.running();audio.pause();hover=null;paint()
}
function release(){
  if(resume)audio.play(slices,origin)
  resume=false;paint()
}
function toggle(){
  audio.unlock()
  if(!slices.some(s=>s.track)){choose({index:0,fraction:.25});return}
  if(audio.running())audio.pause()
  else audio.play(slices,origin)
  hover=null;paint()
}
function choose(area){
  pick=area;picker.value=''
  picker.click()
}
async function insert(files,area){
  const list=Array.from(files)
  if(!list.length){release();return}
  const old=snapshot()
  busy=area;hover=null;paint()
  let inserted=0
  try{
    for(const file of list){
      const {index,fraction}=busy
      const s=slices[index]
      if(s.width/2<minWidth){tell('扇区太窄了，先拖大一点');break}
      const track=await audio.readTrack(file)
      let color
      if(slices.length===1&&!s.track){
        color=palette[fraction<.5?0:1]
        colorIndex=fraction<.5?1:0
      }else{
        const used=new Set(slices.map(part=>part.color))
        const adjacent=slices[(index+(fraction<.5?-1:1)+slices.length)%slices.length]
        const fresh=palette.some(c=>!used.has(c))
        do{color=palette[colorIndex++%palette.length]}
        while(fresh?used.has(color):color===s.color||color===adjacent.color)
      }
      const part={width:s.width/2,track,color}
      const rest={...s,width:s.width/2}
      const before=fraction<.5
      slices=slices.slice()
      slices.splice(index,1,...(before?[part,rest]:[rest,part]))
      busy={index:index+(before?1:0),fraction:.25}
      inserted++
      paint()
    }
  }catch(e){tell(e.message||'没有找到可用的音轨')}
  finally{
    if(inserted)remember(old)
    busy=null;release()
  }
}
picker.onchange=()=>{
  const area=pick;pick=null
  if(area)insert(picker.files,area)
}
picker.oncancel=()=>{pick=null;release()}
canvas.onpointerdown=e=>{
  if(gesture||busy||pick||drop||e.button!==0)return
  const h=hit(e)
  if(h.zone==='outside')return
  audio.unlock()
  hold()
  gesture={...h,id:e.pointerId,x:e.clientX,y:e.clientY,old:snapshot(),delta:0,last:h.point}
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
  if(busy||pick||drop)return
  const h=hit(e), a=gesture
  if(!a){
    hover=h.zone==='outside'?null:h
    canvas.style.cursor=({seam:'ew-resize',rim:'grab',outside:'default'})[h.zone]||'pointer'
    paint();return
  }
  if(e.pointerId!==a.id)return
  if(!a.moved&&Math.hypot(e.clientX-a.x,e.clientY-a.y)<5)return
  a.moved=true
  if(h.r<.12)return
  a.delta+=distance(h.point-a.last);a.last=h.point
  if(a.zone==='seam'||a.zone==='rim'){
    canvas.style.cursor='grabbing'
    apply((a.zone==='seam'?resize:move)(a.old.slices,a.old.origin,a.index,a.delta))
  }
}
function finish(e,cancel){
  const a=gesture
  if(!a||a.id!==e.pointerId)return
  gesture=null;canvas.style.cursor='pointer'
  if(cancel){apply(a.old);release();return}
  if(!a.moved){
    if(a.zone==='hub'){
      const wasPlaying=resume;resume=false
      if(!wasPlaying)toggle()
      paint();return
    }
    if(a.zone!=='seam'){choose(a);return}
  }else if(a.zone==='rim'||a.zone==='seam'){
    if(a.zone==='seam'){
      const left=(a.index+slices.length-1)%slices.length
      const remove=a.delta>a.old.slices[a.index].width+0.012?a.index:
        a.delta< -a.old.slices[left].width-.012?left:-1
      if(remove>=0){
        const other=remove===left?a.index:left
        slices[other].width+=slices[remove].width
        if(remove===0&&a.index===0)origin=wrap(origin+slices[0].width)
        slices.splice(remove,1)
        if(!slices.some(s=>s.track)){audio.rewind();resume=false}
      }
    }
    remember(a.old)
  }
  release()
}
canvas.onpointerup=e=>finish(e,false)
canvas.onpointercancel=canvas.onlostpointercapture=e=>finish(e,true)
canvas.onpointerleave=()=>{hover=null;paint()}
canvas.oncontextmenu=e=>e.preventDefault()
function dragEnd(){
  if(drop){drop=null;release()}
}
window.addEventListener('dragover',e=>{
  e.preventDefault()
  if(busy||gesture||pick){e.dataTransfer.dropEffect='none';return}
  const h=hit(e)
  if(h.zone==='outside'){dragEnd();e.dataTransfer.dropEffect='none';return}
  if(!drop)hold()
  drop={...h,index:locate(slices,origin,h.point).index}
  e.dataTransfer.dropEffect='copy';paint()
})
window.addEventListener('dragleave',e=>{if(!e.relatedTarget&&(e.target===canvas||e.clientX<=0||e.clientY<=0))dragEnd()})
window.addEventListener('dragend',dragEnd)
window.addEventListener('drop',e=>{
  e.preventDefault()
  if(busy||gesture||pick)return
  const h=hit(e)
  if(h.zone==='outside'){dragEnd();return}
  if(!drop)hold()
  drop=null;audio.unlock()
  insert(e.dataTransfer.files,locate(slices,origin,h.point))
})
window.addEventListener('keydown',e=>{
  if(busy||pick||drop||gesture||e.repeat)return
  if(e.code==='Space'){e.preventDefault();toggle()}
  if(e.key==='Enter'){audio.unlock();hold();choose(locate(slices,origin,angle()))}
  if(e.key==='Backspace'||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z')){
    e.preventDefault()
    if(saved.length){hold();apply(saved.pop());release()}
  }
  if(e.key==='Home'){e.preventDefault();hold();audio.rewind();release()}
})
size()
