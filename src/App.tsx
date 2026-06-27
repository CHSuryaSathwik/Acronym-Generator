import { useState, useRef, useCallback, useEffect } from 'react'
import { KB } from './data/kb'

// ── types ──
type KBEntry = [string, string, string]
interface AR { acronym:string; full:string; confidence:number; source:string; category:string }
interface SV extends AR { ts:string }
interface IPnd { acronym:string; full:string; category:string; dup:boolean }
interface GenResult { pt:string; label:string; acro:string; map:{letter:string;word:string;idx:number}[] }

// ── helpers ──
const STOP = new Set(['a','an','the','of','for','and','or','in','on','at','to','by','as','is','its','from','with','de','van','der'])
const ptcol:Record<string,string>={first:'#1D4ED8',last:'#BE123C',mid:'#D97706',vowel:'#0F766E',nth:'#059669',custom:'#7C3AED'}
const CKW:Record<string,string[]>={
  Science:['acid','biology','chemistry','protein','dna','rna','cell','atom','gene','enzyme','nucleus','radiation','organic','isotope','quantum','species','polymer','catalyst','molecule','photosynthesis'],
  Tech:['cpu','computer','software','hardware','network','internet','data','digital','program','server','database','algorithm','processor','memory','protocol','cloud','wireless','byte','bit','circuit','device','application','mobile','router'],
  Govt:['national','ministry','department','government','scheme','committee','authority','board','council','commission','parliament','policy','regulation','act','law','state','district','panchayat','sabha','union','republic','court','security','treaty'],
  Edu:['school','education','teacher','student','curriculum','exam','university','college','scholarship','research','degree','diploma','certificate','learning','training','institute','academic','admission','literacy'],
  Medical:['health','medical','disease','hospital','clinic','blood','heart','lung','brain','cancer','treatment','surgery','diagnosis','drug','medicine','therapy','patient','nurse','doctor','symptom','infection','immune','virus','bacteria'],
  Defence:['military','defense','defence','army','navy','air force','security','weapon','missile','aircraft','force','command','combat','tactical','strategic','intelligence','surveillance','battalion','brigade'],
}
function aCat(r:{acronym:string;full:string}):string{const t=(r.acronym+' '+r.full).toLowerCase();for(const[c,kws] of Object.entries(CKW))if(kws.some(k=>t.includes(k)))return c;return 'General'}
function catCls(cat:string){const m:Record<string,string>={Science:'csc',Tech:'ctc',Govt:'cgc',Edu:'cec',Medical:'cmc',Defence:'cdc'};return m[cat]||'cgen'}

function vPair(a:string,f:string):boolean{
  if(!a||!f)return false
  if(!/^[A-Z]{2,15}$/.test(a))return false
  if(f.trim().length<4)return false
  const ws=f.trim().split(/[\s\-\/]+/).filter(w=>w.length>0)
  if(!ws.length)return false
  const allInit=ws.map(w=>w[0]?w[0].toUpperCase():'').join('')
  const sigInit=ws.filter(w=>!STOP.has(w.toLowerCase())).map(w=>w[0]?w[0].toUpperCase():'').join('')
  function isSub(acro:string,seq:string){let i=0;for(const c of seq){if(c===acro[i])i++;if(i===acro.length)return true}return false}
  const firstSigWord=ws.find(w=>!STOP.has(w.toLowerCase()))||ws[0]
  if(!firstSigWord||!firstSigWord[0])return false
  return a[0]===firstSigWord[0].toUpperCase()&&(isSub(a,allInit)||isSub(a,sigInit)||a.length<=3)
}
function pTab(text:string):AR[]{
  const res:AR[]=[],seen=new Set<string>()
  for(const raw of text.split(/\r?\n/)){
    const line=raw.trim()
    if(!line||line.length<4)continue
    if(/^(Introduction to|Page\s*\d+|^\d+\s*$|^[A-Z]\s*$)/i.test(line))continue
    let a='',f=''
    if(line.includes('\t')){const p=line.split('\t');const aa=p[0].trim();const ff=p.slice(1).join(' ').trim();if(/^[A-Z][A-Z0-9\/\-&+]{0,14}$/.test(aa)&&ff.length>=4){a=aa;f=ff}}
    if(!a){const m=line.match(/^([A-Z][A-Z0-9\/\-&+]{0,14})\s{2,}(.{4,})$/);if(m){a=m[1];f=m[2]}}
    if(!a){const m=line.match(/^([A-Z][A-Z0-9\/\-&+]{0,14})\s*:\s*(.{4,})$/);if(m){a=m[1];f=m[2]}}
    if(!a){const m=line.match(/^([A-Z][A-Z0-9\/\-&+]{0,14})\s*[–—-]\s*(.{4,})$/);if(m){a=m[1];f=m[2]}}
    if(!a){const m=line.match(/^([A-Z][A-Z0-9]{1,14})\s+([A-Z][a-zA-Z].{3,})$/);if(m){a=m[1];f=m[2]}}
    if(!a&&line.includes(',')){const p=line.split(',');const aa=p[0].trim();const ff=p.slice(1).join(',').trim();if(/^[A-Z][A-Z0-9\/\-&]{0,14}$/.test(aa)&&ff.length>=4){a=aa;f=ff}}
    if(!a||!f)continue
    f=f.replace(/\s*\([A-Z]{2}-\d+\)\s*$/,'').replace(/\s+/g,' ').trim()
    if(/^\d+$/.test(a)||seen.has(a))continue
    seen.add(a);res.push({acronym:a,full:f,confidence:97,source:'Tabular',category:''})
  }
  return res
}
function pInl(text:string):AR[]{
  const res:AR[]=[],seen=new Set<string>();let m:RegExpExecArray|null
  const pA=/\b([A-Z][a-zA-Z]*(?:\s+(?:[a-zA-Z]+))*)\s+\(([A-Z]{2,15})\)/g
  while((m=pA.exec(text))!==null){const[,f,a]=m;if(!seen.has(a)&&vPair(a,f)){seen.add(a);res.push({acronym:a,full:f.trim(),confidence:95,source:'Inline',category:''})}}
  const pB=/\b([A-Z]{2,15})\s+\(([A-Z][a-zA-Z]+(?:\s+[a-zA-Z]+){1,15})\)/g
  while((m=pB.exec(text))!==null){const[,a,f]=m;if(!seen.has(a)&&vPair(a,f)){seen.add(a);res.push({acronym:a,full:f.trim(),confidence:94,source:'Inline',category:''})}}
  const pC=/\b([A-Z]{2,15})\s*[–—]\s*([A-Z][a-zA-Z]+(?:\s+[a-zA-Z&,]+){1,12})(?=[.\n;,]|$)/gm
  while((m=pC.exec(text))!==null){const[,a,f]=m;if(!seen.has(a)&&vPair(a,f.trim())){seen.add(a);res.push({acronym:a,full:f.trim(),confidence:90,source:'Dash Pattern',category:''})}}
  const pD=/\b([A-Z]{2,15})\s+(?:stands\s+for|is\s+short\s+for|abbreviated\s+as|known\s+as|refers\s+to|means)\s+["']?([A-Z][a-zA-Z]+(?:\s+[a-zA-Z&,]+){1,12})["']?(?=[.\n;,]|$)/gim
  while((m=pD.exec(text))!==null){const a2=m[1].toUpperCase(),f2=m[2].trim();if(!seen.has(a2)&&vPair(a2,f2)){seen.add(a2);res.push({acronym:a2,full:f2,confidence:88,source:'Keyword',category:''})}}
  return res
}
function mKB(text:string,existing:AR[],allKB:KBEntry[]):AR[]{
  const exK=new Set(existing.map(r=>r.acronym))
  const kbMap:Record<string,{full:string;cat:string}>={}
  allKB.forEach(([a,f,c])=>{kbMap[a.toUpperCase()]={full:f,cat:c}})
  const extra:AR[]=[],seen=new Set<string>()
  for(const m of text.matchAll(/\b([A-Z]{2,12})\b/g)){
    const w=m[1];if(seen.has(w)||exK.has(w)){seen.add(w);continue}
    seen.add(w)
    if(kbMap[w])extra.push({acronym:w,full:kbMap[w].full,confidence:99,source:'KB Match',category:kbMap[w].cat})
  }
  return extra
}
function editDist(a:string,b:string):number{
  const m=a.length,n=b.length,d:number[][]=[]
  for(let i=0;i<=m;i++){d[i]=[];for(let j=0;j<=n;j++)d[i][j]=i===0?j:j===0?i:0}
  for(let i=1;i<=m;i++)for(let j=1;j<=n;j++)d[i][j]=a[i-1]===b[j-1]?d[i-1][j-1]:1+Math.min(d[i-1][j],d[i][j-1],d[i-1][j-1])
  return d[m][n]
}
function pImp(txt:string,allKB:KBEntry[]):IPnd[]{
  const res:IPnd[]=[],exKB=new Set(allKB.map(([a])=>a.toUpperCase()))
  for(const line of txt.split(/\r?\n/)){
    const t=line.trim();if(!t||t.startsWith('#'))continue
    let a='',f='',c='General'
    if(t.includes(','))     {const p=t.split(',');a=p[0].trim();f=p[1]?.trim()||'';c=p[2]?.trim()||'General'}
    else if(t.includes('\t')){const p=t.split('\t');a=p[0].trim();f=p.slice(1).join('\t').trim()}
    else if(t.includes(':')) {const p=t.split(':');a=p[0].trim();f=p.slice(1).join(':').trim()}
    else if(t.includes('–')||t.includes('—')){const p=t.split(/[–—]/);a=p[0].trim();f=p.slice(1).join('').trim()}
    else{const mm=t.match(/^([A-Z][A-Z0-9\/\-]{1,12})\s+(.{3,})$/);if(mm){a=mm[1];f=mm[2]}}
    if(!a||!f||a.length<2)continue
    res.push({acronym:a.toUpperCase(),full:f,category:c,dup:exKB.has(a.toUpperCase())})
  }
  return res
}
function scA(a:string):number{let s=50;if(a.length>=3&&a.length<=6)s+=20;if(/^[A-Z]+$/.test(a))s+=15;if(a.length>8)s-=15;return Math.max(0,Math.min(100,s))}
function esc(s:string){return(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
function dl3(filename:string,content:string,mime:string){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type:mime}));a.download=filename;a.click()}

