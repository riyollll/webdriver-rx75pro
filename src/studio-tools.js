import { useState, useEffect, useRef } from 'preact/hooks';
import { RxI18n } from './i18n.js';
import { RX_KEYS } from './keyboard-keys.js';
import { validLayer, decodeLayer, prepareLayer, slotForCode } from './keymap-workspace.js';
const { h } = RxI18n;

 
 const schema='rx-web-studio/2',storage='rx-studio-workspace-v2';
 const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
 const clone=x=>JSON.parse(JSON.stringify(x));
 const defaultLight={id:3,brightness:4,speed:2,cycle:true,color:'#ff4b00'};
 const keyCodes=['Escape','Tab','CapsLock','Space','Enter','Backspace','Delete','Insert','Home','End',
  'PageUp','PageDown','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight',
  'ControlLeft','ControlRight','AltLeft','AltRight','MetaLeft','MetaRight','Fn',
  ...Array.from({length:26},(_,i)=>'Key'+String.fromCharCode(65+i)),
  ...Array.from({length:10},(_,i)=>'Digit'+i),...Array.from({length:12},(_,i)=>'F'+(i+1)),
  'Backquote','Minus','Equal','BracketLeft','BracketRight','Backslash','Semicolon','Quote','Comma','Period','Slash',
  'MediaPlayPause','MediaTrackNext','MediaTrackPrevious','AudioVolumeUp','AudioVolumeDown','AudioVolumeMute',
  'MouseLeft','MouseRight','MouseMiddle','MouseForward','MouseBack','MouseDoubleClick','WheelUp','WheelDown',
  'ScreenBrightnessUp','ScreenBrightnessDown','SystemSleep','Disable'];
 const commands={close:'Tutup jendela',lock:'Kunci komputer',run:'Jalankan',desktop:'Tampilkan desktop',
  zoomIn:'Perbesar',zoomOut:'Perkecil',taskManager:'Task Manager',undo:'Urungkan',save:'Simpan',
  winLock:'Kunci Win',keyboardLock:'Kunci keyboard'};
 const modifiers=['ControlLeft','ControlRight','ShiftLeft','ShiftRight','AltLeft','AltRight','MetaLeft','MetaRight'];
 const validAction=v=>codes.has(v)||typeof v==='string'&&(
  v.startsWith('macro:')||v.startsWith('command:')&&Object.hasOwn(commands,v.slice(8))||
  v.startsWith('combo:')&&v.slice(6).split('+').length>=2&&v.slice(6).split('+').every(k=>codes.has(k)));
 const codes=new Set(keyCodes),validColor=c=>typeof c==='string'&&/^#[\da-f]{6}$/i.test(c);
 const friendly=k=>({Escape:'Esc',ArrowUp:'Panah atas',ArrowDown:'Panah bawah',ArrowLeft:'Panah kiri',
  ArrowRight:'Panah kanan',ShiftLeft:'Shift kiri',ShiftRight:'Shift kanan',ControlLeft:'Ctrl kiri',
  ControlRight:'Ctrl kanan',AltLeft:'Alt kiri',AltRight:'Alt kanan',Disable:'Nonaktifkan tombol'}[k]||
  k.replace(/^Key(?=[A-Z]$)/,'').replace(/^Digit(?=\d$)/,''));
 function describeAction(value,profile){
  if(!value||value==='default')return '';
  if(value.startsWith('macro:'))return profile.macros.find(m=>m.id===value.slice(6))?.name||'Macro';
  if(value.startsWith('combo:'))return value.slice(6).split('+').map(friendly).join(' + ');
  if(value.startsWith('command:'))return commands[value.slice(8)]||value;
  return friendly(value);
 }
 const validLight=c=>c&&([0,...Array.from({length:18},(_,i)=>i+1),101,102,103,104,
  ...Array.from({length:10},(_,i)=>201+i)].includes(c.id))&&
  [c.brightness,c.speed].every(n=>Number.isInteger(n)&&n>=0&&n<=4)&&typeof c.cycle==='boolean'&&validColor(c.color);
 function cleanLight(c){
  if(!validLight(c))return {...defaultLight};
  const keyColors={};for(const [k,v] of Object.entries(c.keyColors||{}))
   if(/^\d+$/.test(k)&&+k<126&&validColor(v))keyColors[k]=v;
  return {...c,keyColors,direction:['right','left','up','down'].includes(c.direction)?c.direction:'right'};
 }
 function makeProfile(name='Profil 1'){
  return {id:uid(),name,lighting:{...defaultLight},layers:[{},{},{}],layerBackups:[null,null,null],macros:[],macroFolders:[],groups:[],
   power:{sleep:180,debounce:2,winLock:false},keyColors:{}};
 }
 function cleanProfile(p){
  if(!p||typeof p!=='object')throw Error('Profil tidak valid');
  const out=makeProfile(String(p.name||'Profil').slice(0,60));out.id=String(p.id||uid()).slice(0,80);
  out.lighting=cleanLight(p.lighting);
  out.macroFolders=[...new Set((Array.isArray(p.macroFolders)?p.macroFolders:[]).filter(x=>typeof x==='string'&&x.trim())
   .map(x=>x.trim().slice(0,60)))].slice(0,100);
  out.macros=(Array.isArray(p.macros)?p.macros:[]).slice(0,100).filter(m=>m&&typeof m.id==='string').map(m=>({
   id:m.id.slice(0,80),name:String(m.name||'Macro').slice(0,60),folder:String(m.folder||'').slice(0,60),
   repeat:['count','release','any'].includes(m.repeat)?m.repeat:'count',cycles:Math.max(1,Math.min(99,Math.floor(+m.cycles||1))),
   events:(Array.isArray(m.events)?m.events:[]).slice(0,512).filter(e=>e&&
    (codes.has(e.code)&&['down','up'].includes(e.action)||e.action==='move'))
    .map(e=>({code:e.action==='move'?'MouseMove':e.code,action:e.action,
     ...(e.action==='move'?{x:Math.max(-32767,Math.min(32767,Math.trunc(+e.x||0))),y:Math.max(-32767,Math.min(32767,Math.trunc(+e.y||0)))}:{}),
     delay:Math.max(0,Math.min(60000,Math.floor(+e.delay||0)))}))
  }));
  out.macroFolders=[...new Set([...out.macroFolders,...out.macros.map(m=>m.folder).filter(Boolean)])].slice(0,100);
  const macroIds=new Set(out.macros.map(m=>m.id));
  out.layers=[0,1,2].map(i=>{
   const layer={};for(const [k,v] of Object.entries(p.layers?.[i]||{}))
    if(/^\d+$/.test(k)&&+k<126&&validAction(v)&&(!v.startsWith('macro:')||macroIds.has(v.slice(6))))layer[k]=v;
   return layer;
  });
  out.layerBackups=[0,1,2].map(i=>validLayer(p.layerBackups?.[i])?[...p.layerBackups[i]]:null);
  out.groups=(Array.isArray(p.groups)?p.groups:[]).slice(0,50).filter(g=>g&&validColor(g.color)).map(g=>({
   name:String(g.name||'Grup').slice(0,60),color:g.color,
   slots:[...new Set((Array.isArray(g.slots)?g.slots:[]).filter(n=>Number.isInteger(n)&&n>=0&&n<126))]
  }));
  out.power={sleep:[0,60,90,120,180,240,300,600,900,1200].includes(p.power?.sleep)?p.power.sleep:180,
   debounce:Math.max(0,Math.min(4,Math.floor(+p.power?.debounce||0))),winLock:!!p.power?.winLock};
  out.keyColors=cleanLight({...defaultLight,keyColors:p.keyColors}).keyColors;
  return out;
 }
 function initial(){const p=makeProfile();return {schema,profiles:[p],active:p.id,games:[null,null,null,null,null]}}
 function cleanWorkspace(w){
  if(w?.schema!==schema||!Array.isArray(w.profiles)||!w.profiles.length)throw Error('Format profil tidak cocok');
  const profiles=w.profiles.slice(0,100).map(cleanProfile);
  if(new Set(profiles.map(p=>p.id)).size!==profiles.length)throw Error('ID profil ganda');
  const ids=new Set(profiles.map(p=>p.id));
  return {schema,profiles,active:ids.has(w.active)?w.active:profiles[0].id,
   games:Array.from({length:5},(_,i)=>ids.has(w.games?.[i])?w.games[i]:null)};
 }
 function useWorkspace(){
  const [data,setData]=useState(()=>{try{return cleanWorkspace(JSON.parse(localStorage.getItem(storage)))}catch{return initial()}});
  useEffect(()=>{try{localStorage.setItem(storage,JSON.stringify(data))}catch{}},[data]);
  const active=data.profiles.find(p=>p.id===data.active)||data.profiles[0];
  const patch=fn=>setData(d=>({...d,profiles:d.profiles.map(p=>p.id===d.active?fn(clone(p)):p)}));
  return {data,setData,active,patch};
 }
 function download(obj,name){
  const url=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const btn=(s,f,props={})=>h('button',{type:'button',onClick:f,...props},s);
 const select=(value,fn,items,props={})=>h('select',{value,onChange:e=>fn(e.currentTarget.value),...props},
  items.map(([v,label])=>h('option',{key:v,value:v},label)));
 const note=s=>h('p',{class:'notice'},s);
 function Tools({section,ws,config,onLight,selected:slot,onSelected:setSlot,paintSlots,onPaintSlots,
  onReadKeys,onExportKeys,keyRead,readingKeys,onReadColors,onSaveColors,onReadPower,onSavePower,deviceInfo,connected,onLayerChange,onApplyLighting}){
  const {data,setData,active:p,patch}=ws;
  const [layer,setLayer]=useState(0),[action,setAction]=useState('default');
  const [combo,setCombo]=useState(false),[mods,setMods]=useState([]),[comboKey,setComboKey]=useState('KeyA');
  const [testHistory,setTestHistory]=useState([]);
  const [actionFilter,setActionFilter]=useState('');
  const [label,setLabel]=useState(''),[error,setError]=useState(''),[macroId,setMacroId]=useState('');
  const [folder,setFolder]=useState(''),[folderName,setFolderName]=useState('');
  const [recording,setRecording]=useState(false);
  const [playing,setPlaying]=useState(false),[step,setStep]=useState('');
  const [playState,setPlayState]=useState(null);
  const [paintColor,setPaintColor]=useState('#ff5017'),[groupName,setGroupName]=useState('');
  const last=useRef(0),pointer=useRef(null),file=useRef(null),macroFile=useRef(null),layerFile=useRef(null),timer=useRef(null);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  useEffect(()=>{setRecording(false);setError('')},[section]);
  useEffect(()=>{
   const value=p.layers[layer]?.[slot]||'default';
   if(value.startsWith('combo:')){
    const keys=value.slice(6).split('+');setCombo(true);setMods(keys.filter(k=>modifiers.includes(k)));
    setComboKey(keys.find(k=>!modifiers.includes(k))||'KeyA');setAction('default');
   }else{setCombo(false);setAction(value)}
   setActionFilter('');
  },[slot,layer,p.id]);
  const change=(field,value)=>patch(p=>({...p,[field]:value}));
  const chooseProfile=id=>{
   const next=data.profiles.find(p=>p.id===id);if(!next)return;
   setData(d=>({...d,active:id}));onLight(clone(next.lighting));setSlot(null);setMacroId('');
  };
  function addProfile(){
   const name=label.trim();if(!name)return;
   if(data.profiles.length>=100){setError('Batas profil lokal tercapai.');return}
   const next=clone(p);next.id=uid();next.name=name.slice(0,60);next.lighting=cleanLight(config);
   setData(d=>({...d,profiles:[...d.profiles,next],active:next.id}));setLabel('');
  }
  function removeProfile(){
   if(data.profiles.length<2||!confirm('Hapus profil lokal ini?'))return;
   const remaining=data.profiles.filter(x=>x.id!==p.id),next=remaining[0];
   setData(d=>({...d,profiles:remaining,active:next.id,games:d.games.map(x=>x===p.id?null:x)}));
   onLight(clone(next.lighting));
  }
  async function importFile(e){
   const f=e.currentTarget.files?.[0];if(!f)return;
   try{
    if(f.size>2000000)throw Error('Berkas terlalu besar');
    const raw=JSON.parse(await f.text());
    if(raw.schema===schema&&Array.isArray(raw.profiles)){
     const imported=cleanWorkspace(raw);
     if(data.profiles.length+imported.profiles.length>100)throw Error('Batas 100 profil lokal akan terlampaui.');
     const fresh=imported.profiles.map(x=>({...x,id:uid()}));
     const idMap=new Map(imported.profiles.map((x,i)=>[x.id,fresh[i].id]));
     setData(d=>({...d,profiles:[...d.profiles,...fresh],active:idMap.get(imported.active),
      games:imported.games.map(id=>idMap.get(id)||null)}));
     onLight(clone(fresh.find(x=>x.id===idMap.get(imported.active)).lighting));
    }else if(raw.schema===schema&&raw.profile){
     if(data.profiles.length>=100)throw Error('Batas 100 profil lokal tercapai.');
     const q=cleanProfile(raw.profile);q.id=uid();
     setData(d=>({...d,profiles:[...d.profiles,q],active:q.id}));onLight(clone(q.lighting));
    }else throw Error('Format JSON tidak cocok');
    setError('');
   }catch(e){setError(e.message)}finally{if(file.current)file.current.value=''}
  }
  function assign(){
   if(slot===null)return;
   const value=combo&&mods.length?'combo:'+ [...mods,comboKey].join('+'):action;
   patch(q=>{if(value==='default')delete q.layers[layer][slot];else q.layers[layer][slot]=value;return q});
  }
  function loadLayer(raw){
   if(!validLayer(raw)){setError('Format layer belum dikenal.');return}
   if(Object.keys(p.layers[layer]).length&&!confirm('Ganti edit layer lokal dengan cadangan ini?'))return;
   const {actions,unknown}=decodeLayer(raw,RX_KEYS.map(k=>k.slot));
   patch(q=>{q.layers[layer]=actions;q.layerBackups??=[null,null,null];q.layerBackups[layer]=[...raw];return q});
   setError(unknown?unknown+' tombol belum dikenali. Byte aslinya tetap disimpan.':'Layer dimuat ke profil lokal.');
  }
  async function importLayer(e){
   const f=e.currentTarget.files?.[0];if(!f)return;
   try{
    if(f.size>100000)throw Error('Berkas terlalu besar');
    const data=JSON.parse(await f.text());
    if(data.schema!=='rx-key-layer/1'||data.layer!==layer)throw Error('Pilih berkas untuk layer yang sedang aktif.');
    loadLayer(data.bytes);
   }catch(e){setError(e.message)}finally{if(layerFile.current)layerFile.current.value=''}
  }
  function exportLayerDraft(){
   try{
    const {bytes,unsupported}=prepareLayer(p.layerBackups?.[layer],p.layers[layer]);
    if(unsupported.length)throw Error('Ada fungsi yang belum dapat dikonversi pada slot '+unsupported.join(', ')+'.');
    download({schema:'rx-key-layer/1',layer,bytes},'rx-layer-'+layer+'-draft.json');
    setError('Layer kerja diekspor sebagai JSON.');
   }catch(e){setError(e.message)}
  }
  function addMacro(){
   const name=label.trim();if(!name)return;
   if(p.macros.length>=100){setError('Batas macro lokal tercapai.');return}
   stopPreview();setRecording(false);last.current=0;
   const m={id:uid(),name:name.slice(0,60),folder,repeat:'count',cycles:1,events:[]};
   patch(q=>{q.macros.push(m);return q});setMacroId(m.id);setLabel('');
  }
  async function importMacro(e){
   const f=e.currentTarget.files?.[0];if(!f)return;
   try{
    if(p.macros.length>=100)throw Error('Batas macro lokal tercapai.');
    if(f.size>2000000)throw Error('Berkas terlalu besar');
    const raw=JSON.parse(await f.text());if(raw.schema!=='rx-macro/1'||!raw.macro)throw Error('Format macro tidak cocok');
    const id=uid(),m=cleanProfile({macros:[{...raw.macro,id,folder}]}).macros[0];
    patch(q=>{q.macros.push(m);return q});stopPreview();setRecording(false);setMacroId(id);setError('');
   }catch(e){setError(e.message)}finally{if(macroFile.current)macroFile.current.value=''}
  }
  const macro=p.macros.find(m=>m.id===macroId);
  function createFolder(){
   const name=folderName.trim().replace(/[\\/]/g,' ').slice(0,60);if(!name)return;
   const next=folder?folder+'/'+name:name;
   if(next.length>60){setError('Nama jalur folder maksimal 60 karakter.');return}
   if((p.macroFolders||[]).includes(next)){setError('Folder sudah ada.');return}
   if((p.macroFolders||[]).length>=100){setError('Batas 100 folder lokal tercapai.');return}
   patch(q=>{q.macroFolders=[...(q.macroFolders||[]),next];return q});
   setFolder(next);setFolderName('');setMacroId('');setError('');
  }
  function removeFolder(){
   if(!folder||!confirm('Hapus folder ini? Macro dipindahkan ke folder utama.'))return;
   patch(q=>{q.macroFolders=(q.macroFolders||[]).filter(f=>f!==folder&&!f.startsWith(folder+'/'));
    q.macros.forEach(m=>{if(m.folder===folder||m.folder?.startsWith(folder+'/'))m.folder=''});return q});
   setFolder('');setMacroId('');stopPreview();setRecording(false);
  }
  function editMacro(fn){patch(q=>{const m=q.macros.find(m=>m.id===macroId);if(m)fn(m);return q})}
  function recordEvent(e,kind){
   if(!recording||!macro)return;
   if(e.code==='Escape'&&kind==='down'){setRecording(false);last.current=0;return}
   if(e.code==='Tab')return;
   e.preventDefault();e.stopPropagation();
   if(!codes.has(e.code)||e.repeat)return;
   const now=performance.now(),delay=last.current?Math.min(60000,Math.round(now-last.current)):0;last.current=now;
   editMacro(m=>{if(m.events.length<512)m.events.push({code:e.code,action:kind,delay})});
  }
  function recordPointer(e,kind){
   if(!recording||!macro)return;
   const buttons=['MouseLeft','MouseMiddle','MouseRight','MouseBack','MouseForward'];
   if(kind==='move'&&!e.buttons)return;
   const now=performance.now();if(kind==='move'&&pointer.current&&now-pointer.current.time<16)return;
   const previous=pointer.current;pointer.current={x:e.clientX,y:e.clientY,time:now};
   const code=kind==='move'?'MouseMove':buttons[e.button];if(!code)return;
   if(kind==='down'){e.currentTarget.focus();e.currentTarget.setPointerCapture?.(e.pointerId)}
   const delay=last.current?Math.min(60000,Math.round(now-last.current)):0;last.current=now;
   const event={code,action:kind,delay,...(kind==='move'?{x:Math.round(e.clientX-(previous?.x??e.clientX)),y:Math.round(e.clientY-(previous?.y??e.clientY))}:{})};
   editMacro(m=>{if(m.events.length<512)m.events.push(event)});
  }
  function stopPreview(){clearTimeout(timer.current);setPlaying(false);setStep('');setPlayState(null)}
  function previewMacro(){
   if(!macro?.events.length)return;
   if(playing){stopPreview();return}
   setRecording(false);setPlaying(true);
   const events=clone(macro.events),cycles=macro.repeat==='count'||!macro.repeat?macro.cycles:1;
   let i=0,cycle=0,x=0,y=0;const held=new Set();setPlayState(null);
   function advance(){
    if(cycle>=cycles){setPlaying(false);return}
    const ev=events[i];
    timer.current=setTimeout(()=>{
     if(ev.action==='move'){x+=ev.x||0;y+=ev.y||0}
     else if(ev.action==='down')held.add(ev.code);else held.delete(ev.code);
     setPlayState({index:i,held:[...held],x,y});
     setStep(ev.code+' · '+(ev.action==='move'?'Gerak mouse':ev.action==='down'?'Tekan':'Lepas')+' · '+(cycle+1)+'/'+cycles);
     if(++i>=events.length){i=0;cycle++}advance();
    },ev.delay);
   }
   advance();
  }
  function paint(){
   onLight(c=>({...c,id:104,keyColors:{...c.keyColors,...Object.fromEntries(paintSlots.map(k=>[k,paintColor]))}}));
  }
  if(section==='colors')return h('section',{class:'panel'},h('h2',{},'Warna per tombol'),
   note('Pilih tombol pada gambar keyboard. Warna dan grup disimpan dalam profil lokal.'),
   btn('Baca warna perangkat',onReadColors,{disabled:!connected||readingKeys}),
   h('div',{class:'actions wrap'},h('input',{type:'color','aria-label':'Warna per tombol',value:paintColor,
    onInput:e=>setPaintColor(e.currentTarget.value),onChange:e=>setPaintColor(e.currentTarget.value)}),
    btn('Warnai pilihan',paint,{disabled:!paintSlots.length}),
    btn('Pilih semua',()=>onPaintSlots(RX_KEYS.map(k=>k.slot))),btn('Kosongkan pilihan',()=>onPaintSlots([])),
    btn('Matikan pilihan',()=>onLight(c=>{
     const colors={...c.keyColors};paintSlots.forEach(k=>colors[k]='#000000');return {...c,id:104,keyColors:colors};
    }),{disabled:!paintSlots.length})),
   h('p',{},paintSlots.length+' tombol dipilih'),
   h('div',{class:'actions wrap'},h('input',{placeholder:'Nama grup',value:groupName,onInput:e=>setGroupName(e.currentTarget.value)}),
    btn('Simpan grup',()=>{if(!groupName.trim()||!paintSlots.length)return;
     if(p.groups.length>=50){setError('Batas 50 grup lokal tercapai.');return}
     patch(q=>{q.groups.push({name:groupName.trim().slice(0,60),color:paintColor,slots:[...paintSlots]});return q});setGroupName('');
    },{disabled:!paintSlots.length})),
   error&&h('p',{class:'warning'},error),
   p.groups.map((g,i)=>h('div',{class:'eventrow',key:i},g.name,
    btn('Pilih',()=>{onPaintSlots(g.slots);setPaintColor(g.color)}),
    btn('Hapus',()=>patch(q=>{q.groups.splice(i,1);return q})))),
   btn('Simpan warna ke keyboard',onSaveColors,{class:'primary',disabled:!connected||readingKeys}),
   note('Penulisan warna per tombol bersifat eksperimental pada RX75 Pro.'));
  if(section==='keys'){
   const query=actionFilter.toLowerCase();
   const options=[['default','Fungsi bawaan'],
    ...keyCodes.filter(k=>(k+' '+friendly(k)).toLowerCase().includes(query)).map(k=>[k,friendly(k)]),
    ...Object.entries(commands).filter(([k,n])=>(k+' '+n).toLowerCase().includes(query)).map(([k,n])=>['command:'+k,n]),
    ...p.macros.filter(m=>m.name.toLowerCase().includes(query)).map(m=>['macro:'+m.id,'Macro · '+m.name])];
   return h('section',{class:'panel'},
   h('h2',{},'Tombol dan layer'),note('Editor profil lokal. Pilih tombol pada gambar keyboard.'),
   h('div',{class:'actions wrap'},btn('Baca layer perangkat',()=>onReadKeys(layer),{disabled:!connected||readingKeys}),
    btn('Ekspor cadangan layer',()=>onExportKeys(layer),{disabled:!keyRead[layer]}),
    btn('Muat layer terbaca',()=>loadLayer(keyRead[layer]),{disabled:!validLayer(keyRead[layer])}),
    btn('Impor layer JSON',()=>layerFile.current?.click()),
    btn('Ekspor layer kerja',exportLayerDraft,{disabled:!validLayer(p.layerBackups?.[layer])}),
    h('input',{ref:layerFile,type:'file',accept:'.json,application/json',hidden:true,onChange:importLayer})),
   error&&h('p',{class:'notice',role:'status'},error),
   note('Konversi layer kerja mengikuti format referensi BY Tech dan belum terverifikasi pada RX75. Ekspor tidak menulis ke keyboard.'),
   h('div',{class:'actions wrap'},['Default','FN1','FN2'].map((n,i)=>btn(n,()=>{setLayer(i);onLayerChange?.(i);setSlot(null)},
    {class:i===layer?'selected':''}))),
   h('div',{class:'recordpad',tabIndex:0,role:'group','aria-label':'Uji layer lokal',onKeyDown:e=>{
    if(e.code==='Tab')return;
    const at=slotForCode(e.code,RX_KEYS);if(at===undefined)return;
    e.preventDefault();if(e.repeat)return;
    const action=p.layers[layer][at],name=RX_KEYS.find(k=>k.slot===at)?.name||e.code;
    setTestHistory(h=>[name+' → '+(describeAction(action,p)||'Fungsi bawaan'),...h].slice(0,8));
   }},'Fokus di sini untuk menguji layer lokal. Tab untuk keluar.'),
   testHistory.length>0&&h('div',{class:'mapping-list'},testHistory.map((line,i)=>h('div',{key:i},line))),
   h('p',{},slot===null?'Belum ada tombol dipilih.':'Tombol: '+(RX_KEYS.find(k=>k.slot===slot)?.name||slot)),
   slot!==null&&keyRead[layer]&&note('Byte perangkat: '+keyRead[layer].slice(slot*4,slot*4+4).map(n=>n.toString(16).padStart(2,'0')).join(' ')),
   h('div',{class:'actions wrap'},
    h('label',{class:'input-field'},'Cari fungsi tombol',h('input',{type:'search',placeholder:'Contoh: Enter, volume',
     value:actionFilter,onInput:e=>{setActionFilter(e.currentTarget.value);setAction('default')}})),
    h('label',{class:'check'},h('input',{type:'checkbox',checked:combo,onChange:e=>setCombo(e.currentTarget.checked)}),'Kombinasi tombol'),
    combo?h('div',{class:'actions wrap'},modifiers.map(m=>h('label',{class:'check',key:m},h('input',{type:'checkbox',
     checked:mods.includes(m),onChange:e=>{const checked=e.currentTarget.checked;setMods(a=>checked?[...a,m]:a.filter(x=>x!==m))}}),friendly(m))),
     select(comboKey,setComboKey,keyCodes.filter(k=>!modifiers.includes(k)).map(k=>[k,friendly(k)]))):
     h('label',{class:'input-field'},'Fungsi tombol',select(action,setAction,options)),
    btn('Terapkan ke profil',assign,{class:'primary',disabled:slot===null||combo&&!mods.length})),
   h('div',{class:'mapping-list'},Object.entries(p.layers[layer]).map(([k,v])=>
    h('div',{key:k},(RX_KEYS.find(x=>x.slot===+k)?.name||k)+' → '+(v.startsWith('macro:')?
     'Macro · '+(p.macros.find(m=>m.id===v.slice(6))?.name||'?'):v.startsWith('combo:')?
      v.slice(6).split('+').map(friendly).join(' + '):v.startsWith('command:')?commands[v.slice(8)]||v:friendly(v)),
     btn('Hapus',()=>patch(q=>{delete q.layers[layer][k];return q}))))));
  }
  if(section==='macros')return h('section',{class:'panel'},h('h2',{},'Macro'),
   note('Macro disimpan dalam profil lokal. Pengiriman macro ke keyboard belum tersedia.'),
   error&&h('p',{class:'warning'},error),
   h('div',{class:'actions wrap'},select(folder,v=>{setFolder(v);setMacroId('');stopPreview();setRecording(false)},
    [['','Folder utama'],...(p.macroFolders||[]).map(f=>[f,f])]),
    h('input',{placeholder:'Nama folder',value:folderName,onInput:e=>setFolderName(e.currentTarget.value)}),
    btn('Buat folder / subfolder',createFolder),btn('Hapus folder',removeFolder,{disabled:!folder})),
   h('div',{class:'actions wrap'},h('input',{placeholder:'Nama macro',value:label,onInput:e=>setLabel(e.currentTarget.value)}),
    btn('Buat macro',addMacro),btn('Impor macro',()=>macroFile.current?.click()),
    h('input',{ref:macroFile,type:'file',accept:'.json,application/json',hidden:true,onChange:importMacro})),
   select(macroId,id=>{stopPreview();setRecording(false);last.current=0;setMacroId(id)},
    [['','Pilih macro'],...p.macros.filter(m=>(m.folder||'')===folder).map(m=>[m.id,m.name])]),
   macro&&h('div',{class:'macro-editor'},
    btn('Ekspor macro',()=>download({schema:'rx-macro/1',macro},'rx-macro.json')),
    h('label',{},'Nama ',h('input',{value:macro.name,onInput:e=>{
     const value=e.currentTarget.value.slice(0,60);editMacro(m=>m.name=value);
    }})),
    h('label',{},'Folder ',select(macro.folder||'',v=>{editMacro(m=>m.folder=v);setFolder(v)},
     [['','Folder utama'],...(p.macroFolders||[]).map(f=>[f,f])])),
    h('label',{},'Pengulangan ',select(macro.repeat||'count',v=>editMacro(m=>m.repeat=v),
     [['count','Jumlah siklus'],['release','Sampai tombol dilepas'],['any','Sampai tombol lain ditekan']])),
    h('label',{},'Siklus ',h('input',{type:'number',min:1,max:99,value:macro.cycles,disabled:!!macro.repeat&&macro.repeat!=='count',
     onInput:e=>{const value=Math.max(1,Math.min(99,+e.currentTarget.value||1));editMacro(m=>m.cycles=value)}})),
    btn(recording?'Berhenti merekam':'Rekam tombol',()=>{stopPreview();setRecording(!recording);last.current=0}),
    btn(playing?'Hentikan pratinjau':'Pratinjau macro',previewMacro,{disabled:!macro.events.length}),
    step&&h('p',{role:'status'},step),
    playState&&h('p',{class:'notice'},'Tombol ditahan: '+(playState.held.join(', ')||'—')+' · Mouse '+playState.x+', '+playState.y),
    h('div',{class:'recordpad',tabIndex:0,onKeyDown:e=>recordEvent(e,'down'),onKeyUp:e=>recordEvent(e,'up'),
     onPointerDown:e=>recordPointer(e,'down'),onPointerUp:e=>recordPointer(e,'up'),onPointerMove:e=>recordPointer(e,'move'),
     onContextMenu:e=>{if(recording)e.preventDefault()}},
     recording?'Fokus di sini lalu tekan tombol atau gerakkan mouse sambil menekan.':'Area rekaman tombol'),
    macro.events.map((ev,i)=>h('div',{class:'eventrow '+(playState?.index===i?'selected':''),key:i},
     ev.action==='move'?['x','y'].map(axis=>h('label',{key:axis},axis,h('input',{type:'number',min:-32767,max:32767,
      value:ev[axis]||0,onInput:e=>{const n=Math.max(-32767,Math.min(32767,Math.trunc(+e.currentTarget.value||0)));editMacro(m=>m.events[i][axis]=n)}}))):
      select(ev.code,v=>editMacro(m=>m.events[i].code=v),keyCodes.map(k=>[k,k])),
     select(ev.action,v=>editMacro(m=>{const item=m.events[i];item.action=v;if(v==='move'){item.code='MouseMove';item.x=0;item.y=0}
      else if(item.code==='MouseMove')item.code='KeyA'}),[['down','Tekan'],['up','Lepas'],['move','Gerak mouse']]),
     h('input',{type:'number',min:0,max:60000,value:ev.delay,
      onInput:e=>{const value=Math.max(0,Math.min(60000,+e.currentTarget.value||0));editMacro(m=>m.events[i].delay=value)}}),
     'ms',btn('Sisipkan',()=>editMacro(m=>{if(m.events.length<512)m.events.splice(i,0,{code:'KeyA',action:'down',delay:100})})),
     btn('×',()=>editMacro(m=>m.events.splice(i,1))))),
    btn('Tambah langkah',()=>editMacro(m=>{if(m.events.length<512)m.events.push({code:'KeyA',action:'down',delay:100})})),
    btn('Hapus macro',()=>{patch(q=>{q.macros=q.macros.filter(m=>m.id!==macroId);
     q.layers=q.layers.map(l=>Object.fromEntries(Object.entries(l).filter(([,v])=>v!=='macro:'+macroId)));return q});
     setMacroId('');setRecording(false);stopPreview()})));
  if(section==='profiles')return h('section',{class:'panel'},h('h2',{},'Profil'),
   select(p.id,chooseProfile,data.profiles.map(q=>[q.id,q.name])),
   h('div',{class:'actions wrap'},h('input',{placeholder:'Nama profil',value:label,onInput:e=>setLabel(e.currentTarget.value)}),
    btn('Duplikat sebagai baru',addProfile),
    btn('Ganti nama',()=>{if(label.trim()){change('name',label.trim().slice(0,60));setLabel('')}}),
    btn('Hapus',removeProfile,{disabled:data.profiles.length<2})),
   btn('Simpan pratinjau ke profil',()=>change('lighting',cleanLight(config))),
   btn('Terapkan lampu profil ke keyboard',()=>onApplyLighting(p.lighting),
    {class:'primary',disabled:!connected||p.lighting.id<0||p.lighting.id>18}),
   h('div',{class:'actions wrap'},btn('Ekspor profil',()=>download({schema,profile:{...p,lighting:cleanLight(config)}},'rx-profile.json')),
    btn('Ekspor semua',()=>download(data,'rx-workspace.json')),btn('Impor JSON',()=>file.current?.click()),
    h('input',{ref:file,type:'file',accept:'.json,application/json',hidden:true,onChange:importFile})),
   error&&h('p',{class:'warning'},error));
  if(section==='games')return h('section',{class:'panel'},h('h2',{},'Mode game'),
   note('Pasangkan lima slot profil lokal untuk FN+1 sampai FN+5.'),
   data.games.map((id,i)=>h('div',{class:'eventrow',key:i},'FN + '+(i+1),
    select(id||'',v=>setData(d=>({...d,games:d.games.map((g,j)=>j===i?v||null:g)})),
     [['','Kosong'],...data.profiles.map(q=>[q.id,q.name])]),
    btn('Aktifkan lokal',()=>chooseProfile(id),{disabled:!id}))));
  if(section==='device')return h('section',{class:'panel'},h('h2',{},'Informasi perangkat'),
   h('dl',{class:'device-info'},
    h('dt',{},'Model'),h('dd',{},connected?(deviceInfo?.nama||'HID'):'—'),
    h('dt',{},'Baterai'),h('dd',{},connected&&Number.isInteger(deviceInfo?.baterai)?deviceInfo.baterai+'%':'—'),
    h('dt',{},'Firmware'),h('dd',{},'Belum terbaca')),
   h('h2',{},'Pengaturan daya'),
   h('label',{class:'field'},'Sleep (detik)',select(String(p.power.sleep),
    v=>change('power',{...p.power,sleep:+v}),[0,60,90,120,180,240,300,600,900,1200]
     .map(n=>[String(n),n?String(n):'Tidak pernah']))),
   h('label',{class:'field'},'Debounce',select(String(p.power.debounce),
    v=>change('power',{...p.power,debounce:+v}),[0,1,2,3,4].map(n=>[String(n),'Level '+n]))),
   h('label',{class:'check'},h('input',{type:'checkbox',checked:!!p.power.winLock,
    onChange:e=>change('power',{...p.power,winLock:e.currentTarget.checked})}),'Kunci tombol Win'),
   h('div',{class:'actions wrap'},btn('Baca daya perangkat',onReadPower,{disabled:!connected||readingKeys}),
    btn('Simpan daya ke keyboard',()=>onSavePower(p.power),{class:'primary',disabled:!connected||readingKeys})),
   note('Penulisan daya bersifat eksperimental pada RX75 Pro.'),
   h('details',{},h('summary',{},'Pulihkan profil lokal'),
    btn('Pulihkan pengaturan profil',()=>{if(confirm('Pulihkan profil lokal ini?')&&confirm('Konfirmasi pemulihan profil lokal?')){
     const fresh=makeProfile(p.name);fresh.id=p.id;patch(()=>fresh);onLight(fresh.lighting);
    }})),
   note('Reset pabrik perangkat belum tersedia melalui jalur ini.'));
  return null;
 }
 export const RxStudio={useWorkspace,Tools,cleanLight,describeAction};
