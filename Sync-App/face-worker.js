// Classic worker: MediaPipe's WASM loader can use importScripts. No video or frame leaves the device.
let engine;
self.onmessage=async e=>{
 const {type,id,bitmap,time,stamp}=e.data;
 try{
  if(type==="init"){const {makeFaceEngine}=await import("./face-engine.mjs");engine=await makeFaceEngine();self.postMessage({id,ok:true});}
  else if(type==="sample"){const frame=engine.sample(bitmap,time,stamp);self.postMessage({id,frame},[frame]);}
 }catch(err){self.postMessage({id,error:err?.message||String(err)});}
 finally{bitmap?.close();}
};
