import JSZip from "jszip";
import {parseOsuMania} from "../parsers/osuManiaParser";
import {convertManiaToRpe} from "../converters/maniaToPhira";
import type {WorkerResult} from "../types";
interface RequestMessage {id:string;files:File[]}
const scope=self as unknown as DedicatedWorkerGlobalScope;
const basename=(value:string)=>value.replace(/\\\\/g,"/").split("/").pop()?.toLowerCase()??value.toLowerCase();
const isAudio=(name:string)=>/\\.(mp3|ogg|wav|m4a|flac)$/i.test(name);
async function build(text:string,name:string,audioBlob?:Blob,audioName=""):Promise<WorkerResult>{
 const chart=parseOsuMania(text,name),converted=convertManiaToRpe(chart),warnings=[...chart.warnings];
 if(!audioBlob)warnings.push("Audio is missing. Add the AudioFilename file or use an .osz archive; only chart.json can be exported.");
 return {id:crypto.randomUUID(),name:chart.metadata.title+" - "+chart.metadata.difficultyName,chartJson:converted.json,
  metadata:{...chart.metadata,audioFilename:audioName||chart.metadata.audioFilename||"song.mp3"},
  keyCount:chart.keyCount,noteCount:chart.notes.filter(n=>!n.isHold).length,holdCount:chart.notes.filter(n=>n.isHold).length,
  stats:converted.stats,warnings,audioBlob,previewNotes:chart.notes};
}
async function safeBuild(text:string,name:string,audioBlob?:Blob,audioName=""):Promise<WorkerResult>{
 try{return await build(text,name,audioBlob,audioName);}
 catch(error){return {id:crypto.randomUUID(),name,chartJson:"",metadata:{title:name,artist:"",creator:"",difficultyName:"",audioFilename:"",sourceFilename:name,backgroundFilename:"background.png"},
  keyCount:0,noteCount:0,holdCount:0,stats:{rating:0,bpmMin:0,bpmMax:0,avgNps:0,holdRatio:0,durationSeconds:0},warnings:[],error:error instanceof Error?error.message:String(error)};}
}
async function handle(files:File[]):Promise<WorkerResult[]>{
 const results:WorkerResult[]=[],audioFiles=files.filter(f=>isAudio(f.name));
 for(const file of files){
  if(/\\.osz$/i.test(file.name)){
   const archive=await JSZip.loadAsync(file),osuFiles=Object.values(archive.files).filter(entry=>!entry.dir&&/\\.osu$/i.test(entry.name));
   for(const entry of osuFiles){
    const text=await entry.async("string");
    try{
     const parsed=parseOsuMania(text,entry.name),wanted=basename(parsed.metadata.audioFilename);
     const audioEntry=Object.values(archive.files).find(item=>!item.dir&&basename(item.name)===wanted&&isAudio(item.name));
     const audioBlob=audioEntry?await audioEntry.async("blob"):undefined;
     results.push(await safeBuild(text,entry.name,audioBlob,audioEntry?basename(audioEntry.name):""));
    }catch(error){results.push(await safeBuild(text,entry.name));if(results[results.length-1].error)results[results.length-1].error=error instanceof Error?error.message:String(error);}
   }
  }else if(/\\.osu$/i.test(file.name)){
   const text=await file.text();
   try{
    const parsed=parseOsuMania(text,file.name),wanted=basename(parsed.metadata.audioFilename);
    let audio=audioFiles.find(item=>basename(item.name)===wanted);if(!audio&&audioFiles.length===1)audio=audioFiles[0];
    results.push(await safeBuild(text,file.name,audio,audio?.name??""));
   }catch(error){results.push(await safeBuild(text,file.name));results[results.length-1].error=error instanceof Error?error.message:String(error);}
  }
 }
 if(!results.length)throw new Error("Select at least one .osu or .osz file.");
 return results;
}
scope.onmessage=async(event:MessageEvent<RequestMessage>)=>{
 try{scope.postMessage({type:"complete",id:event.data.id,results:await handle(event.data.files)});}
 catch(error){scope.postMessage({type:"failed",id:event.data.id,error:error instanceof Error?error.message:String(error)});}
};