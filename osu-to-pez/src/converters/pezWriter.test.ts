import {describe,expect,it} from "vitest";
import JSZip from "jszip";
import {writePez} from "./pezWriter";
describe("Phira pack writer",()=>{
 it("stores info.yml, chart.json, background and audio at the pack root",async()=>{
  const json=JSON.stringify({BPMList:[{bpm:120,startTime:[0,0,1]}],META:{offset:0,song:"song.mp3"},judgeLineList:[]});
  const output=await writePez(json,new Blob(["audio"]),{title:"Song",artist:"Artist",creator:"Mapper",difficulty:"Hard",rating:5,musicFilename:"song.mp3",offsetMs:0});
  const zip=await JSZip.loadAsync(await output.pez.arrayBuffer());
  expect(zip.file("info.yml")).not.toBeNull();
  expect(zip.file("chart.json")).not.toBeNull();
  expect(zip.file("song.mp3")).not.toBeNull();
  expect(zip.file("background.png")).not.toBeNull();
 });
});