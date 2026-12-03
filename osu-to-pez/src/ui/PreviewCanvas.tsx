import {useEffect,useRef} from "react";
import type {AppSettings,ManiaNote} from "../types";
interface Props {notes:ManiaNote[];keyCount:number;nowMs:number;settings:AppSettings}
export default function PreviewCanvas({notes,keyCount,nowMs,settings}:Props){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current;if(!canvas)return;
  const box=canvas.getBoundingClientRect(),ratio=Math.min(window.devicePixelRatio||1,2);
  canvas.width=Math.max(1,Math.round(box.width*ratio));canvas.height=Math.max(1,Math.round(box.height*ratio));
  const ctx=canvas.getContext("2d");if(!ctx)return;ctx.scale(ratio,ratio);
  const width=box.width,height=box.height,laneWidth=width/Math.max(1,keyCount),judgeY=height*Math.max(0,Math.min(280,settings.lineY))/280;
  ctx.fillStyle="#0b0915";ctx.fillRect(0,0,width,height);
  for(let lane=0;lane<keyCount;lane++){
   ctx.fillStyle=lane%2?"rgba(255,255,255,.025)":"rgba(255,255,255,.045)";
   ctx.fillRect(lane*laneWidth,0,laneWidth,height);ctx.strokeStyle="rgba(255,255,255,.1)";
   ctx.beginPath();ctx.moveTo(lane*laneWidth,0);ctx.lineTo(lane*laneWidth,height);ctx.stroke();
  }
  const pxPerSecond=74*settings.noteSpeed;
  for(const note of notes){
   const delta=(note.timeMs-nowMs)/1000;if(delta< -2||delta>12)continue;
   const x=note.column*laneWidth+laneWidth*.16,w=laneWidth*.68,y=judgeY-delta*pxPerSecond;
   const endY=judgeY-((note.endTimeMs-nowMs)/1000)*pxPerSecond;
   ctx.fillStyle=note.isHold?"rgba(43,214,255,.78)":"rgba(255,83,187,.95)";
   if(note.isHold){ctx.fillRect(x,Math.min(y,endY),w,Math.max(9,Math.abs(endY-y)));ctx.fillStyle="#fff";ctx.fillRect(x,y-5,w,8);}
   else ctx.fillRect(x,y-5,w,10);
  }
  for(let lane=0;lane<keyCount;lane++){
   const center=lane*laneWidth+laneWidth/2+settings.lineOffsetX;
   ctx.globalAlpha=settings.lineOpacity/100;ctx.strokeStyle=settings.lineColor;ctx.lineWidth=settings.lineThickness;
   ctx.shadowColor=settings.lineColor;ctx.shadowBlur=12;ctx.beginPath();ctx.moveTo(center-laneWidth*.34,judgeY);ctx.lineTo(center+laneWidth*.34,judgeY);ctx.stroke();
  }
  ctx.globalAlpha=1;ctx.shadowBlur=0;ctx.fillStyle="rgba(255,255,255,.58)";ctx.font="11px monospace";ctx.fillText("PREVIEW · "+keyCount+"K",12,18);
 },[notes,keyCount,nowMs,settings]);
 return <canvas ref={ref} className="preview-canvas" aria-label="Chart preview"/>;
}