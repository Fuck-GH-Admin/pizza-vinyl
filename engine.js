// All time coordinates are shared across the record. A slice never restarts a song.
export const RATE=48000, TURN=86400
// BS.1770 K-weighting at 48 kHz. Gate the overlapping 400 ms windows, then
// use one constant gain for the entire track, with sample-peak headroom.
export function gainFor(channels){
  const hop=4800, blocks=new Float64Array(Math.ceil(channels[0].length/hop))
  let peak=0
  for(const samples of channels){
    let a=0,b=0,c=0,d=0
    for(let i=0;i<samples.length;i++){
      const x=samples[i]
      peak=Math.max(peak,Math.abs(x))
      const y=1.53512486*x+a
      a=-2.69169619*x+1.69065929*y+b
      b=1.19839281*x-.73248077*y
      const z=y+c
      c=-2*y+1.99004745*z+d
      d=y-.99007225*z
      blocks[(i/hop)|0]+=z*z/hop
    }
  }
  const energy=[]
  for(let i=0;i<blocks.length;i++){
    if(i>0&&(i+4)*hop>channels[0].length)break
    let e=0
    for(let j=i;j<i+4;j++) e+=(blocks[j]||0)/4
    if(e>1.1725e-7)energy.push(e)
  }
  if(!energy.length)return 1
  const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length
  const gate=mean(energy)*.1
  const lufs=-.691+10*Math.log10(mean(energy.filter(e=>e>=gate)))
  return Math.min(4,.84/peak,10**((-16-lufs)/20))
}
// Render small chunks, including a guard band so seam corrections are identical
// even when a splice falls on a scheduling boundary. Neither song is faded.
const pad=52
export function render(layout,first,count){
  const {ends,tracks,start,period}=layout
  const n=count+2*pad
  const out=[new Float32Array(n),new Float32Array(n)]
  const seams=[]
  let pos=0,prev
  while(pos<n){
    const t=first+pos-pad
    const phase=((t-start)%TURN+TURN)%TURN
    const at=((t%period)+period)%period
    const i=ends.findIndex(e=>phase<e), track=tracks[i]
    let size=Math.min(n-pos,ends[i]-phase,period-at)
    const active=track&&at<track.length?track:null
    if(active)size=Math.min(size,track.length-at)
    if(pos&&(active!==prev||at===0))seams.push(pos)
    if(active){
      for(let c=0;c<2;c++){
        const src=active.channels[c],dst=out[c]
        for(let j=0;j<size;j++) dst[pos+j]=src[at+j]*active.gain
      }
    }
    prev=active
    pos+=size
  }
  for(const s of seams){
    if(s<4||s+4>=n)continue
    for(const a of out){
      const slope=((a[s-1]-a[s-4])+(a[s+3]-a[s]))/6
      const jump=(a[s]-a[s-1]-slope)*.5
      for(let j=0;j<48&&s-1-j>=0&&s+j<n;j++){
        const u=j/47
        const delta=jump*(1-u*u*u*(10+u*(-15+6*u)))
        a[s-1-j]+=delta
        a[s+j]-=delta
      }
    }
  }
  return out.map(a=>a.subarray(pad,pad+count))
}
