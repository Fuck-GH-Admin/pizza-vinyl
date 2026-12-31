import assert from 'node:assert/strict'
import {locate,resize,move,wrap,minWidth} from './model.js'
import {render,TURN,RATE,gainFor} from './engine.js'
const slices=[.25,.25,.5].map((width,i)=>({width,i}))
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6)
const consistent=({slices,origin})=>{
  close(slices.reduce((a,b)=>a+b.width,0),1)
  assert(slices.every(s=>s.width>=minWidth-1e-9))
  assert(origin>=0&&origin<1)
}
assert.equal(locate(slices,.9,.1).index,0)
assert.equal(locate(slices,.9,.2).index,1)
for(let i=0;i<3;i++)for(let n=-200;n<=200;n++){
  const shift=n/100, resized=resize(slices,.91,i,shift)
  consistent(resized)
  close(resized.slices[(i+1)%3].width,slices[(i+1)%3].width)
  const moved=move(slices,.91,i,shift)
  consistent(moved)
  const mid=wrap(.91+[.125,.375,.75][i]+shift)
  assert.equal(moved.slices[locate(moved.slices,moved.origin,mid).index].i,i)
  for(const s of moved.slices)close(s.width,slices[s.i].width)
}
const tracks=[.1,.3,.5].map(v=>{
  const a=Float32Array.from({length:2*TURN},(_,j)=>v+j/1e6)
  return {channels:[a,a],length:a.length,gain:1}
})
const layout={ends:[TURN/3,TURN*2/3,TURN],tracks,start:0,period:2*TURN}
const all=render(layout,0,TURN*3)[0]
for(let i=0;i<9;i++){
  const t=i*TURN/3+120
  close(all[t],tracks[i%3].channels[0][t%(TURN*2)])
}
for(let i=0;i<all.length;i+=4800)
  assert.deepEqual(render(layout,i,4800)[0],all.slice(i,i+4800))
const sine=Float32Array.from({length:RATE},(_,i)=>Math.sin(i*2*Math.PI*1000/RATE))
const g=gainFor([sine,sine])
assert(g>.15&&g<.17)
console.log('Geometry, wraparound, synchronous audio, joins and gain OK.')
