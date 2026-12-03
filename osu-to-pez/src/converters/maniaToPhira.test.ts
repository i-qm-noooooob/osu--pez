import {describe,expect,it} from "vitest";
import {convertManiaToRpe,timeToBeat} from "./maniaToPhira";
import {parseOsuMania} from "../parsers/osuManiaParser";
const sample=[
"osu file format v14","[General]","AudioFilename: song.mp3","Mode: 3","[Metadata]","Title: Tempo Test","Artist: Artist","Creator: Charter","Version: 7K",
"[Difficulty]","CircleSize: 7","[TimingPoints]","0,500,4,2,1,100,1,0","2000,400,4,2,1,100,1,0",
"[HitObjects]","36,192,1000,1,0,0:0:0:","100,192,2500,128,0,3500:0:0:"
].join("\n");
describe("mania to Phira conversion",()=>{
 it("writes BPM changes and RPE Tap/Hold notes",()=>{const chart=parseOsuMania(sample),output=JSON.parse(convertManiaToRpe(chart).json);expect(output.BPMList).toHaveLength(2);expect(output.judgeLineList[0].notes).toHaveLength(2);expect(output.judgeLineList[0].notes[1].type).toBe(2);expect(output.judgeLineList[0].notes[1].endTime).not.toEqual(output.judgeLineList[0].notes[1].startTime);});
 it("integrates elapsed time over tempo changes",()=>{const chart=parseOsuMania(sample);expect(timeToBeat(3000,chart.timingPoints)).toBeCloseTo(5.5);});
 it("places notes inside the line coordinate range",()=>{const output=JSON.parse(convertManiaToRpe(parseOsuMania(sample)).json);const xs=output.judgeLineList[0].notes.map((note:{positionX:number})=>note.positionX);expect(xs.every((x:number)=>x>=-675&&x<=675)).toBe(true);});
});