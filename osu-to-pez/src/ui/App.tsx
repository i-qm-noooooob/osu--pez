import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import type {AppSettings,Language,SpeedMode,WorkerResult} from "../types";
import {writePez} from "../converters/pezWriter";
import {playPreview,speedProfile,stopPreview,transformAudio} from "../audio/audioProcessor";
import {deleteHistory,listHistory,saveHistory,type HistoryEntry} from "../storage/historyDB";
import PreviewCanvas from "./PreviewCanvas";

type Page="convert"|"settings"|"history"|"about";
type Result=WorkerResult&{pezBlob?:Blob;finalChartJson?:string};
const DEFAULT:AppSettings={language:"vi",theme:"dark",playbackRate:1,speedMode:"normal",noteSpeed:1,lineY:230,lineOffsetX:0,lineThickness:3,lineOpacity:100,lineColor:"#e879f9"};
const TEXT={
 vi:{convert:"Chuyển đổi",settings:"Cài đặt",history:"Lịch sử",about:"Giới thiệu",tagline:"osu!mania → Phira · chạy hoàn toàn trên trình duyệt",drop:"Thả .osu / .osz vào đây",or:"hoặc",choose:"Chọn tệp",selectHint:"Có thể chọn nhiều chart và audio đi kèm",convertBtn:"Chuyển đổi chart",processing:"Đang xử lý…",error:"Lỗi",preview:"Xem trước",download:"Tải .pez",chartJson:"Tải chart.json",downloadAll:"Tải tất cả .pez",files:"Kết quả",notes:"Note",holds:"Hold",rating:"Độ khó ước tính",speed:"Tốc độ chart",chartSpeed:"Tốc độ chart",lineY:"Vị trí judgement line (px)",mode:"Hiệu ứng âm thanh",normal:"Bình thường",nightcore:"Nightcore",daycore:"Low / Daycore",noteSpeed:"Tốc độ cuộn preview",lineOffset:"Lệch X",thickness:"Độ dày line",opacity:"Độ mờ line",lineColor:"Màu judgement line",historyBpm:"Khoảng BPM",historyLength:"Độ dài",historyRating:"Sao",historySort:"Sắp xếp",allBpm:"Tất cả BPM",under120:"Dưới 120",range120180:"120–180",over180:"Trên 180",short:"Dưới 2 phút",medium:"2–4 phút",long:"Trên 4 phút",newest:"Mới nhất",highestRating:"Sao cao nhất",longest:"Dài nhất",alphabetical:"Tên A–Z",theme:"Giao diện",language:"Ngôn ngữ",dark:"Tối",light:"Sáng",search:"Tìm chart…",all:"Tất cả",delete:"Xóa",empty:"Chưa có lịch sử chuyển đổi.",privacy:"Tệp được xử lý ngay trên thiết bị, không tải lên máy chủ.",report:"Báo lỗi",play:"Phát preview",stop:"Dừng"},
 en:{convert:"Convert",settings:"Settings",history:"History",about:"About",tagline:"osu!mania → Phira · runs entirely in your browser",drop:"Drop .osu / .osz files here",or:"or",choose:"Choose files",selectHint:"Select multiple charts and their audio files",convertBtn:"Convert charts",processing:"Processing…",error:"Error",preview:"Preview",download:"Download .pez",chartJson:"Download chart.json",downloadAll:"Download all .pez",files:"Results",notes:"Notes",holds:"Holds",rating:"Estimated difficulty",speed:"Chart speed",chartSpeed:"Chart speed",lineY:"Judgement line position (px)",mode:"Audio effect",normal:"Normal",nightcore:"Nightcore",daycore:"Low / Daycore",noteSpeed:"Preview note speed",lineOffset:"X offset",thickness:"Line thickness",opacity:"Line opacity",lineColor:"Judgement line color",historyBpm:"BPM range",historyLength:"Length",historyRating:"Stars",historySort:"Sort",allBpm:"All BPM",under120:"Below 120",range120180:"120–180",over180:"Above 180",short:"Under 2 min",medium:"2–4 min",long:"Over 4 min",newest:"Newest",highestRating:"Highest rating",longest:"Longest",alphabetical:"Name A–Z",theme:"Theme",language:"Language",dark:"Dark",light:"Light",search:"Search charts…",all:"All",delete:"Delete",empty:"No conversion history yet.",privacy:"Files are processed on your device; nothing is uploaded.",report:"Report bug",play:"Play preview",stop:"Stop"}
};
function downloadBlob(blob:Blob,name:string){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
function slug(value:string){return value.normalize("NFKD").replace(/[^a-zA-Z0-9_-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,80)||"chart";}
function loadSettings():AppSettings{try{const saved=JSON.parse(localStorage.getItem("osu-pez-settings")||"{}") as Partial<AppSettings>&{settingsVersion?:number};return {...DEFAULT,...saved,lineY:saved.settingsVersion===2?(saved.lineY??DEFAULT.lineY):(saved.lineY??82)*2.8};}catch{return DEFAULT;}}

export default function App(){
 const [settings,setSettings]=useState<AppSettings>(loadSettings),[page,setPage]=useState<Page>("convert");
 const [files,setFiles]=useState<File[]>([]),[results,setResults]=useState<Result[]>([]),[selectedId,setSelectedId]=useState("");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[history,setHistory]=useState<HistoryEntry[]>([]);
 const [historySearch,setHistorySearch]=useState(""),[historyKey,setHistoryKey]=useState("all"),[historyBpm,setHistoryBpm]=useState("all"),[historyLength,setHistoryLength]=useState("all"),[historyRating,setHistoryRating]=useState("all"),[historySort,setHistorySort]=useState("newest"),[playing,setPlaying]=useState(false),[nowMs,setNowMs]=useState(0);
 const inputRef=useRef<HTMLInputElement>(null),t=TEXT[settings.language];
 const selected=results.find(item=>item.id===selectedId)||results[0],profile=speedProfile(settings.playbackRate,settings.speedMode);

 const refreshHistory=useCallback(async()=>{try{setHistory(await listHistory());}catch{/* IndexedDB can be unavailable in private mode. */}},[]);
 useEffect(()=>{localStorage.setItem("osu-pez-settings",JSON.stringify({...settings,settingsVersion:2}));},[settings]);
 useEffect(()=>{void refreshHistory();},[refreshHistory]);
 useEffect(()=>{document.documentElement.dataset.theme=settings.theme;},[settings.theme]);
 useEffect(()=>{
  if(!playing||!selected)return;
  const timer=window.setInterval(()=>setNowMs(value=>{
   const next=value+100*profile.effectiveSpeed;
   if(next>=selected.stats.durationSeconds*1000){setPlaying(false);stopPreview();return selected.stats.durationSeconds*1000;}
   return next;
  }),100);
  return ()=>window.clearInterval(timer);
 },[playing,selected,profile.effectiveSpeed]);

 const update=<K extends keyof AppSettings>(key:K,value:AppSettings[K])=>setSettings(current=>({...current,[key]:value}));
 const chooseFiles=useCallback((incoming:File[])=>{
  const accepted=incoming.filter(file=>/\.(osu|osz|mp3|ogg|wav|m4a|flac|png|jpe?g)$/i.test(file.name));
  if(!accepted.some(file=>/\.(osu|osz)$/i.test(file.name))){setMessage(settings.language==="vi"?"Hãy chọn ít nhất một tệp .osu hoặc .osz.":"Select at least one .osu or .osz file.");return;}
  setFiles(accepted);setResults([]);setSelectedId("");setMessage("");
 },[settings.language]);

 const convert=useCallback(async()=>{
  if(!files.length||busy)return;
  setBusy(true);setMessage("");
  try{
   const charts=files.filter(file=>/\.(osu|osz)$/i.test(file.name));
   const audios=files.filter(file=>!/\.(osu|osz)$/i.test(file.name));
   const workerCount=Math.min(charts.length,Math.max(1,Math.min(4,navigator.hardwareConcurrency||2)));
   const chunkSize=Math.ceil(charts.length/workerCount);
   const chunks=Array.from({length:workerCount},(_,index)=>charts.slice(index*chunkSize,(index+1)*chunkSize)).filter(chunk=>chunk.length>0);
   const batches=await Promise.all(chunks.map(chunk=>new Promise<WorkerResult[]>((resolve,reject)=>{
    const id=crypto.randomUUID(),worker=new Worker(new URL("../workers/batchConvert.worker.ts",import.meta.url),{type:"module"});
    worker.onmessage=(event:MessageEvent<{type:string;id:string;results?:WorkerResult[];error?:string}>)=>{
     if(event.data.id!==id)return;
     worker.terminate();
     if(event.data.type==="failed"||!event.data.results)reject(new Error(event.data.error||"Worker conversion failed."));
     else resolve(event.data.results);
    };
    worker.onerror=event=>{worker.terminate();reject(new Error(event.message||"Worker failed."));};
    worker.postMessage({id,files:[...chunk,...audios]});
   })));
   const workerResults=batches.flat(),output:Result[]=[];
   for(const item of workerResults){
    if(item.error||!item.chartJson){output.push(item);continue;}
    if(!item.audioBlob||item.audioBlob.size===0){
     output.push({...item,error:"Không có audio hợp lệ nên không thể tạo file .pez. Hãy chọn đúng AudioFilename hoặc dùng file .osz đầy đủ."});
     continue;
    }
    try{
     const audio=await transformAudio(item.audioBlob,settings.playbackRate,settings.speedMode);
     const transformed=Math.abs(profile.effectiveSpeed-1)>.0001;
     const musicFilename=transformed?"audio.wav":(item.metadata.audioFilename||"song.mp3");
     const initialOffset=Number(JSON.parse(item.chartJson).META.offset||0);
     const pack=await writePez(item.chartJson,audio,{
      title:item.metadata.title,artist:item.metadata.artist,creator:item.metadata.creator,difficulty:item.metadata.difficultyName,
      rating:item.stats.rating,musicFilename,offsetMs:initialOffset,backgroundFilename:item.metadata.backgroundFilename
     },profile.effectiveSpeed,item.backgroundBlob);
     output.push({...item,pezBlob:pack.pez,finalChartJson:pack.chartJson});
     try{
      await saveHistory({
       id:item.id,title:item.metadata.title,artist:item.metadata.artist,difficulty:item.metadata.difficultyName,
       keyCount:item.keyCount,
       bpm:item.stats.bpmMin===item.stats.bpmMax?item.stats.bpmMin.toFixed(1):item.stats.bpmMin.toFixed(0)+"–"+item.stats.bpmMax.toFixed(0),
       bpmMin:item.stats.bpmMin,bpmMax:item.stats.bpmMax,durationSeconds:item.stats.durationSeconds,
       rating:item.stats.rating,createdAt:Date.now(),fileName:item.name,status:"ready"
      });
     }catch{/* Keep converted files usable when IndexedDB is blocked. */}
    }catch(error){
     output.push({...item,error:"Không tạo được .pez: "+(error instanceof Error?error.message:String(error))});
    }
   }
   setResults(output);setSelectedId(output.find(item=>!item.error)?.id||"");setNowMs(0);await refreshHistory();
  }catch(error){setMessage(error instanceof Error?error.message:String(error));}
  finally{setBusy(false);}
 },[files,busy,settings.playbackRate,settings.speedMode,profile.effectiveSpeed,refreshHistory]);
 const downloadSelected=()=>{if(!selected)return;
  if(selected.pezBlob)downloadBlob(selected.pezBlob,slug(selected.name)+".pez");
  else if(selected.finalChartJson||selected.chartJson)downloadBlob(new Blob([selected.finalChartJson||selected.chartJson],{type:"application/json"}),slug(selected.name)+".json");
 };
 const downloadAll=async()=>{
  const ready=results.filter(item=>item.pezBlob);if(!ready.length)return;
  const {default:JSZip}=await import("jszip");const zip=new JSZip();
  const filenameCounts=new Map<string,number>();
  ready.forEach(item=>{
   const base=slug(item.name);
   const count=(filenameCounts.get(base)||0)+1;
   filenameCounts.set(base,count);
   zip.file((count===1?base:base+"-"+count)+".pez",item.pezBlob!);
  });
  downloadBlob(await zip.generateAsync({type:"blob"}),"osu-to-pez-batch.zip");
 };
 const togglePlay=async()=>{
  if(!selected?.audioBlob)return;
  if(playing){stopPreview();setPlaying(false);return;}
  try{setNowMs(0);await playPreview(selected.audioBlob,settings.playbackRate,settings.speedMode);setPlaying(true);}
  catch(error){setMessage("Preview failed: "+(error instanceof Error?error.message:String(error)));}
 };

 useEffect(()=>{
  const onKey=(event:KeyboardEvent)=>{
   const target=event.target as HTMLElement|null;
   if(target&&["INPUT","TEXTAREA","SELECT"].includes(target.tagName))return;
   if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="o"){event.preventDefault();inputRef.current?.click();}
   else if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="s"){event.preventDefault();downloadSelected();}
   else if(event.code==="Space"&&page==="convert"){event.preventDefault();void togglePlay();}
  };
  window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey);
 });

 const filteredHistory=useMemo(()=>{
  const filtered=history.filter(item=>{
   const query=historySearch.toLowerCase(),matches=(item.title+" "+item.artist+" "+item.fileName).toLowerCase().includes(query);
   const bpmMin=item.bpmMin??Number.parseFloat(item.bpm),bpmMax=item.bpmMax??bpmMin;
   const bpmMatch=historyBpm==="all"||(historyBpm==="under120"&&bpmMax<120)||(historyBpm==="range120180"&&bpmMin>=120&&bpmMax<=180)||(historyBpm==="over180"&&bpmMin>180);
   const duration=item.durationSeconds??0;
   const durationMatch=historyLength==="all"||(historyLength==="short"&&duration>0&&duration<120)||(historyLength==="medium"&&duration>=120&&duration<=240)||(historyLength==="long"&&duration>240);
   const ratingMatch=historyRating==="all"||String(item.rating)===historyRating;
   return matches&&(historyKey==="all"||String(item.keyCount)===historyKey)&&bpmMatch&&durationMatch&&ratingMatch;
  });
  return filtered.sort((a,b)=>historySort==="rating"?b.rating-a.rating:historySort==="duration"?(b.durationSeconds??0)-(a.durationSeconds??0):historySort==="name"?a.title.localeCompare(b.title):b.createdAt-a.createdAt);
 },[history,historySearch,historyKey,historyBpm,historyLength,historyRating,historySort]);
 const nav=[{id:"convert" as const,icon:"⇄",label:t.convert},{id:"settings" as const,icon:"⚙",label:t.settings},{id:"history" as const,icon:"◷",label:t.history},{id:"about" as const,icon:"ⓘ",label:t.about}];

 return <div className={"app-shell "+(settings.theme==="light"?"light":"")}>
  <aside className="sidebar">
   <div className="brand-mark"><span>osu</span><b>→</b><span>pez</span></div><div className="brand-caption">MANIA CONVERTER</div>
   <nav>{nav.map(item=><button key={item.id} className={"nav-item "+(page===item.id?"active":"")} onClick={()=>setPage(item.id)}><span>{item.icon}</span>{item.label}</button>)}</nav>
   <div className="sidebar-bottom"><div className="privacy-note">◈ {t.privacy}</div>
    <button className="language-toggle" onClick={()=>update("language",settings.language==="vi"?"en":"vi")}>{settings.language==="vi"?"🇻🇳 Tiếng Việt":"🇬🇧 English"}</button>
   </div>
  </aside>
  <main className="main-content">
   <header className="topbar"><div><div className="eyebrow">CLIENT-SIDE CHART TOOL</div><div className="top-title">{nav.find(item=>item.id===page)?.label}</div></div>
    <div className="top-actions"><button className="icon-button" title={t.theme} onClick={()=>update("theme",settings.theme==="dark"?"light":"dark")}>{settings.theme==="dark"?"☼":"☾"}</button><a className="github-link" href="https://github.com/i-qm-noooooob/osu--pez" target="_blank" rel="noreferrer">GitHub ↗</a></div>
   </header>
   {page==="convert"&&<section className="page-stack">
    <div className="hero-row"><div><div className="eyebrow neon-text">OSU!MANIA TO PHIRA</div><h1>Chart converter<span>.</span></h1><p>{t.tagline}</p></div><div className="version-chip">BETA · v2.0.0</div></div>
    <div className="dropzone" onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();chooseFiles(Array.from(event.dataTransfer.files));}}>
     <div className="upload-icon">⇧</div><h2>{t.drop}</h2><p>{t.or}</p><button className="primary-button" onClick={()=>inputRef.current?.click()}>{t.choose}</button>
     <input ref={inputRef} type="file" multiple accept=".osu,.osz,.mp3,.ogg,.wav,.m4a,.flac,.png,.jpg,.jpeg" hidden onChange={event=>{chooseFiles(Array.from(event.target.files||[]));event.currentTarget.value="";}}/>
     <small>{t.selectHint}</small>
    </div>
    {files.length>0&&<div className="file-strip"><div><b>{files.length} {t.files}</b><small>{files.map(file=>file.name).join(" · ")}</small></div><button className="text-button" onClick={()=>setFiles([])}>×</button><button className="primary-button compact" disabled={busy} onClick={convert}>{busy?t.processing:t.convertBtn}</button></div>}
    {message&&<div className="notice error-notice">{message}</div>}
    {results.length>0&&<div className="results-layout">
     <div className="result-list panel"><div className="panel-heading"><div><span className="eyebrow">OUTPUT</span><h2>{t.files} <span className="muted">({results.length})</span></h2></div><button className="secondary-button compact" onClick={()=>void downloadAll()}>{t.downloadAll}</button></div>
      {results.map(item=><button key={item.id} className={"result-row "+(selected?.id===item.id?"selected":"")} onClick={()=>{setSelectedId(item.id);setNowMs(0);setPlaying(false);stopPreview();}}>
       <span className="result-file-icon">{item.error?"!":item.pezBlob?"✓":"J"}</span><span className="result-copy"><b>{item.metadata.title||item.name}</b><small>{item.error||item.keyCount+"K · "+item.noteCount+" notes · "+item.holdCount+" holds"}</small></span>
       <span className={"status-pill "+(item.error?"bad":item.pezBlob?"good":"warn")}>{item.error?t.error:item.pezBlob?"PEZ":"JSON"}</span>
      </button>)}
     </div>
     {selected&&<div className="detail-column">
      {selected.error?<div className="panel notice error-notice">{selected.error}</div>:<>
       <div className="panel preview-panel"><div className="panel-heading"><div><span className="eyebrow">{t.preview}</span><h2>{selected.metadata.title}</h2><small>{selected.metadata.artist} · {selected.metadata.difficultyName}</small></div><button className="play-button" disabled={!selected.audioBlob} onClick={()=>void togglePlay()}>{playing?"Ⅱ":"▶"}</button></div>
        <PreviewCanvas notes={selected.previewNotes||[]} keyCount={selected.keyCount} nowMs={nowMs} settings={settings}/>
        <div className="preview-footer"><span>{selected.keyCount}K</span><span>{selected.stats.durationSeconds.toFixed(1)}s</span><span>{selected.stats.avgNps.toFixed(2)} NPS</span><span>{selected.stats.bpmMin.toFixed(0)}–{selected.stats.bpmMax.toFixed(0)} BPM</span></div>
       </div>
       <div className="stats-grid"><div className="stat-card"><small>{t.notes}</small><strong>{selected.noteCount}</strong></div><div className="stat-card"><small>{t.holds}</small><strong>{selected.holdCount}</strong></div><div className="stat-card"><small>{t.rating}</small><strong>{selected.stats.rating}<em>★</em></strong></div></div>
       <div className="notice compare-notice">Source objects: {selected.noteCount+selected.holdCount} · Converted objects: {selected.convertedObjectCount??selected.noteCount+selected.holdCount} · Difference: {(selected.differencePercent??0).toFixed(1)}%</div>
       {selected.warnings.length>0&&<div className="notice warn-notice">{selected.warnings.map((warning,index)=><div key={index}>⚠ {warning}</div>)}</div>}
       <div className="download-row"><button className="primary-button" onClick={downloadSelected}>{selected.pezBlob?t.download:t.chartJson}</button><button className="secondary-button" onClick={()=>downloadBlob(new Blob([selected.finalChartJson||selected.chartJson],{type:"application/json"}),slug(selected.name)+".json")}>{t.chartJson}</button></div>
       <div className="panel compact-settings"><div className="setting-pair"><label>{t.chartSpeed}</label><div className="number-stepper"><button type="button" aria-label="Decrease chart speed" onClick={()=>update("playbackRate",Math.max(.5,Number((settings.playbackRate-.05).toFixed(2))))}>−</button><input aria-label={t.chartSpeed} type="number" min=".5" max="2" step=".05" value={settings.playbackRate} onChange={event=>update("playbackRate",Math.min(2,Math.max(.5,Number(event.target.value)||.5)))}/><span>x</span><button type="button" aria-label="Increase chart speed" onClick={()=>update("playbackRate",Math.min(2,Number((settings.playbackRate+.05).toFixed(2))))}>+</button></div></div>
        <div className="slider-row"><label>{t.mode}</label><select value={settings.speedMode} onChange={event=>update("speedMode",event.target.value as SpeedMode)}><option value="normal">{t.normal}</option><option value="nightcore">{t.nightcore}</option><option value="daycore">{t.daycore}</option></select></div>
        <div className="slider-row"><label>{t.noteSpeed}<b>{settings.noteSpeed.toFixed(1)}x</b></label><input type="range" min=".5" max="3" step=".1" value={settings.noteSpeed} onChange={event=>update("noteSpeed",Number(event.target.value))}/></div>
       </div>
      </>}
     </div>}
    </div>}
    <div className="footnote">⌁ {t.privacy} · <button className="inline-link" onClick={()=>window.open("https://github.com/i-qm-noooooob/osu--pez/issues/new","_blank","noopener")}>{t.report}</button></div>
   </section>}
   {page==="settings"&&<section className="page-stack narrow-page"><div className="hero-row"><div><div className="eyebrow neon-text">PREFERENCES</div><h1>{t.settings}<span>.</span></h1><p>Preview, playback and judgement-line preferences.</p></div></div>
    <div className="panel settings-panel"><h2>{t.theme} & {t.language}</h2>
     <div className="setting-pair"><label>{t.theme}</label><select value={settings.theme} onChange={event=>update("theme",event.target.value as "dark"|"light")}><option value="dark">{t.dark}</option><option value="light">{t.light}</option></select></div>
     <div className="setting-pair"><label>{t.language}</label><select value={settings.language} onChange={event=>update("language",event.target.value as Language)}><option value="vi">Tiếng Việt</option><option value="en">English</option></select></div>
     <hr/><h2>Preview judgement lines</h2>
     <div className="setting-pair"><label>{t.lineY}</label><div className="number-stepper"><button type="button" aria-label="Move judgement line up" onClick={()=>update("lineY",Math.max(0,settings.lineY-1))}>−</button><input aria-label={t.lineY} type="number" min="0" max="280" step="1" value={settings.lineY} onChange={event=>update("lineY",Math.min(280,Math.max(0,Number(event.target.value)||0)))}/><span>px</span><button type="button" aria-label="Move judgement line down" onClick={()=>update("lineY",Math.min(280,settings.lineY+1))}>+</button></div></div>
     {([["lineOffsetX",t.lineOffset,-50,50,1,"px"],["lineThickness",t.thickness,1,10,1,"px"],["lineOpacity",t.opacity,0,100,1,"%"],["noteSpeed",t.noteSpeed,.5,3,.1,"x"]] as const).map(([key,label,min,max,step,unit])=><div className="slider-row large" key={key}><label>{label}<b>{Number(settings[key]).toFixed(key==="noteSpeed"?1:0)}{unit}</b></label><input type="range" min={min} max={max} step={step} value={settings[key]} onChange={event=>update(key,Number(event.target.value))}/></div>)}
     <div className="setting-pair"><label>{t.lineColor}</label><input type="color" value={settings.lineColor} onChange={event=>update("lineColor",event.target.value)}/></div>
     <button className="secondary-button" onClick={()=>setSettings(DEFAULT)}>Reset settings</button>
    </div>
   </section>}
   {page==="history"&&<section className="page-stack"><div className="hero-row"><div><div className="eyebrow neon-text">LOCAL DATABASE</div><h1>{t.history}<span>.</span></h1><p>Stored in this browser with IndexedDB.</p></div></div>
    <div className="history-tools history-filters">
     <input value={historySearch} onChange={event=>setHistorySearch(event.target.value)} placeholder={t.search}/>
     <select value={historyKey} onChange={event=>setHistoryKey(event.target.value)}><option value="all">{t.all} · Key count</option>{Array.from({length:10},(_,index)=><option key={index+1} value={String(index+1)}>{index+1}K</option>)}</select>
     <select aria-label={t.historyBpm} value={historyBpm} onChange={event=>setHistoryBpm(event.target.value)}><option value="all">{t.allBpm}</option><option value="under120">{t.under120}</option><option value="range120180">{t.range120180}</option><option value="over180">{t.over180}</option></select>
     <select aria-label={t.historyLength} value={historyLength} onChange={event=>setHistoryLength(event.target.value)}><option value="all">{t.historyLength}: {t.all}</option><option value="short">{t.short}</option><option value="medium">{t.medium}</option><option value="long">{t.long}</option></select>
     <select aria-label={t.historyRating} value={historyRating} onChange={event=>setHistoryRating(event.target.value)}><option value="all">{t.historyRating}: {t.all}</option>{Array.from({length:10},(_,index)=><option key={index+1} value={String(index+1)}>{index+1}★</option>)}</select>
     <select aria-label={t.historySort} value={historySort} onChange={event=>setHistorySort(event.target.value)}><option value="newest">{t.newest}</option><option value="rating">{t.highestRating}</option><option value="duration">{t.longest}</option><option value="name">{t.alphabetical}</option></select>
    </div>
    <div className="panel history-list">{filteredHistory.length===0?<div className="empty-state">{t.empty}</div>:filteredHistory.map(item=><div className="history-row" key={item.id}><div><b>{item.title}</b><small>{item.artist} · {item.keyCount}K · {item.bpm} BPM · {item.rating}★</small></div><div className="history-actions"><time>{new Date(item.createdAt).toLocaleDateString()}</time><button className="text-button danger-text" onClick={async()=>{await deleteHistory(item.id);await refreshHistory();}}>{t.delete}</button></div></div>)}</div>
   </section>}
   {page==="about"&&<section className="page-stack narrow-page"><div className="hero-row"><div><div className="eyebrow neon-text">ABOUT THIS TOOL</div><h1>osu→pez<span>.</span></h1><p>Browser-based osu!mania chart conversion for Phira.</p></div></div>
    <div className="panel about-panel"><h2>Client-side by design</h2><p>Charts, audio and generated packs stay in your browser. No conversion backend is used.</p><h3>Supported input</h3><p>osu!mania v14+, .osu and .osz, 1K–10K lanes, Tap and Hold objects.</p><h3>Known limitations</h3><ul><li>Inherited timing points / mania SV are detected and logged, but are not converted into scroll-speed events.</li><li>Storyboard and visual-only events are ignored.</li><li>Star rating is an estimate, not official Phira rating.</li><li>Import and playback compatibility still needs device-side testing in Phira.</li><li>For standalone .osu files, select the matching audio file too. .osz archives are read with embedded audio.</li></ul><a className="github-link" href="https://github.com/i-qm-noooooob/osu--pez" target="_blank" rel="noreferrer">Source repository ↗</a></div>
   </section>}
  </main>
 </div>;
}