// One disposable worker per fallback. Only the pinned decoder is fetched.
// Local media is read from a File and passed to FFmpeg through its memory FS.
async function download(file,hash){
  for(const prefix of ['https://cdn.jsdelivr.net/npm/','https://unpkg.com/']){
    try{
      const res=await fetch(prefix+'@ffmpeg/core@0.12.10/dist/umd/'+file,
        {credentials:'omit',referrerPolicy:'no-referrer'})
      if(!res.ok)continue
      const data=await res.arrayBuffer()
      const digest=await crypto.subtle.digest('SHA-256',data)
      const hex=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
      if(hex===hash)return data
    }catch{/* Try the second mirror without sending any user data. */}
  }
  throw Error('备用解码器下载失败，请检查网络')
}
self.onmessage=async({data:file})=>{
  try{
    const [js,wasm]=await Promise.all([
      download('ffmpeg-core.js','b266ab5b952555881dd6310663986994a182acb2b7ff25cf10a25f7a37ac2b21'),
      download('ffmpeg-core.wasm','9f57947a5bd530d8f00c5b3f2cb2a3492faa7e5d823315342d6a8656d0a6b7b7')
    ])
    const url=URL.createObjectURL(new Blob([js],{type:'text/javascript'}))
    try{importScripts(url)}finally{URL.revokeObjectURL(url)}
    const core=await self.createFFmpegCore({wasmBinary:new Uint8Array(wasm)})
    core.FS.writeFile('source',new Uint8Array(await file.arrayBuffer()))
    core.exec('-protocol_whitelist','file','-i','source','-map','0:a:0','-vn','-ac','2',
      '-ar','48000','-f','f32le','pcm')
    if(core.ret!==0)throw Error('没有找到可解码的音轨')
    const bytes=core.FS.readFile('pcm')
    if(!bytes.byteLength)throw Error('音轨为空')
    const pcm=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4)
    const left=new Float32Array(pcm.length/2),right=new Float32Array(pcm.length/2)
    for(let i=0;i<left.length;i++){left[i]=pcm[2*i];right[i]=pcm[2*i+1]}
    self.postMessage({left:left.buffer,right:right.buffer},[left.buffer,right.buffer])
  }catch(e){self.postMessage({error:/[\u4e00-\u9fa5]/.test(e.message)?e.message:'音轨解码失败，试试其他文件'})}
}
