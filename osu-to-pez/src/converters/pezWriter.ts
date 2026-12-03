import JSZip from "jszip";
const FALLBACK_BACKGROUND="iVBORw0KGgoAAAANSUhEUgAAAgAAAAEgCAIAAABNXlwGAAADNUlEQVR42u3VMQEAMAjAsLGbAwH414kPSCT0aVT2A+CeLwGAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGACAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGACAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAIABSABgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgCAAQBgAAAYAAAGAIABAGAAABgAAAYAgAEAYAAAGAAABgBgAAAYAAAGAIABAGAAAGwwzCoCeOUxyZIAAAAASUVORK5CYII=";
function yamlString(value:string):string{return "'"+value.replace(/'/g,"''").replace(/[\r\n]+/g," ")+"'";}
export interface PezMetadata{title:string;artist:string;creator:string;difficulty:string;rating:number;musicFilename:string;offsetMs:number;backgroundFilename?:string}
export async function writePez(chartJson:string,audio:Blob,metadata:PezMetadata,speedFactor=1,background?:Blob):Promise<{pez:Blob;chartJson:string}>{
 if(!audio.size)throw new Error("Audio file is empty; a playable .pez cannot be created.");
 if(!Number.isFinite(speedFactor)||speedFactor<=0)throw new Error("Invalid audio speed factor.");
 const chart=JSON.parse(chartJson) as {BPMList:Array<{bpm:number;startTime:[number,number,number]}>;META:{offset:number;song:string;background?:string}};
 for(const item of chart.BPMList)item.bpm=Number((item.bpm*speedFactor).toFixed(6));
 chart.META.offset=Math.round(metadata.offsetMs/speedFactor);chart.META.song=metadata.musicFilename;
 const backgroundFilename=metadata.backgroundFilename||"background.png";
 chart.META.background=backgroundFilename;
 const finalChart=JSON.stringify(chart,null,2);
 const info=[
  "name: "+yamlString(metadata.title),"difficulty: "+metadata.rating.toFixed(1),
  "level: "+yamlString(metadata.difficulty+" Lv."+metadata.rating),"charter: "+yamlString(metadata.creator),
  "composer: "+yamlString(metadata.artist),"illustrator: "+yamlString(metadata.artist),
  "chart: 'chart.json'","music: "+yamlString(metadata.musicFilename),"illustration: "+yamlString(backgroundFilename),
  "previewStart: 0.0","aspectRatio: 1.7777778","backgroundDim: 0.6","lineLength: 6.0",
  "offset: "+(chart.META.offset/1000).toFixed(3),"tags: ['osu!mania', 'converted']",
  "intro: 'Converted client-side by osu→pez'","holdPartialCover: false"
 ].join("\n")+"\n";
 const zip=new JSZip();zip.file("info.yml",info);zip.file("chart.json",finalChart);
 zip.file(metadata.musicFilename,new Uint8Array(await audio.arrayBuffer()));
 const backgroundBytes=background?.size?new Uint8Array(await background.arrayBuffer()):Uint8Array.from(atob(FALLBACK_BACKGROUND),character=>character.charCodeAt(0));
 zip.file(backgroundFilename,backgroundBytes,{binary:true});
 const pez=await zip.generateAsync({type:"blob",mimeType:"application/zip",compression:"DEFLATE",compressionOptions:{level:6}});
 return {pez,chartJson:finalChart};
}