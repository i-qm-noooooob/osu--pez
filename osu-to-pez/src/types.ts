export type Language = "vi" | "en";
export type SpeedMode = "normal" | "nightcore" | "daycore";
export interface ManiaNote { timeMs:number; endTimeMs:number; column:number; isHold:boolean; rawX:number }
export interface TimingPoint { timeMs:number; beatLengthMs:number; bpm:number; inherited:boolean; svMultiplier:number }
export interface ManiaMetadata { title:string; artist:string; creator:string; difficultyName:string; audioFilename:string; sourceFilename:string; backgroundFilename:string }
export interface ManiaChart { formatVersion:number; keyCount:number; metadata:ManiaMetadata; timingPoints:TimingPoint[]; notes:ManiaNote[]; durationMs:number; warnings:string[] }
export interface RatingStats { rating:number; bpmMin:number; bpmMax:number; avgNps:number; holdRatio:number; durationSeconds:number }
export interface WorkerResult {
 id:string; name:string; chartJson:string; metadata:ManiaMetadata; keyCount:number; noteCount:number; holdCount:number;
 stats:RatingStats; warnings:string[]; audioBlob?:Blob; previewNotes?:ManiaNote[]; backgroundBlob?:Blob; convertedObjectCount?:number; differencePercent?:number; error?:string
}
export interface AppSettings { language:Language; theme:"dark"|"light"; playbackRate:number; speedMode:SpeedMode; noteSpeed:number; lineY:number; lineOffsetX:number; lineThickness:number; lineOpacity:number; lineColor:string }