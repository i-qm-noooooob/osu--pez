import type { SpeedMode } from "../types";
export function speedProfile(playbackRate:number,mode:SpeedMode):{rate:number;detune:number;effectiveSpeed:number} {
  const rate=Math.min(2,Math.max(.5,playbackRate));
  const detune=mode==="nightcore"?180:mode==="daycore"?-180:0;
  return {rate,detune,effectiveSpeed:rate*Math.pow(2,detune/1200)};
}
export async function transformAudio(blob:Blob,playbackRate:number,mode:SpeedMode):Promise<Blob> {
  const profile=speedProfile(playbackRate,mode);
  if(Math.abs(profile.effectiveSpeed-1)<.0001) return blob;
  const context=new AudioContext();
  try {
    const input=await context.decodeAudioData(await blob.arrayBuffer());
    const offline=new OfflineAudioContext(input.numberOfChannels,Math.max(1,Math.ceil(input.length/profile.effectiveSpeed)),input.sampleRate);
    const source=offline.createBufferSource(); source.buffer=input;
    source.playbackRate.value=profile.rate; source.detune.value=profile.detune;
    source.connect(offline.destination); source.start(0);
    return encodeWav(await offline.startRendering());
  } finally { await context.close(); }
}
function encodeWav(buffer:AudioBuffer):Blob {
  const channels=buffer.numberOfChannels,frames=buffer.length,blockAlign=channels*2,dataSize=frames*blockAlign;
  const out=new ArrayBuffer(44+dataSize),view=new DataView(out);
  const write=(offset:number,value:string)=>{for(let i=0;i<value.length;i+=1)view.setUint8(offset+i,value.charCodeAt(i));};
  write(0,"RIFF");view.setUint32(4,36+dataSize,true);write(8,"WAVE");write(12,"fmt ");
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,channels,true);
  view.setUint32(24,buffer.sampleRate,true);view.setUint32(28,buffer.sampleRate*blockAlign,true);
  view.setUint16(32,blockAlign,true);view.setUint16(34,16,true);write(36,"data");view.setUint32(40,dataSize,true);
  const channelData=Array.from({length:channels},(_,channel)=>buffer.getChannelData(channel));let offset=44;
  for(let frame=0;frame<frames;frame+=1)for(let channel=0;channel<channels;channel+=1){
    const sample=Math.max(-1,Math.min(1,channelData[channel][frame]));
    view.setInt16(offset,sample<0?sample*0x8000:sample*0x7fff,true);offset+=2;
  }
  return new Blob([out],{type:"audio/wav"});
}
let previewContext:AudioContext|null=null;
let previewSource:AudioBufferSourceNode|null=null;
export async function playPreview(blob:Blob,playbackRate:number,mode:SpeedMode):Promise<void> {
  stopPreview();previewContext??=new AudioContext();
  if(previewContext.state==="suspended")await previewContext.resume();
  const buffer=await previewContext.decodeAudioData(await blob.arrayBuffer()),profile=speedProfile(playbackRate,mode);
  previewSource=previewContext.createBufferSource();previewSource.buffer=buffer;
  previewSource.playbackRate.value=profile.rate;previewSource.detune.value=profile.detune;
  previewSource.connect(previewContext.destination);previewSource.start();
}
export function stopPreview():void {
  if(previewSource){try{previewSource.stop();}catch{/* already stopped */}previewSource.disconnect();previewSource=null;}
}