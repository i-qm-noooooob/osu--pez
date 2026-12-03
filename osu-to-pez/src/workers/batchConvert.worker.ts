import JSZip from "jszip";
import {parseOsuMania} from "../parsers/osuManiaParser";
import {convertManiaToRpe} from "../converters/maniaToPhira";
import type {WorkerResult} from "../types";
interface RequestMessage{id:string;files:File[]}
const scope=self as unknown as DedicatedWorkerGlobalScope;
const basename=(value:string)=>value.replace(/\\/g,"/").split("/").pop()?.toLowerCase()??value.toLowerCase();
const isAudio=(name:string)=>/\.(mp3|ogg|wav|m4a|flac)$/i.test(name);
const isImage=(name:string)=>/\.(png|jpe?g)$/i.test(name);
function failure(name:string,error:unknown):WorkerResult{
 return {id:crypto.randomUUID(),name,chartJson:"",metadata:{title:name,artist:"",creator:"",difficultyName:"",audioFilename:"",sourceFilename:name,backgroundFilename:"background.png"},
  keyCount:0,noteCount:0,holdCount:0,stats:{rating:0,bpmMin:0,bpmMax:0,avgNps:0,holdRatio:0,durationSeconds:0},warnings:[],error:error instanceof Error?error.message:String(error)};
}
async function build(text:string,name:string,audioBlob?:Blob,audioName="",backgroundBlob?:Blob,backgroundName=""):Promise<WorkerResult>{
 const chart=parseOsuMania(text,name),converted=convertManiaToRpe(chart),warnings=[...chart.warnings];
 if(!audioBlob)warnings.push("Audio is missing. Add the AudioFilename file or use an .osz archive; only chart.json can be exported.");
 const rpe=JSON.parse(converted.json) as {judgeLineList:Array<{notes:Array<{type:number}>}>};
 const outputNotes=rpe.judgeLineList[0]?.notes??[];
 const convertedObjectCount=outputNotes.length;
 const differencePercent=Math.abs(convertedObjectCount-chart.notes.length)/Math.max(1,chart.notes.length)*100;
 const expectedHolds=chart.notes.filter(note=>note.isHold).length;
 const convertedHolds=outputNotes.filter(note=>note.type===2).length;
 if(differencePercent>5)warnings.push("Validation warning: converted object count differs from the source by more than 5%.");
 if(convertedHolds!==expectedHolds)warnings.push("Validation warning: Hold Note count changed during conversion.");
 return {id:crypto.randomUUID(),name:chart.metadata.title+" - "+chart.metadata.difficultyName,chartJson:converted.json,
  metadata:{...chart.metadata,audioFilename:audioName||chart.metadata.audioFilename||"song.mp3",backgroundFilename:backgroundName||"background.png"},
  keyCount:chart.keyCount,noteCount:chart.notes.filter(note=>!note.isHold).length,holdCount:expectedHolds,
  stats:converted.stats,warnings,audioBlob,backgroundBlob,previewNotes:chart.notes,convertedObjectCount,differencePercent};
}
async function handle(files:File[]):Promise<WorkerResult[]>{
 const results:WorkerResult[]=[],audioFiles=files.filter(file=>isAudio(file.name)),imageFiles=files.filter(file=>isImage(file.name));
 for(const file of files){
  if(/\.osz$/i.test(file.name)){
   const archive=await JSZip.loadAsync(file);
   const osuEntries=Object.values(archive.files).filter(entry=>!entry.dir&&/\.osu$/i.test(entry.name));
   for(const entry of osuEntries){
    const text=await entry.async("string");
    try{
     const chart=parseOsuMania(text,entry.name),wanted=basename(chart.metadata.audioFilename);
     const audioEntry=Object.values(archive.files).find(item=>!item.dir&&basename(item.name)===wanted&&isAudio(item.name));
     const audio=audioEntry?await audioEntry.async("blob"):undefined;
     const imageEntry=Object.values(archive.files).find(item=>!item.dir&&basename(item.name)===basename(chart.metadata.backgroundFilename)&&isImage(item.name));
     const background=imageEntry?await imageEntry.async("blob"):undefined;
     results.push(await build(text,entry.name,audio,audioEntry?basename(audioEntry.name):"",background,imageEntry?basename(imageEntry.name):""));
    }catch(error){results.push(failure(entry.name,error));}
   }
  }else if(/\.osu$/i.test(file.name)){
   const text=await file.text();
   try{
    const chart=parseOsuMania(text,file.name),wanted=basename(chart.metadata.audioFilename);
    let audio=audioFiles.find(item=>basename(item.name)===wanted);
    if(!audio&&audioFiles.length===1)audio=audioFiles[0];
    const image=imageFiles.find(item=>basename(item.name)===basename(chart.metadata.backgroundFilename))||(imageFiles.length===1?imageFiles[0]:undefined);
    results.push(await build(text,file.name,audio,audio?.name??"",image,image?.name??""));
   }catch(error){results.push(failure(file.name,error));}
  }
 }
 if(!results.length)throw new Error("Select at least one .osu or .osz file.");
 return results;
}
scope.onmessage=async(event:MessageEvent<RequestMessage>)=>{
 try{scope.postMessage({type:"complete",id:event.data.id,results:await handle(event.data.files)});}
 catch(error){scope.postMessage({type:"failed",id:event.data.id,error:error instanceof Error?error.message:String(error)});}
};