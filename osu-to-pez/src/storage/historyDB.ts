export interface HistoryEntry {id:string;title:string;artist:string;difficulty:string;keyCount:number;bpm:string;bpmMin?:number;bpmMax?:number;durationSeconds?:number;rating:number;createdAt:number;fileName:string;status:"ready"|"chart-only"|"error"}
const DB_NAME="osu-to-pez-history",STORE="conversions";
function openDb():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{const request=indexedDB.open(DB_NAME,1);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE,{keyPath:"id"});};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
}
export async function saveHistory(entry:HistoryEntry):Promise<void>{
 const db=await openDb();await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).put(entry);
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});db.close();
}
export async function listHistory():Promise<HistoryEntry[]>{
 const db=await openDb();const entries=await new Promise<HistoryEntry[]>((resolve,reject)=>{const req=db.transaction(STORE).objectStore(STORE).getAll();
  req.onsuccess=()=>resolve((req.result as HistoryEntry[]).sort((a,b)=>b.createdAt-a.createdAt));req.onerror=()=>reject(req.error);});
 db.close();return entries;
}
export async function deleteHistory(id:string):Promise<void>{
 const db=await openDb();await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).delete(id);
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});db.close();
}