// ── MAIN APP ──
export default function App(){
  // state
  const [AR,setAR]=useState<AR[]>([])
  const [FR,setFR]=useState<AR[]>([])
  const [SV,setSV]=useState<SV[]>([])
  const [UKB,setUKB]=useState<KBEntry[]>([])
  const [customCats,setCustomCats]=useState<string[]>([])
  const [uF,setUF]=useState<File[]>([])
  const [iPnd,setIPnd]=useState<IPnd[]>([])
  const [activeTab,setActiveTab]=useState('extract')
  const [paste,setPaste]=useState('')
  const [searchQ,setSearchQ]=useState('')
  const [curCat,setCurCat]=useState('all')
  const [kbSearch,setKbSearch]=useState('')
  const [kbCF,setKbCF]=useState('all')
  const [ssInput,setSsInput]=useState('')
  const [ssResults,setSsResults]=useState<string>('')
  const [ssLoading,setSsLoading]=useState(false)
  const [dlSelOpt,setDlSelOpt]=useState('all')
  const [dlSelCats,setDlSelCats]=useState<Set<string>>(new Set())
  const [genInput,setGenInput]=useState('')
  const [genPats,setGenPats]=useState<string[]>(['first'])
  const [nthN,setNthN]=useState(2)
  const [custSel,setCustSel]=useState<Record<number,{ci:number;ch:string}>>({})
  const [genResults,setGenResults]=useState<GenResult[]>([])
  const [processing,setProcessing]=useState(false)
  const [aiProcessing,setAiProcessing]=useState(false)
  const [progress,setProgress]=useState(0)
  const [progressLabel,setProgressLabel]=useState('')
  const [progressSteps,setProgressSteps]=useState<{label:string;done:boolean}[]>([])
  const [toast,setToast]=useState({show:false,msg:'',type:'s'})
  const [sortKey,setSortKey]=useState('')
  const [sortDir,setSortDir]=useState<'asc'|'desc'>('asc')
  const [showResults,setShowResults]=useState(false)
  const [dragOver,setDragOver]=useState(false)
  const [importDragOver,setImportDragOver]=useState(false)
  // modals
  const [modalAddKB,setModalAddKB]=useState<{a:string;f:string}|null>(null)
  const [mkbCat,setMkbCat]=useState('')
  const [mkbNewCat,setMkbNewCat]=useState('')
  const [modalAddCat,setModalAddCat]=useState(false)
  const [newCatName,setNewCatName]=useState('')
  const [modalRenameCat,setModalRenameCat]=useState(false)
  const [renameCatFrom,setRenameCatFrom]=useState('')
  const [renameCatTo,setRenameCatTo]=useState('')
  const [modalMoveWord,setModalMoveWord]=useState<{a:string;f:string;c:string}|null>(null)
  const [mvWordCat,setMvWordCat]=useState('')
  const [mvWordNewCat,setMvWordNewCat]=useState('')
  // extraction toggles
  const [tTab,setTTab]=useState(true)
  const [tInl,setTInl]=useState(true)
  const [tKB,setTKB]=useState(true)
  const [tDd,setTDd]=useState(true)
  const [tCat,setTCat]=useState(true)
  // manual import
  const [mA,setMA]=useState('');const [mF,setMF]=useState('');const [mC,setMC]=useState('')

  const fileInputRef=useRef<HTMLInputElement>(null)
  const importFileRef=useRef<HTMLInputElement>(null)
  const toastTimer=useRef<ReturnType<typeof setTimeout>|null>(null)

  const allKB=useCallback(():KBEntry[]=>[...KB,...UKB],[UKB])
  const allCats=useCallback(():string[]=>{const s=new Set(allKB().map(([,,c])=>c));customCats.forEach(c=>s.add(c));return[...s]},[allKB,customCats])

  function showT(msg:string,type='s'){
    setToast({show:true,msg,type})
    if(toastTimer.current)clearTimeout(toastTimer.current)
    toastTimer.current=setTimeout(()=>setToast(t=>({...t,show:false})),2800)
  }
  const dl2=(ms:number)=>new Promise(r=>setTimeout(r,ms))

  // ── file handling ──
  function addFiles(files:File[]){setUF(prev=>{const names=new Set(prev.map(f=>f.name+f.size));return[...prev,...files.filter(f=>!names.has(f.name+f.size))]})}
  function rmF(i:number){setUF(prev=>prev.filter((_,idx)=>idx!==i))}

  async function rdPDF(f:File):Promise<string>{
    const pdfjsLib=(window as any).pdfjsLib
    pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
    const ab=await f.arrayBuffer()
    const pdf=await pdfjsLib.getDocument({data:ab}).promise
    let txt=''
    for(let p=1;p<=pdf.numPages;p++){
      const pg=await pdf.getPage(p)
      const c=await pg.getTextContent()
      const lines:Record<number,{x:number;str:string}[]>={}
      c.items.forEach((it:any)=>{const y=Math.round(it.transform[5]/2)*2;if(!lines[y])lines[y]=[];lines[y].push({x:Math.round(it.transform[4]),str:it.str})})
      Object.keys(lines).map(Number).sort((a,b)=>b-a).forEach(y=>{const ln=lines[y].sort((a,b)=>a.x-b.x).map((s:any)=>s.str).join(' ').trim();if(ln)txt+=ln+'\n'})
    }
    return txt
  }
  async function rdDOCX(f:File):Promise<string>{const mammoth=(window as any).mammoth;const ab=await f.arrayBuffer();const r=await mammoth.extractRawText({arrayBuffer:ab});return r.value}
  async function rdF(f:File):Promise<string>{const ext=f.name.split('.').pop()?.toLowerCase()||'';if(ext==='txt'||ext==='csv')return await f.text();if(ext==='pdf')return await rdPDF(f);if(ext==='docx'||ext==='doc')return await rdDOCX(f);return ''}

  // ── main extract ──
  async function runEx(){
    if(!paste&&!uF.length){showT('Please upload a file or paste text','w');return}
    setProcessing(true);setProgress(0);setProgressSteps([]);setProgressLabel('Starting…')
    try{
      let combined=paste
      const steps:{label:string;done:boolean}[]=[...uF.map(f=>({label:'Reading '+f.name+'…',done:false}))]
      for(let i=0;i<uF.length;i++){
        setProgressLabel('Reading '+uF[i].name+'…')
        setProgress(10+Math.round(i/uF.length*35))
        steps[i]={...steps[i],done:false};setProgressSteps([...steps])
        combined+='\n'+await rdF(uF[i])
        steps[i]={...steps[i],done:true};setProgressSteps([...steps])
      }
      setProgressLabel('Parsing tabular data…');setProgress(50);await dl2(80)
      let res:AR[]=[]
      if(tTab)res=[...res,...pTab(combined)]
      if(tInl)res=[...res,...pInl(combined)]
      if(tKB) res=[...res,...mKB(combined,res,allKB())]
      setProgressLabel('Deduplication & categorization…');setProgress(88);await dl2(60)
      if(tDd){const seen=new Set<string>();res=res.filter(r=>{if(seen.has(r.acronym))return false;seen.add(r.acronym);return true})}
      if(tCat)res=res.map(r=>({...r,category:r.category||aCat(r)}))
      setProgress(100);setProgressLabel('Done! '+res.length+' acronyms found.')
      await dl2(200)
      setAR(res);setFR(res);setShowResults(true)
      showT('Extracted '+res.length+' acronyms successfully')
    }catch(e:any){showT('Error: '+e.message,'e')}
    finally{setProcessing(false)}
  }

  // ── AI scan ──
  async function runAI(){
    if(!paste&&!uF.length){showT('Please upload or paste content first','w');return}
    setAiProcessing(true)
    try{
      let combined=paste
      for(const f of uF)combined+='\n'+(await rdF(f))
      const resp=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',
        headers:{'Content-Type':'application/json','anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},
        body:JSON.stringify({model:'claude-sonnet-4-6',max_tokens:2000,
          messages:[{role:'user',content:`Extract ONLY acronym-definition pairs EXPLICITLY stated in this text. Do not use external knowledge. Look for tabular formats (ACRONYM  Full Form), inline formats like "Full Form (ACRONYM)" or "ACRONYM (Full Form)", and dash patterns.\n\nText:\n"""\n${combined.slice(0,8000)}\n"""\n\nReturn ONLY valid JSON with no explanation: {"acronyms":[{"acronym":"X","full":"Y","category":"Z","confidence":95}]}`}]})})
      if(!resp.ok){const err=await resp.text();throw new Error('API error '+resp.status+': '+err)}
      const data=await resp.json()
      const raw=(data.content||[]).map((c:any)=>c.text||'').join('')
      const clean=raw.replace(/```json|```/g,'').trim()
      let parsed:{acronyms:{acronym:string;full:string;category:string;confidence:number}[]}
      try{parsed=JSON.parse(clean)}catch{const mm=clean.match(/\{[\s\S]*\}/);parsed=mm?JSON.parse(mm[0]):{acronyms:[]}}
      const aiRes:AR[]=(parsed.acronyms||[]).filter((a:any)=>a.acronym&&a.full).map((a:any)=>({acronym:a.acronym.toUpperCase().trim(),full:a.full.trim(),confidence:Math.min(100,Number(a.confidence)||80),category:a.category||'General',source:'AI Verified'}))
      const exK=new Set(AR.map(r=>r.acronym));let added=0
      const newAR=[...AR]
      aiRes.forEach(r=>{if(!exK.has(r.acronym)){newAR.push(r);exK.add(r.acronym);added++}})
      setAR(newAR);setFR(newAR);setShowResults(true)
      showT('AI found '+added+' additional acronyms')
    }catch(e:any){showT('AI Scan failed: '+e.message,'e')}
    finally{setAiProcessing(false)}
  }

  // ── filter / sort ──
  useEffect(()=>{
    let f=AR
    if(searchQ)f=f.filter(r=>r.acronym.toLowerCase().includes(searchQ.toLowerCase())||r.full.toLowerCase().includes(searchQ.toLowerCase()))
    if(curCat!=='all')f=f.filter(r=>r.category===curCat)
    if(sortKey){f=[...f].sort((a:any,b:any)=>{const av=String(a[sortKey]||'');const bv=String(b[sortKey]||'');return sortDir==='asc'?av.localeCompare(bv):bv.localeCompare(av)})}
    setFR(f)
  },[AR,searchQ,curCat,sortKey,sortDir])

  function sBy(key:string){if(sortKey===key){setSortDir(d=>d==='asc'?'desc':'asc')}else{setSortKey(key);setSortDir('asc')}}

  function clrRes(){setAR([]);setFR([]);setShowResults(false);setSearchQ('');setCurCat('all')}

  // ── save ──
  function svRow(r:AR){if(SV.find(s=>s.acronym===r.acronym)){showT(r.acronym+' already saved','w');return}setSV(prev=>[...prev,{...r,ts:new Date().toLocaleDateString('en-IN')}]);showT(r.acronym+' saved')}
  function clrSv(){setSV([])}

  // ── export results ──
  function mkRows(data:AR[]){return[['Acronym','Full Form','Category','Confidence','Source'],...data.map(r=>[r.acronym,r.full||'',r.category||'',String(r.confidence||''),r.source||''])]}
  function eCSV(data:AR[],label:string){const stamp=new Date().toISOString().slice(0,10);dl3(`AGLIS_${label}_${stamp}.csv`,mkRows(data).map(r=>r.map(v=>`"${(v||'').replace(/"/g,'""')}"`).join(',')).join('\n'),'text/csv')}
  function eXL(data:AR[],label:string){
    const XLSX=(window as any).XLSX;const stamp=new Date().toISOString().slice(0,10)
    const wb=XLSX.utils.book_new();const ws=XLSX.utils.json_to_sheet(data.map(r=>({'Acronym':r.acronym,'Full Form':r.full||'','Category':r.category||'','Confidence':r.confidence||'','Source':r.source||''})))
    ws['!cols']=[{wch:14},{wch:60},{wch:14},{wch:12},{wch:20}]
    XLSX.utils.book_append_sheet(wb,ws,'Acronyms');XLSX.writeFile(wb,`AGLIS_${label}_${stamp}.xlsx`)
  }
  function eJSON(data:AR[],label:string){const stamp=new Date().toISOString().slice(0,10);dl3(`AGLIS_${label}_${stamp}.json`,JSON.stringify({generated:new Date().toISOString(),total:data.length,source:label,acronyms:data},null,2),'application/json')}
  function eTXT(data:AR[],label:string){const stamp=new Date().toISOString().slice(0,10);let t=`AGLIS DocScan — Acronym Export\nSource: ${label} | Date: ${stamp}\n${'='.repeat(60)}\n\n`;data.forEach(r=>{t+=`${(r.acronym||'').padEnd(16)}${(r.full||'').slice(0,50).padEnd(52)}${(r.category||'').padEnd(14)}\n`});dl3(`AGLIS_${label}_${stamp}.txt`,t,'text/plain')}

  // ── download tab ──
  function getDlData():AR[]{
    if(dlSelOpt==='all')return allKB().map(([a,f,c])=>({acronym:a,full:f,category:c,confidence:0,source:'Knowledge Base'}))
    if(dlSelOpt==='cat')return allKB().filter(([,,c])=>dlSelCats.has(c)).map(([a,f,c])=>({acronym:a,full:f,category:c,confidence:0,source:'Knowledge Base'}))
    if(dlSelOpt==='results')return AR
    if(dlSelOpt==='saved')return SV.map(s=>({acronym:s.acronym,full:s.full,category:s.category,confidence:0,source:s.source}))
    return []
  }
  function runDl(fmt:string){
    const data=getDlData();if(!data.length){showT('No data to export','w');return}
    const label=dlSelOpt==='cat'&&dlSelCats.size?[...dlSelCats].join('_'):dlSelOpt
    if(fmt==='csv')eCSV(data,label)
    else if(fmt==='xlsx')eXL(data,label)
    else if(fmt==='json')eJSON(data,label)
    else eTXT(data,label)
    showT('Exported '+data.length+' entries as '+fmt.toUpperCase())
  }

  // ── KB ──
  function removeFromKB(a:string,c:string){
    const i=UKB.findIndex(([x,,xc])=>x===a&&xc===c)
    if(i>=0){setUKB(prev=>prev.filter((_,idx)=>idx!==i));showT(a+' removed from KB')}
    else showT('Built-in entries cannot be removed','w')
  }
  function addKB1(a:string,f:string,c:string){
    if(AR.find(r=>r.acronym===a)){showT(a+' already in results');return}
    const newAR=[...AR,{acronym:a,full:f,confidence:99,source:'KB Browse',category:c}]
    setAR(newAR);setFR(newAR);setShowResults(true);setActiveTab('extract');showT(a+' added to results')
  }
  function addKBAll(){
    const q=kbSearch.toLowerCase();const ex=new Set(AR.map(r=>r.acronym));let added=0
    const newAR=[...AR]
    for(const[a,f,c] of allKB()){
      if(kbCF!=='all'&&c!==kbCF)continue
      if(q&&!a.toLowerCase().includes(q)&&!f.toLowerCase().includes(q))continue
      if(ex.has(a))continue
      newAR.push({acronym:a,full:f,confidence:99,source:'KB Bulk',category:c});ex.add(a);added++
    }
    setAR(newAR);setFR(newAR);setShowResults(true);showT('Added '+added+' acronyms from KB')
  }

  // ── smart suggest ──
  async function runSmartSuggest(useOnline:boolean){
    if(!ssInput.trim()){showT('Enter a word or acronym first','w');return}
    setSsLoading(true)
    const q=ssInput.trim(),qU=q.toUpperCase(),qL=q.toLowerCase()
    const kbExact=allKB().filter(([a,f])=>a.toUpperCase()===qU||a.toUpperCase().includes(qU)||f.toLowerCase().includes(qL))
    const exSet=new Set(kbExact.map(([a])=>a))
    const nearby=allKB().filter(([a])=>!exSet.has(a)).map(([a,f,c])=>{const aU=a.toUpperCase();let sc=aU.startsWith(qU)||qU.startsWith(aU)?Math.abs(aU.length-qU.length)+0.1:editDist(aU,qU);return{a,f,c,sc}}).filter(x=>x.sc<=3).sort((x,y)=>x.sc-y.sc).slice(0,6)
    const addBtnHtml=(a:string,f:string,c:string)=>`<span class="ss-add-ref" data-a="${esc(a)}" data-f="${esc(f)}" data-c="${esc(c)}">+ Results</span>`
    let html=''
    if(kbExact.length){html+=`<div class="ss-card"><div class="ss-title"><i class="fa-solid fa-database" style="color:var(--green)"></i> Knowledge Base Matches</div>`;kbExact.slice(0,12).forEach(([a,f,c])=>{html+=`<div class="ss-item"><span class="ss-acro">${esc(a)}</span><span class="ss-full">${esc(f)} <em style="color:var(--ink4);font-size:.62rem">[${esc(c)}]</em></span><span class="ss-src kb">KB</span>${addBtnHtml(a,f,c)}</div>`});html+='</div>'}
    if(nearby.length){html+=`<div class="ss-card"><div class="ss-title"><i class="fa-solid fa-arrows-rotate" style="color:var(--amber)"></i> Nearest Matches</div>`;nearby.forEach(({a,f,c})=>{html+=`<div class="ss-item"><span class="ss-acro">${esc(a)}</span><span class="ss-full">${esc(f)} <em style="color:var(--ink4);font-size:.62rem">[${esc(c)}]</em></span><span class="ss-src kb">Near</span>${addBtnHtml(a,f,c)}</div>`});html+='</div>'}
    if(!html)html=`<div style="padding:1.2rem;color:var(--ink4);text-align:center;font-size:.8rem">No KB matches for "<strong>${esc(q)}</strong>"</div>`
    setSsResults(html);setSsLoading(false)
    if(useOnline){
      setSsResults(prev=>prev+`<div id="ssOnlineLoad" style="text-align:center;padding:1rem;color:var(--ink4)"><i class="fa-solid fa-circle-notch fa-spin" style="color:var(--violet);margin-right:5px"></i>Fetching AI suggestions…</div>`)
      try{
        const resp=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'Content-Type':'application/json','anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify({model:'claude-sonnet-4-6',max_tokens:900,messages:[{role:'user',content:`Acronym intelligence task for input: "${q}"\nProvide: (1) what this acronym/abbreviation stands for - most common usage especially Indian government/defence/science/tech context, (2) up to 4 other possible expansions across domains, (3) up to 3 related acronyms, (4) if it looks like a phrase not an acronym, suggest 2-3 acronyms that could be formed from it.\nRespond ONLY in this exact JSON (no text outside it):\n{"known":[{"acronym":"","full":"","domain":""}],"similar":[{"acronym":"","full":"","domain":""}],"suggestions":[{"acronym":"","full":"","note":""}]}`}]})})
        if(!resp.ok)throw new Error('HTTP '+resp.status)
        const data=await resp.json()
        const raw=(data.content||[]).map((c:any)=>c.text||'').join('')
        let parsed:{known:{acronym:string;full:string;domain:string}[];similar:{acronym:string;full:string;domain:string}[];suggestions:{acronym:string;full:string;note:string}[]}={known:[],similar:[],suggestions:[]}
        try{parsed=JSON.parse(raw.replace(/```json|```/g,'').trim())}catch{const mm=raw.match(/\{[\s\S]*\}/);if(mm)try{parsed=JSON.parse(mm[0])}catch{}}
        let oh=''
        if((parsed.known||[]).filter(x=>x.full).length){oh+=`<div class="ss-card"><div class="ss-title"><i class="fa-solid fa-globe" style="color:var(--blue2)"></i> Known Expansions (AI)</div>`;parsed.known.filter(x=>x.full).forEach(x=>{oh+=`<div class="ss-item"><span class="ss-acro">${esc(x.acronym||q)}</span><span class="ss-full">${esc(x.full)} <em style="color:var(--ink4);font-size:.62rem">[${esc(x.domain||'')}]</em></span><span class="ss-src online">AI</span></div>`});oh+='</div>'}
        if((parsed.similar||[]).filter(x=>x.full).length){oh+=`<div class="ss-card"><div class="ss-title"><i class="fa-solid fa-diagram-project" style="color:var(--teal)"></i> Related Acronyms</div>`;parsed.similar.filter(x=>x.full).forEach(x=>{oh+=`<div class="ss-item"><span class="ss-acro">${esc(x.acronym||'')}</span><span class="ss-full">${esc(x.full)} <em style="color:var(--ink4);font-size:.62rem">[${esc(x.domain||'')}]</em></span><span class="ss-src online">AI</span></div>`});oh+='</div>'}
        if((parsed.suggestions||[]).filter(x=>x.full).length){oh+=`<div class="ss-card"><div class="ss-title"><i class="fa-solid fa-wand-magic-sparkles" style="color:var(--violet)"></i> AI-Suggested Acronyms</div>`;parsed.suggestions.filter(x=>x.full).forEach(x=>{oh+=`<div class="ss-item"><span class="ss-acro">${esc(x.acronym||'')}</span><span class="ss-full">${esc(x.full)} <em style="color:var(--ink4);font-size:.62rem">${esc(x.note||'')}</em></span><span class="ss-src" style="background:var(--violet3);color:var(--violet);border-color:var(--violet4)">Suggest</span></div>`});oh+='</div>'}
        if(!oh)oh=`<div style="padding:1rem;color:var(--ink4);font-size:.78rem;text-align:center">AI returned no additional results.</div>`
        setSsResults(prev=>prev.replace(/<div id="ssOnlineLoad"[\s\S]*?<\/div>/,oh))
      }catch(e:any){setSsResults(prev=>prev.replace(/<div id="ssOnlineLoad"[\s\S]*?<\/div>/,`<div style="color:var(--rose);font-size:.75rem;padding:.8rem;background:var(--rose3);border:1px solid var(--rose4);border-radius:var(--r);margin-top:8px"><i class="fa-solid fa-triangle-exclamation"></i> AI lookup failed: ${esc(e.message)}</div>`))}
    }
  }

  // ── import ──
  async function hImp(files:File[]){
    const pend:IPnd[]=[]
    for(const f of files){const txt=await f.text();pend.push(...pImp(txt,allKB()))}
    setIPnd(pend)
  }
  function accImp(){
    const exKB=new Set(allKB().map(([a])=>a.toUpperCase())),exR=new Set(AR.map(r=>r.acronym))
    const newUKB=[...UKB];let kA=0,rA=0;const newAR=[...AR]
    iPnd.forEach(({acronym,full,category})=>{
      if(!exKB.has(acronym)){newUKB.push([acronym,full,category||'General']);exKB.add(acronym);kA++}
      if(!exR.has(acronym)){newAR.push({acronym,full,confidence:95,source:'Imported',category:category||'General'});exR.add(acronym);rA++}
    })
    setUKB(newUKB);setAR(newAR);if(rA){setFR(newAR);setShowResults(true)}
    setIPnd([]);showT('Added '+kA+' to KB and '+rA+' to results')
  }
  function addMan(){
    const a=mA.trim().toUpperCase(),f=mF.trim(),c=mC.trim()||'General'
    if(!a||!f){showT('Enter both acronym and full form','w');return}
    const exKB=new Set(allKB().map(([x])=>x.toUpperCase()))
    if(!exKB.has(a))setUKB(prev=>[...prev,[a,f,c]])
    const exR=new Set(AR.map(r=>r.acronym))
    if(!exR.has(a)){const newAR=[...AR,{acronym:a,full:f,confidence:100,source:'Manual',category:c}];setAR(newAR);setFR(newAR);setShowResults(true)}
    setMA('');setMF('');setMC('');showT(a+' added to KB and results')
  }

  // ── generate ──
  const VW='AEIOU'
  function gWords(){return genInput.trim().split(/\s+/).map(w=>w.replace(/[^a-zA-Z]/g,'').toUpperCase()).filter(w=>w.length>0)}
  function runGen(){
    const words=gWords();if(!words.length){showT('Enter a phrase to generate acronyms','w');return}
    const res:GenResult[]=[]
    if(genPats.includes('first')){const map=words.map(w=>({letter:w[0],word:w,idx:0}));res.push({pt:'first',label:'First Letter',map,acro:map.map(m=>m.letter).join('')})}
    if(genPats.includes('last')){const map=words.map(w=>({letter:w[w.length-1],word:w,idx:w.length-1}));res.push({pt:'last',label:'Last Letter',map,acro:map.map(m=>m.letter).join('')})}
    if(genPats.includes('mid')){const map=words.map(w=>{const idx=Math.floor((w.length-1)/2);return{letter:w[idx],word:w,idx}});res.push({pt:'mid',label:'Middle Letter',map,acro:map.map(m=>m.letter).join('')})}
    if(genPats.includes('vowel')){const map=words.map(w=>{let idx=0;for(let i=0;i<w.length;i++){if(VW.includes(w[i])){idx=i;break}};return{letter:w[idx],word:w,idx}});res.push({pt:'vowel',label:'First Vowel',map,acro:map.map(m=>m.letter).join('')})}
    if(genPats.includes('nth')){const map=words.map(w=>{const idx=Math.min(nthN-1,w.length-1);return{letter:w[idx],word:w,idx}});res.push({pt:'nth',label:'Letter #'+nthN,map,acro:map.map(m=>m.letter).join('')})}
    if(genPats.includes('custom')){let ok=true;const map=words.map((w,wi)=>{const sel=custSel[wi];if(!sel){ok=false;return{letter:'',word:w,idx:0}};return{letter:sel.ch,word:w,idx:sel.ci}});if(!ok)showT('Pick one letter per word for Custom mode','w');else res.push({pt:'custom',label:'Custom Pick',map,acro:map.map(m=>m.letter).join('')})}
    setGenResults(res)
  }
  function addGenR(a:string,f:string){
    const cat=aCat({acronym:a,full:f})||'General'
    if(!AR.find(r=>r.acronym===a)){const newAR=[...AR,{acronym:a,full:f,confidence:90,source:'Generated',category:cat}];setAR(newAR);setFR(newAR);setShowResults(true)}
    setActiveTab('extract');showT(a+' added to results')
  }

  // ── KB modals ──
  function openAddToKBModal(a:string,f:string){setModalAddKB({a,f});setMkbCat(allCats()[0]||'General');setMkbNewCat('')}
  function confirmAddToKB(){
    if(!modalAddKB)return
    const{a,f}=modalAddKB;const cat=mkbNewCat||mkbCat||'General'
    if(mkbNewCat&&!allCats().includes(mkbNewCat))setCustomCats(prev=>[...prev,mkbNewCat])
    const exKB=new Set(allKB().map(([x])=>x.toUpperCase()))
    if(!exKB.has(a.toUpperCase())){setUKB(prev=>[...prev,[a,f,cat]]);showT(a+' added to KB under "'+cat+'"')}
    else showT(a+' already in KB','w')
    setModalAddKB(null)
  }
  function confirmAddCat(){
    if(!newCatName.trim()){showT('Enter a category name','w');return}
    if(allCats().includes(newCatName.trim())){showT('Category already exists','w');return}
    setCustomCats(prev=>[...prev,newCatName.trim()]);setModalAddCat(false);showT('Category "'+newCatName+'" created')
  }
  function confirmRenameCat(){
    if(!renameCatTo.trim()){showT('Enter new name','w');return}
    if(renameCatFrom===renameCatTo.trim()){setModalRenameCat(false);return}
    const to=renameCatTo.trim()
    setUKB(prev=>prev.map(([a,f,c])=>[a,f,c===renameCatFrom?to:c] as KBEntry))
    setAR(prev=>prev.map(r=>r.category===renameCatFrom?{...r,category:to}:r))
    setSV(prev=>prev.map(s=>s.category===renameCatFrom?{...s,category:to}:s))
    setCustomCats(prev=>prev.map(c=>c===renameCatFrom?to:c))
    setModalRenameCat(false);showT('Renamed "'+renameCatFrom+'" → "'+to+'"')
  }
  function confirmMoveWord(){
    if(!modalMoveWord)return
    const{a,f,c}=modalMoveWord;const newCat=mvWordNewCat||mvWordCat
    if(!newCat){showT('Select or enter a category','w');return}
    if(mvWordNewCat&&!allCats().includes(mvWordNewCat))setCustomCats(prev=>[...prev,mvWordNewCat])
    const ui=UKB.findIndex(([x,,xc])=>x===a&&xc===c)
    if(ui>=0){const nu=[...UKB];nu[ui]=[a,f,newCat];setUKB(nu)}
    else setUKB(prev=>[...prev,[a,f,newCat]])
    setAR(prev=>prev.map(r=>r.acronym===a&&r.category===c?{...r,category:newCat}:r))
    setSV(prev=>prev.map(s=>s.acronym===a&&s.category===c?{...s,category:newCat}:s))
    setModalMoveWord(null);showT(a+' moved to "'+newCat+'"')
  }

  // ── KB computed ──
  const kbFiltered=allKB().filter(([a,f,c])=>{
    if(kbCF!=='all'&&c!==kbCF)return false
    if(kbSearch&&!a.toLowerCase().includes(kbSearch.toLowerCase())&&!f.toLowerCase().includes(kbSearch.toLowerCase()))return false
    return true
  }).slice(0,300)

  const kbStats=Object.entries(allKB().reduce((acc:Record<string,number>,[,,c])=>{acc[c]=(acc[c]||0)+1;return acc},{}))
  const dlCount=getDlData().length

  // ── stat strip ──
  const stT=AR.length
  const stU=new Set(AR.map(r=>r.acronym)).size
  const stK=AR.filter(r=>r.source==='KB Match').length
  const stC=new Set(AR.map(r=>r.category).filter(Boolean)).size

  function fileIcon(name:string){const ext=name.split('.').pop()?.toLowerCase()||'';return ext==='pdf'?'fa-file-pdf pdf':ext==='docx'||ext==='doc'?'fa-file-word docx':'fa-file-lines txt'}
  function fsz(size:number){return size>1048576?(size/1048576).toFixed(1)+'MB':(size/1024).toFixed(0)+'KB'}

  const tabs=[
    {id:'extract',icon:'fa-magnifying-glass',label:'Extractor'},
    {id:'generate',icon:'fa-wand-magic-sparkles',label:'Generate'},
    {id:'kb',icon:'fa-database',label:'Knowledge Base'},
    {id:'suggest',icon:'fa-lightbulb',label:'Smart Suggest'},
    {id:'import',icon:'fa-file-import',label:'Import'},
    {id:'download',icon:'fa-download',label:'Download'},
    {id:'saved',icon:'fa-bookmark',label:'Saved'},
  ]

  // custom pick grid for generate
  const genWords=gWords()

  return (
    <>
      {/* NAV */}
      <nav className="nav">
        <div className="nbrand">
          <div className="nlogo">A⇄</div>
          <div>
            <div className="ntitle">AGLIS <span>·</span> DocScan</div>
            <div className="nsub">Acronym Intelligence Engine · v5.0</div>
          </div>
        </div>
        <div style={{display:'flex',alignItems:'center',gap:12}}>
          <div className="nav-stat"><i className="fa-solid fa-database" style={{color:'var(--brand2)'}}></i>&nbsp; KB: <strong>{allKB().length}+</strong></div>
          <div className="ntags">
            <span className="ntag b"><i className="fa-solid fa-circle-nodes" style={{fontSize:8}}></i> Offline</span>
            <span className="ntag a"><i className="fa-solid fa-microchip" style={{fontSize:8}}></i> AI Enabled</span>
            <span className="ntag c">NEP 2020</span>
          </div>
        </div>
      </nav>

      {/* HERO */}
      <div className="hero">
        <div className="hero-inner">
          <div className="hero-title">Acronym Intelligence <span>for India</span></div>
          <div className="hero-sub">Extract, generate, browse and manage acronyms from any document — powered by a {allKB().length}+ entry built-in knowledge base covering Government, Education, Technology, Medical, Science &amp; Defence.</div>
          <div className="hero-pills">
            {[['fa-file-pdf','PDF Extraction'],['fa-file-word','DOCX Support'],['fa-wand-magic-sparkles','AI Scan'],['fa-lightbulb','Smart Suggest'],['fa-download','Export CSV / Excel']].map(([ic,lb])=>(
              <span key={lb} className="hero-pill"><i className={`fa-solid ${ic}`}></i> {lb}</span>
            ))}
          </div>
          <div className="hero-stats">
            {[['1,175+','KB Entries'],['7','Categories'],['100%','Offline'],['NEP 2020','Aligned']].map(([n,l])=>(
              <div key={l} className="hero-stat"><div className="hero-stat-n">{n}</div><div className="hero-stat-l">{l}</div></div>
            ))}
          </div>
        </div>
      </div>

      {/* MAIN GRID */}
      <div className="pg">
        {/* LEFT */}
        <div>
          <div className="card">
            <div className="ch"><div className="chi b"><i className="fa-solid fa-file-arrow-up"></i></div>
            <div><div className="cht">Document Upload</div><div className="chs">PDF, DOCX, TXT — glossaries or full text</div></div></div>
            <div className="cb">
              <div className={`uz${dragOver?' ov':''}`}
                onClick={()=>fileInputRef.current?.click()}
                onDragOver={e=>{e.preventDefault();setDragOver(true)}}
                onDragLeave={()=>setDragOver(false)}
                onDrop={e=>{e.preventDefault();setDragOver(false);addFiles([...e.dataTransfer.files])}}>
                <input ref={fileInputRef} type="file" accept=".pdf,.txt,.docx,.doc,.csv" multiple style={{display:'none'}} onChange={e=>addFiles([...e.target.files!])} />
                <div className="uz-ico"><i className="fa-solid fa-cloud-arrow-up"></i></div>
                <div className="uz-t">Drop files here or click to browse</div>
                <div className="uz-s">Optimized for glossaries, annexes &amp; textbooks</div>
                <div className="uz-bs">
                  {['PDF','DOCX','TXT','CSV'].map(b=><span key={b} className="uz-b">{b}</span>)}
                </div>
              </div>
              <div className="fl">
                {uF.map((f,i)=>(
                  <div key={i} className="fi">
                    <i className={`fa-solid ${fileIcon(f.name)} fi-i`}></i>
                    <span className="fi-n" title={f.name}>{f.name}</span>
                    <span className="fi-s">{fsz(f.size)}</span>
                    <span className="fi-st rdy">Ready</span>
                    <button className="fi-rm" onClick={()=>rmF(i)}><i className="fa-solid fa-xmark"></i></button>
                  </div>
                ))}
              </div>
              <div className="dv"><span>Or paste text directly</span></div>
              <div className="slbl"><i className="fa-solid fa-pen"></i> Paste content</div>
              <textarea className="ta" rows={5} value={paste} onChange={e=>setPaste(e.target.value)}
                onKeyDown={e=>{if(e.ctrlKey&&e.key==='Enter')runEx()}}
                placeholder={"Paste acronym table, plain text or CSV...\ne.g.  DNA    Deoxyribonucleic Acid\n      ISRO   Indian Space Research Organisation\n      CPU (Central Processing Unit)"} />
              {processing&&(
                <div className="pw vis">
                  <div className="ph2"><span>{progressLabel}</span><span>{progress}%</span></div>
                  <div className="pb"><div className="pf" style={{width:progress+'%'}}></div></div>
                  <div className="ps">
                    {progressSteps.map((s,i)=>(
                      <div key={i} className={`pst${s.done?' dn':' ac'}`}>
                        <i className={`fa-solid ${s.done?'fa-circle-check':'fa-circle-notch fa-spin'}`}></i> {s.label}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div style={{marginTop:'.8rem',display:'flex',flexDirection:'column',gap:6}}>
                <button className="btn-p" onClick={runEx} disabled={processing}>
                  <i className={`fa-solid ${processing?'fa-spinner fa-spin':'fa-magnifying-glass'}`}></i> {processing?'Processing…':'Extract Acronyms'}
                </button>
                <button className="btn-ai" onClick={runAI} disabled={aiProcessing}>
                  <i className={`fa-solid ${aiProcessing?'fa-spinner fa-spin':'fa-wand-magic-sparkles'}`}></i> {aiProcessing?'AI Scanning…':'AI Scan'}
                </button>
                <button className="btn-sec" onClick={()=>{setPaste('');setUF([]);clrRes()}}>
                  <i className="fa-solid fa-rotate-left"></i> Clear All
                </button>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="ch"><div className="chi v"><i className="fa-solid fa-sliders"></i></div>
            <div><div className="cht">Extraction Settings</div><div className="chs">Control detection behavior</div></div></div>
            <div className="cb" style={{padding:'.8rem 1.25rem'}}>
              {[
                {id:'tTab',val:tTab,set:setTTab,ic:'fa-table',col:'var(--blue2)',l:'Tabular / Glossary Mode',s:'Two-column acronym lists (uploaded PDF glossaries)'},
                {id:'tInl',val:tInl,set:setTInl,ic:'fa-file-lines',col:'var(--teal)',l:'Inline Pattern Detection',s:'Find ACRONYM (Full Form) pairs in prose'},
                {id:'tKB',val:tKB,set:setTKB,ic:'fa-database',col:'var(--green)',l:'Match Built-in KB',s:'Cross-check uppercase words against 1175+ definitions'},
                {id:'tDd',val:tDd,set:setTDd,ic:'fa-copy',col:'var(--rose)',l:'Remove Duplicates',s:'Keep only first occurrence of each acronym'},
                {id:'tCat',val:tCat,set:setTCat,ic:'fa-tags',col:'var(--amber)',l:'Auto-Categorize',s:'Tag as Science, Tech, Govt, Edu, Medical, Defence…'},
              ].map(({id,val,set,ic,col,l,s})=>(
                <div key={id} className="sr">
                  <div><div className="srl"><i className={`fa-solid ${ic}`} style={{color:col,fontSize:10}}></i> {l}</div><div className="srs">{s}</div></div>
                  <button className={`tog${val?' on':''}`} onClick={()=>set(!val)}></button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT */}
        <div>
          <div className="tabs">
            {tabs.map(t=>(
              <button key={t.id} className={`tab${activeTab===t.id?' active':''}`} onClick={()=>setActiveTab(t.id)}>
                <i className={`fa-solid ${t.icon}`}></i> {t.label}
              </button>
            ))}
          </div>

          {/* EXTRACT TAB */}
          {activeTab==='extract'&&(
            <>
              {!showResults&&(
                <div className="card">
                  <div className="phh"><i className="fa-regular fa-file-magnifying-glass"></i>
                  <p>Upload documents or paste text, then click<br/><strong style={{color:'var(--ink)'}}>Extract Acronyms</strong>.<br/><br/>
                  <span style={{fontSize:'.72rem'}}>Supports two-column glossary PDFs, inline prose,<br/>CSV imports, and AI-assisted extraction.</span></p></div>
                </div>
              )}
              {showResults&&(
                <div className="rp vis">
                  <div className="sstrip">
                    <div className="ssc"><div className="ssc-n">{stT}</div><div className="ssc-l">Extracted</div></div>
                    <div className="ssc"><div className="ssc-n">{stU}</div><div className="ssc-l">Unique</div></div>
                    <div className="ssc"><div className="ssc-n" style={{color:'var(--green)'}}>{stK}</div><div className="ssc-l">KB Match</div></div>
                    <div className="ssc"><div className="ssc-n">{stC}</div><div className="ssc-l">Categories</div></div>
                  </div>
                  <div className="rtbar">
                    <div className="rtl">
                      <div className="rttl"><i className="fa-solid fa-table-list" style={{fontSize:11,color:'var(--blue2)'}}></i>Results<span className="rtct">{FR.length}</span></div>
                    </div>
                    <div className="rtr">
                      <button className="btn-exp" onClick={()=>eCSV(FR,'results')}><i className="fa-solid fa-file-csv"></i> CSV</button>
                      <button className="btn-exp" onClick={()=>eXL(FR,'results')}><i className="fa-solid fa-file-excel"></i> Excel</button>
                      <button className="btn-exp" onClick={()=>eJSON(FR,'results')}><i className="fa-solid fa-code"></i> JSON</button>
                      <button className="btn-exp" onClick={()=>eTXT(FR,'results')}><i className="fa-solid fa-file-lines"></i> TXT</button>
                      <button className="btn-sm dan" onClick={clrRes}><i className="fa-solid fa-trash"></i></button>
                    </div>
                  </div>
                  <div className="sbar">
                    <i className="fa-solid fa-magnifying-glass"></i>
                    <input placeholder="Search acronym or full form…" value={searchQ} onChange={e=>setSearchQ(e.target.value)} />
                    <div className="fcs">
                      {['all','Science','Tech','Govt','Edu','Medical','Defence'].map(cat=>(
                        <button key={cat} className={`fc${curCat===cat?' active':''}`} onClick={()=>setCurCat(cat)}>{cat==='all'?'All':cat}</button>
                      ))}
                    </div>
                  </div>
                  <div className="tw">
                    <table><thead><tr>
                      <th style={{width:34}}>#</th>
                      <th onClick={()=>sBy('acronym')} style={{cursor:'pointer'}}>Acronym ↕</th>
                      <th onClick={()=>sBy('full')} style={{cursor:'pointer'}}>Full Form ↕</th>
                      <th>Category</th><th>Source</th><th>Conf.</th><th>Actions</th>
                    </tr></thead>
                    <tbody>
                      {FR.map((r,i)=>{
                        const conf=r.confidence
                        const confCls=conf>=90?'hi':conf>=70?'mi':'lo'
                        const hl=(s:string)=>searchQ?s.replace(new RegExp(searchQ.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),m=>`<mark>${m}</mark>`):s
                        return(
                          <tr key={i}>
                            <td style={{color:'var(--ink4)',fontSize:'.65rem'}}>{i+1}</td>
                            <td><span className="tda">{r.acronym}</span></td>
                            <td><span className="tdf" dangerouslySetInnerHTML={{__html:hl(r.full)}}></span></td>
                            <td><span className={`tdc ${catCls(r.category)}`}>{r.category||'—'}</span></td>
                            <td className="tds">{r.source}</td>
                            <td className={`tdcf ${confCls}`}>{conf}%</td>
                            <td>
                              <div className="tdact">
                                <button className="btn-icon" title="Copy" onClick={()=>{navigator.clipboard.writeText(r.acronym+'\t'+r.full);showT('Copied')}}><i className="fa-regular fa-copy"></i></button>
                                <button className="btn-icon" title="Save" onClick={()=>svRow(r)}><i className="fa-regular fa-bookmark"></i></button>
                                <button className="btn-icon" title="Add to KB" onClick={()=>openAddToKBModal(r.acronym,r.full)}><i className="fa-solid fa-database" style={{fontSize:10}}></i></button>
                                <button className="btn-icon" style={{color:'var(--rose)'}} onClick={()=>{setAR(prev=>prev.filter((_,idx)=>idx!==AR.indexOf(r)))}}>
                                  <i className="fa-solid fa-xmark"></i>
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                    </table>
                    {FR.length===0&&<div className="phh" style={{padding:'2rem'}}><i className="fa-solid fa-magnifying-glass" style={{fontSize:'1.5rem',display:'block',marginBottom:'.6rem',color:'var(--line2)'}}></i><p>No results match your filter.</p></div>}
                  </div>
                </div>
              )}
            </>
          )}

          {/* GENERATE TAB */}
          {activeTab==='generate'&&(
            <div className="card">
              <div className="ch"><div className="chi v"><i className="fa-solid fa-wand-magic-sparkles"></i></div>
              <div><div className="cht">Generate New Acronym</div><div className="chs">Enter a phrase → generate a brandable acronym using multiple patterns</div></div></div>
              <div className="cb">
                <div className="slbl"><i className="fa-solid fa-pen"></i> Enter full-form phrase</div>
                <textarea className="ta" rows={3} value={genInput} onChange={e=>{setGenInput(e.target.value);setCustSel({})}}
                  placeholder={"e.g. Indian Space Research Organisation\nNational Education Policy\nSamagra Shiksha Abhiyan"} />
                <div className="dv"><span>Extraction Patterns</span></div>
                <div className="pchk">
                  {[['first','First Letter (classic)'],['last','Last Letter'],['mid','Middle Letter'],['vowel','First Vowel'],['nth','Nth Letter'],['custom','Custom Pick']].map(([v,l])=>(
                    <label key={v}>
                      <input type="checkbox" checked={genPats.includes(v)} onChange={e=>{setGenPats(prev=>e.target.checked?[...prev,v]:prev.filter(p=>p!==v))}} /> {l}
                    </label>
                  ))}
                </div>
                {genPats.includes('nth')&&(
                  <div style={{display:'flex',background:'var(--amber3)',border:'1px solid var(--amber4)',borderRadius:'var(--r)',padding:'.65rem 1rem',marginBottom:'.75rem',alignItems:'center',gap:10}}>
                    <span style={{fontSize:'.73rem',fontWeight:600,color:'var(--amber)'}}>Use position #</span>
                    <input type="number" value={nthN} min={1} max={20} onChange={e=>setNthN(Number(e.target.value))}
                      style={{width:54,height:28,border:'1px solid var(--amber4)',borderRadius:5,background:'#fff',fontFamily:"'JetBrains Mono',monospace",fontSize:'.82rem',textAlign:'center',color:'var(--amber)',outline:'none',padding:'0 5px'}} />
                    <span style={{fontSize:'.68rem',color:'var(--amber)'}}>from start of each word</span>
                  </div>
                )}
                {genPats.includes('custom')&&genWords.length>0&&(
                  <div style={{background:'var(--violet3)',border:'1px solid var(--violet4)',borderRadius:'var(--r)',padding:'.65rem 1rem',marginBottom:'.75rem'}}>
                    <div className="slbl" style={{color:'var(--violet)'}}><i className="fa-solid fa-hand-pointer"></i> Click one letter per word</div>
                    <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
                      {genWords.map((w,wi)=>(
                        <div key={wi} style={{background:'var(--surface)',border:'1px solid var(--line)',borderRadius:8,padding:'5px 8px'}}>
                          <div style={{fontSize:'.58rem',fontWeight:700,color:'var(--ink4)',textTransform:'uppercase',letterSpacing:'.07em',marginBottom:4}}>{w.toLowerCase()}</div>
                          <div style={{display:'flex',gap:3,flexWrap:'wrap'}}>
                            {w.split('').map((ch,ci)=>(
                              <div key={ci} onClick={()=>setCustSel(prev=>({...prev,[wi]:{ci,ch}}))}
                                style={{width:24,height:24,display:'flex',alignItems:'center',justifyContent:'center',borderRadius:5,
                                  border:`1px solid ${custSel[wi]?.ci===ci?'var(--violet)':'var(--line)'}`,cursor:'pointer',
                                  fontFamily:"'JetBrains Mono',monospace",fontSize:'.72rem',fontWeight:700,
                                  background:custSel[wi]?.ci===ci?'var(--violet)':'',
                                  color:custSel[wi]?.ci===ci?'#fff':'var(--ink3)',transition:'all .1s'}}>
                                {ch}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <button className="btn-p" onClick={runGen} style={{marginBottom:'.75rem'}}>
                  <i className="fa-solid fa-bolt"></i> Generate Acronyms
                </button>
                {genResults.length===0&&<div style={{padding:'1rem',color:'var(--ink4)',fontSize:'.78rem',textAlign:'center'}}>Select at least one pattern above and click Generate.</div>}
                {genResults.map((r,ri)=>{
                  const score=scA(r.acro)
                  const sl=score>=75?'var(--green)':score>=50?'var(--amber)':'var(--rose)'
                  const col=ptcol[r.pt]
                  return(
                    <div key={ri} className="gacard" style={{animation:`fup .2s ease ${ri*0.07}s both`}}>
                      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:'.4rem'}}>
                        <span style={{fontSize:'.59rem',fontWeight:700,letterSpacing:'.08em',textTransform:'uppercase',color:col,background:col+'18',padding:'2px 8px',borderRadius:999,border:`1px solid ${col}44`}}>{r.label}</span>
                        <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:'.63rem',fontWeight:700,color:sl}}>Score: {score}/100</span>
                      </div>
                      <div className="gaout">{r.acro}</div>
                      <div className="gaexp">
                        {r.map.map((m,mi)=>(
                          <span key={mi}>
                            {mi>0&&<span style={{color:'var(--ink4)',fontSize:'.85em'}}> · </span>}
                            <span>{m.word.slice(0,m.idx)}</span>
                            <span style={{fontWeight:800,color:col}}>{m.word[m.idx]}</span>
                            <span>{m.word.slice(m.idx+1).toLowerCase()}</span>
                          </span>
                        ))}
                      </div>
                      <div className="gamap">
                        {r.map.map((m,mi)=>(
                          <span key={mi} className="gpill">
                            <span className="gpl" style={{background:col+'18',color:col}}>{m.letter}</span>
                            <span className="gpw">{m.word.toLowerCase()}</span>
                          </span>
                        ))}
                      </div>
                      <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
                        <button className="btn-sm" onClick={()=>{navigator.clipboard.writeText(r.acro+' — '+r.map.map(m=>m.word).join(' '));showT('Copied')}}><i className="fa-regular fa-copy"></i> Copy</button>
                        <button className="btn-sm suc" onClick={()=>addGenR(r.acro,r.map.map(m=>m.word).join(' '))}><i className="fa-solid fa-plus"></i> Add to Results</button>
                        <button className="btn-sm" style={{background:'var(--green3)',color:'var(--green)',borderColor:'var(--green4)'}} onClick={()=>openAddToKBModal(r.acro,r.map.map(m=>m.word).join(' '))}><i className="fa-solid fa-database"></i> Add to KB</button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* KB TAB */}
          {activeTab==='kb'&&(
            <div className="card">
              <div className="ch"><div className="chi g"><i className="fa-solid fa-database"></i></div>
              <div><div className="cht">Knowledge Base</div><div className="chs">Browse, manage categories, move or re-assign entries</div></div></div>
              <div className="cb">
                <div className="kbst">
                  <span className="kbstag">Total: <span>{allKB().length}</span></span>
                  {kbStats.map(([c,n])=><span key={c} className="kbstag">{c}: <span>{n}</span></span>)}
                </div>
                <div style={{display:'flex',gap:6,marginBottom:'.65rem',flexWrap:'wrap'}}>
                  <button className="btn-sm suc" onClick={addKBAll}><i className="fa-solid fa-plus"></i> Add Filtered to Results</button>
                  <button className="btn-sm" style={{background:'var(--amber3)',color:'var(--amber)',borderColor:'var(--amber4)'}} onClick={()=>{setNewCatName('');setModalAddCat(true)}}><i className="fa-solid fa-folder-plus"></i> New Category</button>
                  <button className="btn-sm" style={{background:'var(--violet3)',color:'var(--violet)',borderColor:'var(--violet4)'}} onClick={()=>{setRenameCatFrom(allCats()[0]||'');setRenameCatTo('');setModalRenameCat(true)}}><i className="fa-solid fa-pen"></i> Rename Category</button>
                  <button className="btn-sm" onClick={()=>setKbSearch('')}><i className="fa-solid fa-xmark"></i> Clear Search</button>
                </div>
                <input className="kbinp" placeholder="Search acronym or full form…" value={kbSearch} onChange={e=>setKbSearch(e.target.value)} />
                <div className="fcs" style={{marginBottom:'.7rem',flexWrap:'wrap',display:'flex',gap:4}}>
                  {['all',...allCats()].map(c=>(
                    <button key={c} className={`fc${kbCF===c?' active':''}`} onClick={()=>setKbCF(c)}>{c==='all'?'All':c}</button>
                  ))}
                </div>
                <div className="kbgrid">
                  {kbFiltered.map(([a,f,c],idx)=>{
                    const q=kbSearch.toLowerCase()
                    const hl=(s:string)=>q?s.replace(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),m=>`<mark>${m}</mark>`):s
                    return(
                      <div key={idx} className="kbrow" onClick={()=>addKB1(a,f,c)} title="Click to add to results">
                        <span className="kba" dangerouslySetInnerHTML={{__html:hl(a)}}></span>
                        <span className="kbf" dangerouslySetInnerHTML={{__html:hl(f)}}></span>
                        <span className="kbc" style={{paddingRight:56}}>{c}</span>
                        <button className="kb-mv" title="Move to another category" onClick={e=>{e.stopPropagation();setModalMoveWord({a,f,c});setMvWordCat(allCats().find(x=>x!==c)||'');setMvWordNewCat('')}}><i className="fa-solid fa-arrows-turn-right"></i></button>
                        <button className="kb-del" title="Remove from KB" onClick={e=>{e.stopPropagation();removeFromKB(a,c)}}><i className="fa-solid fa-xmark"></i></button>
                      </div>
                    )
                  })}
                  {kbFiltered.length===0&&<div style={{padding:'1.5rem',textAlign:'center',color:'var(--ink4)',fontSize:'.78rem'}}>No matches found</div>}
                  {allKB().length>300&&!kbSearch&&kbCF==='all'&&<div style={{padding:'.6rem',textAlign:'center',color:'var(--ink4)',fontSize:'.63rem'}}>Showing first 300 — search to filter</div>}
                </div>
              </div>
            </div>
          )}

          {/* SMART SUGGEST TAB */}
          {activeTab==='suggest'&&(
            <div className="card">
              <div className="ch"><div className="chi v"><i className="fa-solid fa-lightbulb"></i></div>
              <div><div className="cht">Smart Suggest</div><div className="chs">Find nearest matches from KB + online trends for any word or acronym</div></div></div>
              <div className="cb">
                <div className="slbl"><i className="fa-solid fa-magnifying-glass"></i> Enter a word or acronym to look up</div>
                <div style={{display:'flex',gap:6,marginBottom:'.7rem'}}>
                  <input className="kbinp" placeholder="e.g. ISRO or Indian Space…" value={ssInput} onChange={e=>setSsInput(e.target.value)}
                    onKeyDown={e=>{if(e.key==='Enter')runSmartSuggest(false)}} style={{marginBottom:0,flex:1}} />
                  <button className="btn-sm suc" onClick={()=>runSmartSuggest(false)} style={{flexShrink:0,padding:'0 14px'}} disabled={ssLoading}><i className="fa-solid fa-database"></i> KB Search</button>
                  <button className="btn-sm" style={{background:'var(--violet3)',color:'var(--violet)',borderColor:'var(--violet4)',flexShrink:0,padding:'0 14px'}} onClick={()=>runSmartSuggest(true)} disabled={ssLoading}><i className="fa-solid fa-globe"></i> Online + AI</button>
                </div>
                <div style={{display:'flex',gap:5,flexWrap:'wrap',marginBottom:'.8rem'}}>
                  <span className="badge"><i className="fa-solid fa-circle-info" style={{color:'var(--blue2)'}}></i> KB Search = instant offline match</span>
                  <span className="badge"><i className="fa-solid fa-globe" style={{color:'var(--violet)'}}></i> Online + AI = uses Claude API for trend analysis</span>
                </div>
                {ssLoading&&!ssResults?<div style={{textAlign:'center',padding:'1.5rem',color:'var(--ink4)'}}><i className="fa-solid fa-circle-notch fa-spin" style={{fontSize:'1.4rem',display:'block',marginBottom:'.5rem',color:'var(--blue2)'}}></i>Searching…</div>
                  :ssResults?<div dangerouslySetInnerHTML={{__html:ssResults}} onClick={e=>{const t=e.target as HTMLElement;if(t.classList.contains('ss-add-ref')){addKB1(t.dataset.a||'',t.dataset.f||'',t.dataset.c||'')}}}></div>
                  :<div style={{textAlign:'center',padding:'2rem',color:'var(--ink4)',fontSize:'.8rem'}}><i className="fa-solid fa-lightbulb" style={{fontSize:'2rem',display:'block',marginBottom:'.6rem',color:'var(--line2)'}}></i>Enter a word above and click KB Search or Online + AI</div>}
              </div>
            </div>
          )}

          {/* IMPORT TAB */}
          {activeTab==='import'&&(
            <div className="card">
              <div className="ch"><div className="chi t"><i className="fa-solid fa-file-import"></i></div>
              <div><div className="cht">Import Custom Acronym Lists</div><div className="chs">Load TXT or CSV files into KB and results — fully offline</div></div></div>
              <div className="cb">
                <div className="badgerow">
                  {['TXT: ACRONYM  Full Form (per line)','CSV: acronym,full_form,category','TXT: ACRONYM : Full Form','TXT: ACRONYM – Full Form'].map(b=>(
                    <span key={b} className="badge"><i className="fa-solid fa-check" style={{color:'var(--green)'}}></i> {b}</span>
                  ))}
                </div>
                <div className={`iz${importDragOver?' ov':''}`}
                  onClick={()=>importFileRef.current?.click()}
                  onDragOver={e=>{e.preventDefault();setImportDragOver(true)}}
                  onDragLeave={()=>setImportDragOver(false)}
                  onDrop={e=>{e.preventDefault();setImportDragOver(false);hImp([...e.dataTransfer.files])}}>
                  <input ref={importFileRef} type="file" accept=".txt,.csv" multiple style={{display:'none'}} onChange={e=>hImp([...e.target.files!])} />
                  <div className="uz-ico" style={{width:38,height:38,fontSize:16}}><i className="fa-solid fa-file-import"></i></div>
                  <div className="iz-t">Drop TXT / CSV files here</div>
                  <div className="iz-s">or click to browse — bulk import your acronym lists</div>
                </div>
                {iPnd.length>0&&(
                  <>
                    <div className="ipv" style={{display:'block'}}>
                      {iPnd.map(({acronym,full,dup},i)=>(
                        <div key={i} className="ipr">
                          <span className="ipa">{acronym}</span>
                          <span className="ipf">{full}</span>
                          {dup&&<span className="ipdup">In KB</span>}
                        </div>
                      ))}
                    </div>
                    <div style={{display:'flex',marginTop:'.65rem',gap:6,flexWrap:'wrap'}}>
                      <button className="btn-sm suc" onClick={accImp}><i className="fa-solid fa-check"></i> Add to KB + Results</button>
                      <button className="btn-sm" onClick={()=>setIPnd([])}><i className="fa-solid fa-xmark"></i> Discard</button>
                    </div>
                  </>
                )}
                <div className="dv"><span>Manual Single Add</span></div>
                <div className="slbl"><i className="fa-solid fa-pen"></i> Add one acronym manually</div>
                <div style={{display:'flex',gap:6,flexWrap:'wrap',marginBottom:6}}>
                  <input className="kbinp" placeholder="ACRONYM" value={mA} onChange={e=>setMA(e.target.value)} style={{flex:'0 0 125px',marginBottom:0}} />
                  <input className="kbinp" placeholder="Full Form…" value={mF} onChange={e=>setMF(e.target.value)} style={{flex:1,marginBottom:0}} />
                  <input className="kbinp" placeholder="Category" value={mC} onChange={e=>setMC(e.target.value)} style={{flex:'0 0 105px',marginBottom:0}} />
                </div>
                <button className="btn-sm suc" onClick={addMan}><i className="fa-solid fa-plus"></i> Add to KB &amp; Results</button>
              </div>
            </div>
          )}

          {/* DOWNLOAD TAB */}
          {activeTab==='download'&&(
            <div className="card">
              <div className="ch"><div className="chi o"><i className="fa-solid fa-download"></i></div>
              <div><div className="cht">Download Knowledge Base</div><div className="chs">Export entire KB, selected categories, or selected words</div></div></div>
              <div className="cb">
                <div className="slbl"><i className="fa-solid fa-layer-group"></i> What to download</div>
                <div className="dl-opts">
                  {[['all','fa-database','var(--blue2)','Entire Knowledge Base','All built-in + user-added entries'],
                    ['cat','fa-folder','var(--amber)','By Category','Pick one or more categories'],
                    ['results','fa-table-list','var(--green)','Current Results','Export your extracted/generated results'],
                    ['saved','fa-bookmark','var(--violet)','Saved Acronyms','Your bookmarked entries only']].map(([opt,ic,col,t,s])=>(
                    <div key={opt} className={`dl-opt${dlSelOpt===opt?' sel':''}`} onClick={()=>setDlSelOpt(opt)}>
                      <div className="dl-opt-t"><i className={`fa-solid ${ic}`} style={{color:col}}></i> {t}</div>
                      <div className="dl-opt-s">{s}</div>
                    </div>
                  ))}
                </div>
                {dlSelOpt==='cat'&&(
                  <div style={{marginBottom:'.7rem'}}>
                    <div className="slbl"><i className="fa-solid fa-tags"></i> Select categories</div>
                    <div style={{display:'flex',flexWrap:'wrap',gap:5,marginBottom:'.5rem'}}>
                      {allCats().map(c=>(
                        <button key={c} className={`fc${dlSelCats.has(c)?' active':''}`} onClick={()=>setDlSelCats(prev=>{const n=new Set(prev);n.has(c)?n.delete(c):n.add(c);return n})}>{c}</button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="slbl" style={{marginTop:'.5rem'}}><i className="fa-solid fa-file-export"></i> Export format</div>
                <div style={{display:'flex',gap:6,flexWrap:'wrap',marginBottom:'.9rem'}}>
                  {[['csv','fa-file-csv','CSV'],['xlsx','fa-file-excel','Excel'],['json','fa-code','JSON'],['txt','fa-file-lines','TXT']].map(([fmt,ic,lb])=>(
                    <button key={fmt} className="btn-exp" onClick={()=>runDl(fmt)}><i className={`fa-solid ${ic}`}></i> {lb}</button>
                  ))}
                </div>
                <div style={{fontSize:'.72rem',color:'var(--ink4)',padding:'.6rem .8rem',background:'var(--surface2)',borderRadius:'var(--r)',border:'1px solid var(--line)'}}>
                  <i className="fa-solid fa-circle-info" style={{color:'var(--blue2)'}}></i>{' '}
                  {dlSelOpt==='all'?'Entire KB selected':dlSelOpt==='cat'?dlSelCats.size?'Categories: '+[...dlSelCats].join(', '):'Select categories above':dlSelOpt==='results'?'Current extracted results':'Saved bookmarks'}{' '}— <strong>{dlCount}</strong> entries will be exported.
                </div>
              </div>
            </div>
          )}

          {/* SAVED TAB */}
          {activeTab==='saved'&&(
            <div className="card">
              <div className="ch"><div className="chi a"><i className="fa-solid fa-bookmark"></i></div>
              <div><div className="cht">Saved Acronyms</div><div className="chs">Your bookmarked results — export anytime</div></div></div>
              <div className="cb">
                <div style={{display:'flex',gap:6,marginBottom:'.8rem'}}>
                  <button className="btn-exp" onClick={()=>eCSV(SV.map(s=>({...s})),'saved')}><i className="fa-solid fa-file-csv"></i> Export Saved</button>
                  <button className="btn-sm dan" onClick={clrSv}><i className="fa-solid fa-trash"></i> Clear All</button>
                </div>
                {SV.length===0?(
                  <div className="svempty"><i className="fa-regular fa-bookmark"></i>
                  <p>No saved acronyms yet.<br/>Hit the <strong style={{color:'var(--ink)'}}>bookmark icon</strong> on any result.</p></div>
                ):(
                  <div className="svgrid">
                    {SV.map((s,i)=>(
                      <div key={i} className="svc">
                        <div className="sva">{s.acronym}</div>
                        <div style={{flex:1}}>
                          <div className="svf">{s.full}</div>
                          <div style={{fontSize:'.59rem',color:'var(--ink4)',marginTop:2}}>{s.category} · {s.source} · {s.ts}</div>
                        </div>
                        <div style={{display:'flex',gap:4}}>
                          <button className="btn-icon" onClick={()=>{navigator.clipboard.writeText(s.acronym+'\t'+s.full);showT('Copied')}}><i className="fa-regular fa-copy"></i></button>
                          <button className="btn-icon" onClick={()=>openAddToKBModal(s.acronym,s.full)}><i className="fa-solid fa-database" style={{fontSize:10}}></i></button>
                          <button className="btn-icon" style={{color:'var(--rose)'}} onClick={()=>setSV(prev=>prev.filter((_,idx)=>idx!==i))}><i className="fa-solid fa-trash-can" style={{fontSize:10}}></i></button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* FOOTER */}
      <footer className="footer">
        <div className="footer-inner">
          <div className="footer-brand"><span>AGLIS</span> · DocScan</div>
          <div className="footer-meta">
            <span className="footer-pill"><i className="fa-solid fa-circle-nodes"></i> 100% Offline</span>
            <span>Samagra Shiksha · NEP 2020 · NIPUN Bharat</span>
            <span>v5.0 · {allKB().length}+ entries</span>
          </div>
        </div>
      </footer>

      {/* TOAST */}
      <div className={`toast${toast.show?' show':''}`}>
        <i className={`fa-solid ${toast.type==='w'?'fa-triangle-exclamation':toast.type==='e'?'fa-circle-xmark':'fa-circle-check'}`}></i>
        {toast.msg}
      </div>

      {/* MODAL: Add to KB */}
      {modalAddKB&&(
        <div className="modal-bg open" onClick={e=>{if(e.target===e.currentTarget)setModalAddKB(null)}}>
          <div className="modal">
            <div className="mhd"><div className="mhd-t"><i className="fa-solid fa-database" style={{color:'var(--green)'}}></i> Add to Knowledge Base</div>
            <button className="btn-icon" onClick={()=>setModalAddKB(null)}><i className="fa-solid fa-xmark"></i></button></div>
            <div className="mbd">
              <p style={{fontSize:'.78rem',color:'var(--ink3)',marginBottom:'.9rem'}}>Select a category for <strong style={{color:'var(--blue2)',fontFamily:"'JetBrains Mono',monospace"}}>{modalAddKB.a}</strong></p>
              <div className="mft">
                <label>Category</label>
                <select value={mkbCat} onChange={e=>setMkbCat(e.target.value)}>{allCats().map(c=><option key={c} value={c}>{c}</option>)}</select>
                <label style={{marginTop:'.4rem'}}>Or create new category</label>
                <input placeholder="Type new category name…" value={mkbNewCat} onChange={e=>setMkbNewCat(e.target.value)} />
              </div>
            </div>
            <div className="mactions">
              <button className="btn-sm" onClick={()=>setModalAddKB(null)}>Cancel</button>
              <button className="btn-sm suc" onClick={confirmAddToKB}><i className="fa-solid fa-check"></i> Add to KB</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Add Category */}
      {modalAddCat&&(
        <div className="modal-bg open" onClick={e=>{if(e.target===e.currentTarget)setModalAddCat(false)}}>
          <div className="modal">
            <div className="mhd"><div className="mhd-t"><i className="fa-solid fa-folder-plus" style={{color:'var(--amber)'}}></i> Add New Category</div>
            <button className="btn-icon" onClick={()=>setModalAddCat(false)}><i className="fa-solid fa-xmark"></i></button></div>
            <div className="mbd"><div className="mft"><label>New Category Name</label>
              <input placeholder="e.g. Legal, Finance, Agriculture…" value={newCatName} onChange={e=>setNewCatName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')confirmAddCat()}} /></div></div>
            <div className="mactions">
              <button className="btn-sm" onClick={()=>setModalAddCat(false)}>Cancel</button>
              <button className="btn-sm suc" onClick={confirmAddCat}><i className="fa-solid fa-plus"></i> Create Category</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Rename Category */}
      {modalRenameCat&&(
        <div className="modal-bg open" onClick={e=>{if(e.target===e.currentTarget)setModalRenameCat(false)}}>
          <div className="modal">
            <div className="mhd"><div className="mhd-t"><i className="fa-solid fa-pen" style={{color:'var(--violet)'}}></i> Rename Category</div>
            <button className="btn-icon" onClick={()=>setModalRenameCat(false)}><i className="fa-solid fa-xmark"></i></button></div>
            <div className="mbd"><div className="mft">
              <label>Select Category to Rename</label>
              <select value={renameCatFrom} onChange={e=>setRenameCatFrom(e.target.value)}>{allCats().map(c=><option key={c} value={c}>{c}</option>)}</select>
              <label style={{marginTop:'.4rem'}}>New Name</label>
              <input placeholder="Enter new category name…" value={renameCatTo} onChange={e=>setRenameCatTo(e.target.value)} />
            </div></div>
            <div className="mactions">
              <button className="btn-sm" onClick={()=>setModalRenameCat(false)}>Cancel</button>
              <button className="btn-sm suc" onClick={confirmRenameCat}><i className="fa-solid fa-check"></i> Rename</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Move Word */}
      {modalMoveWord&&(
        <div className="modal-bg open" onClick={e=>{if(e.target===e.currentTarget)setModalMoveWord(null)}}>
          <div className="modal">
            <div className="mhd"><div className="mhd-t"><i className="fa-solid fa-arrows-turn-right" style={{color:'var(--teal)'}}></i> Move to Category</div>
            <button className="btn-icon" onClick={()=>setModalMoveWord(null)}><i className="fa-solid fa-xmark"></i></button></div>
            <div className="mbd">
              <p style={{fontSize:'.78rem',color:'var(--ink3)',marginBottom:'.9rem'}}>Moving <strong style={{color:'var(--blue2)',fontFamily:"'JetBrains Mono',monospace"}}>{modalMoveWord.a}</strong></p>
              <div className="mft">
                <label>Move to Category</label>
                <select value={mvWordCat} onChange={e=>setMvWordCat(e.target.value)}>{allCats().filter(x=>x!==modalMoveWord.c).map(c=><option key={c} value={c}>{c}</option>)}</select>
                <label style={{marginTop:'.4rem'}}>Or create new category</label>
                <input placeholder="Type new category name…" value={mvWordNewCat} onChange={e=>setMvWordNewCat(e.target.value)} />
              </div>
            </div>
            <div className="mactions">
              <button className="btn-sm" onClick={()=>setModalMoveWord(null)}>Cancel</button>
              <button className="btn-sm suc" onClick={confirmMoveWord}><i className="fa-solid fa-check"></i> Move</button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .badgerow{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:.8rem}
        .badge{font-size:.62rem;font-weight:600;padding:3px 8px;border-radius:5px;background:var(--surface2);border:1px solid var(--line);color:var(--ink3);display:flex;align-items:center;gap:4px}
        .dv{display:flex;align-items:center;gap:8px;margin:.8rem 0 .55rem;font-size:.63rem;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--ink4)}
        .dv::before,.dv::after{content:'';flex:1;height:1px;background:var(--line)}
        .hero-stat{display:flex;flex-direction:column}
        .svcard{display:flex;align-items:center;gap:8px;padding:9px 12px;border-radius:var(--r);border:1px solid var(--line);background:var(--surface);animation:fup .2s ease both}
        .svl{flex:1}.svm{font-size:.59rem;color:var(--ink4);margin-top:2px}
        .svact{display:flex;gap:4px}
        .ss-add-ref{margin-left:6px;flex-shrink:0;font-size:.6rem;border:1px solid var(--green4);background:var(--green3);color:var(--green);border-radius:4px;padding:2px 7px;cursor:pointer;display:inline-block}
        .ss-add-ref:hover{background:var(--green4)}
        @keyframes fup{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
      `}</style>
    </>
  )
}
