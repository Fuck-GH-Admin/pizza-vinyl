export const wrap=x=>x-Math.floor(x)
export const distance=x=>wrap(x+.5)-.5
export const minWidth=1/60
export function locate(slices,origin,point){
  let start=origin
  const offset=wrap(point-origin)
  for(let i=0;i<slices.length;i++){
    const width=slices[i].width
    if(offset<start-origin+width||i===slices.length-1)
      return {index:i,start,fraction:(offset-(start-origin))/width}
    start+=width
  }
}
// Keep the far boundaries of both neighbors fixed, including across zero.
export function resize(old,origin,index,delta){
  const slices=old.map(s=>({...s}))
  const left=slices[wrapIndex(index-1,slices)],right=slices[index]
  const d=Math.max(minWidth-left.width,Math.min(right.width-minWidth,delta))
  left.width+=d;right.width-=d
  return {slices,origin:wrap(origin+(index===0?d:0))}
}
const wrapIndex=(i,xs)=>(i+xs.length)%xs.length
// A rigid sector follows the finger. Crossing a neighboring sector's center
// changes the circular ordering. Its angular width never changes.
export function move(old,origin,index,delta){
  const slices=old.slice(index).concat(old.slice(0,index))
  const start=origin+old.slice(0,index).reduce((a,s)=>a+s.width,0)
  const target=slices.shift()
  let covered=0
  if(slices.length>1){
    for(let n=0;n<slices.length;n++){
      const near=delta>0?slices[0]:slices.at(-1)
      if(Math.abs(delta)%1<covered+(target.width+near.width)/2)break
      covered+=near.width
      if(delta>0)slices.push(slices.shift())
      else slices.unshift(slices.pop())
    }
  }
  return {slices:[target,...slices],origin:wrap(start+delta)}
}
