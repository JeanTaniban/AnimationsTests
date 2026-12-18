// One-quantum lookahead peak compressor. All channels share a gain to preserve stereo.
export const threshold=10**(-6/20),ceiling=10**(-1/20),ratio=12;
export function peakGain(peak){
 if(peak<=threshold)return 1;
 return Math.min(1,threshold*(peak/threshold)**(1/ratio)/peak,ceiling/peak);
}
export class MicLimiter{
 constructor(rate){this.release=1-Math.exp(-1/(rate*.08));this.gain=1;this.previousGain=1;this.previous=[];}
 process(input,output){
  if(!output.length)return;
  const n=output[0].length;
  if(this.previous.length!==output.length||this.previous[0]?.length!==n){
   this.previous=output.map(()=>new Float32Array(n));this.gain=1;this.previousGain=1;
  }
  let peak=0;
  for(const channel of input)for(const sample of channel)if(Number.isFinite(sample))peak=Math.max(peak,Math.abs(sample));
  const nextGain=peakGain(peak),target=Math.min(this.previousGain,nextGain);
  // Start the gain ramp before the loud quantum arrives, and never exceed the safe gain for the quantum being emitted.
  this.gain=Math.min(this.gain,this.previousGain);
  const attackStep=Math.max(0,(this.gain-target)/n);
  for(let i=0;i<n;i++){
   if(this.gain>target)this.gain=Math.max(target,this.gain-attackStep);
   else this.gain+=(target-this.gain)*this.release;
   for(let c=0;c<output.length;c++){
    const previous=this.previous[c],sample=(input[c]||input[0])?.[i]??0;
    output[c][i]=previous[i]*this.gain;
    previous[i]=Number.isFinite(sample)?sample:0;
   }
  }
  this.previousGain=nextGain;
 }
}
if(typeof AudioWorkletProcessor!=="undefined"){
 class MicLimiterProcessor extends AudioWorkletProcessor{
  constructor(){super();this.limiter=new MicLimiter(sampleRate);}
  process(inputs,outputs){this.limiter.process(inputs[0]||[],outputs[0]||[]);return true;}
 }
 registerProcessor("sync-mic-limiter",MicLimiterProcessor);
}
