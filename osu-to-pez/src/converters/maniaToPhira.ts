import type { ManiaChart, ManiaNote, RatingStats, TimingPoint } from "../types";
type Beat=[number,number,number];
function gcd(a:number,b:number):number { return b===0?Math.abs(a):gcd(b,a%b); }
export function toBeat(value:number):Beat {
  const whole=Math.floor(value), denominator=1_000_000;
  const numerator=Math.round((value-whole)*denominator);
  if(numerator>=denominator) return [whole+1,0,1];
  if(numerator===0) return [whole,0,1];
  const divisor=gcd(numerator,denominator);
  return [whole,numerator/divisor,denominator/divisor];
}
function redlinesOf(points:TimingPoint[]):TimingPoint[] { return points.filter((point)=>!point.inherited&&point.bpm>0).sort((a,b)=>a.timeMs-b.timeMs); }
export function timeToBeat(timeMs:number,points:TimingPoint[]):number {
  const redlines=redlinesOf(points);
  if(!redlines.length) return timeMs/500;
  const first=redlines[0];
  if(timeMs<first.timeMs) return ((timeMs-first.timeMs)*first.bpm)/60000;
  let beat=0, previous=first;
  for(let i=1;i<redlines.length;i+=1) {
    const next=redlines[i];
    if(timeMs<next.timeMs) break;
    beat+=((next.timeMs-previous.timeMs)*previous.bpm)/60000;
    previous=next;
  }
  return beat+((timeMs-previous.timeMs)*previous.bpm)/60000;
}
export function estimateRating(chart:ManiaChart):RatingStats {
  const noteCount=chart.notes.length, holdCount=chart.notes.filter((note)=>note.isHold).length;
  const durationSeconds=Math.max(1,chart.durationMs/1000), avgNps=noteCount/durationSeconds;
  const holdRatio=holdCount/Math.max(1,noteCount);
  const bpms=redlinesOf(chart.timingPoints).map((point)=>point.bpm);
  const bpmMin=bpms.length?Math.min(...bpms):120, bpmMax=bpms.length?Math.max(...bpms):120;
  const densityScore=Math.min(4,(avgNps/(5+chart.keyCount*.8))*4);
  const bpmScore=Math.min(1.5,Math.max(0,(bpmMax-90)/70));
  const keyScore=Math.max(0,(chart.keyCount-4)/6), holdScore=holdRatio*.8, lengthScore=Math.min(.5,durationSeconds/240);
  const rating=Math.max(1,Math.min(10,Math.round(1+densityScore+bpmScore+keyScore+holdScore+lengthScore)));
  return {rating,bpmMin,bpmMax,avgNps,holdRatio,durationSeconds};
}
function laneX(note:ManiaNote,keyCount:number):number { return Number((((note.column+.5)/keyCount-.5)*1350).toFixed(4)); }
export function convertManiaToRpe(chart:ManiaChart):{json:string;stats:RatingStats;offsetMs:number} {
  const redlines=redlinesOf(chart.timingPoints);
  const first=redlines[0]??{timeMs:0,bpm:120,inherited:false,beatLengthMs:500,svMultiplier:1};
  const tempos=redlines.length?redlines:[first];
  const BPMList=tempos.map((point)=>({bpm:Number(point.bpm.toFixed(6)),startTime:toBeat(timeToBeat(point.timeMs,chart.timingPoints))}));
  const notes=chart.notes.map((note)=>({
    type:note.isHold?2:1,startTime:toBeat(timeToBeat(note.timeMs,chart.timingPoints)),
    endTime:toBeat(timeToBeat(note.endTimeMs,chart.timingPoints)),positionX:laneX(note,chart.keyCount),
    above:1,alpha:255,isFake:0,speed:1,size:1,visibleTime:999999,yOffset:0
  }));
  const stats=estimateRating(chart), offsetMs=-Math.round(first.timeMs);
  const rpe={
    BPMList,
    META:{RPEVersion:153,background:chart.metadata.backgroundFilename||"background.png",charter:chart.metadata.creator,composer:chart.metadata.artist,
      illustration:chart.metadata.artist,level:chart.metadata.difficultyName+" Lv."+stats.rating,name:chart.metadata.title,
      offset:offsetMs,song:chart.metadata.audioFilename||"song.mp3"},
    judgeLineList:[{Group:0,Name:"osu!mania",Texture:"line.png",anchor:[.5,.5],father:-1,isCover:1,notes,
      numOfNotes:chart.notes.filter((note)=>!note.isHold).length,zOrder:0,bpmfactor:1,eventLayers:[null]}]
  };
  return {json:JSON.stringify(rpe,null,2),stats,offsetMs};
}