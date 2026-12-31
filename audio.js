import {RATE,TURN,gainFor,render} from './engine.js'
export {RATE,TURN}
const stereo=new OfflineAudioContext(2,1,RATE)
const context=new AudioContext({latencyHint:'interactive'})
export function unlock(){if(context.state!=='running') return context.resume()}

async function convert(file){
  const worker=new Worker(new URL('decode.js',import.meta.url))
  try{
    return await new Promise((resolve,reject)=>{
      worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data)
      worker.onerror=()=>reject(Error('无法加载备用音轨解码器'))
      worker.postMessage(file)
    })
  }finally{worker.terminate()}
}

export async function readTrack(file){
  let channels
  try{
    const buf=await stereo.decodeAudioData(await file.arrayBuffer())
    if(!buf.length)throw Error()
    channels=[buf.getChannelData(0),buf.getChannelData(buf.numberOfChannels>1?1:0)]
  }catch{
    const pcm=await convert(file)
    channels=[new Float32Array(pcm.left),new Float32Array(pcm.right)]
  }
  return {channels,gain:gainFor(channels),length:channels[0].length}
}

let epoch=0,cursor=0,next=0,layout,timer
const queue=new Set()
export const running=()=>timer!==undefined
export const position=()=>running()?Math.max(cursor,Math.floor((context.currentTime-epoch)*RATE)):cursor
export function pause(){
  cursor=position()
  clearInterval(timer);timer=undefined
  for(const src of queue)src.stop()
  queue.clear()
}
export function rewind(){pause();cursor=0}
function schedule(){
  if(next<position())next=position()+480
  while(next<position()+RATE*.45){
    const size=4800, data=render(layout,next,size)
    const buffer=context.createBuffer(2,size,RATE)
    data.forEach((a,c)=>buffer.copyToChannel(a,c))
    const src=context.createBufferSource()
    src.buffer=buffer;src.connect(context.destination)
    src.onended=()=>queue.delete(src)
    queue.add(src);src.start(epoch+next/RATE)
    next+=size
  }
}
export function play(slices,origin){
  pause()
  const tracks=slices.map(s=>s.track)
  const length=Math.max(...tracks.map(t=>t?.length||0))
  if(!length)return
  let sum=0
  const ends=slices.map(s=>Math.round((sum+=s.width)*TURN))
  ends[ends.length-1]=TURN
  layout={ends,tracks,start:Math.round(origin*TURN),period:Math.ceil(length/TURN)*TURN}
  epoch=context.currentTime+.03-cursor/RATE
  next=cursor;schedule();timer=setInterval(schedule,80)
}
