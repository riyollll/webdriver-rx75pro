import { RxI18n } from './i18n.js';
import { RxStudio } from './studio-tools.js';
import RxProtocol from './rx-protocol.js';
import RxLedPreview from './led-preview.js';
import { RX_KEYS } from './keyboard-keys.js';
import rxTemplates from './rx-templates.json' with { type: 'json' };
import { useState, useRef, useEffect } from 'preact/hooks';
const { h } = RxI18n;

 
 
 const {Session,hasChannel,wireless,hex}=RxProtocol;
 const effects=['Menyala tetap','Bernapas','Pelangi','Kilatan','Tetes hujan','Roda pelangi',
  'Riak','Bintang','Bayangan','Ular retro','Aliran neon','Reaksi','Gelombang sinus',
  'Pemindaian','Kincir','Air terjun warna','Mekar','Badai berputar'];
 const creative=[{id:101,name:'Aurora mengalir'},{id:102,name:'Hujan digital'},{id:103,name:'Gelombang silang'}];
 const softwareEffects=rxTemplates.map(({id,name})=>({id,name}));
 const isCreative=id=>id===104||creative.some(e=>e.id===id)||softwareEffects.some(e=>e.id===id);
 // RX75 KB.ini marks these effects with color=0. Their palette is built in.
 const fixedPalette=new Set([3,15,16,17]);
 const normalizeLight=c=>fixedPalette.has(c.id)?{...c,cycle:true}:c;
 const baseColors=[[255,0,0],[0,255,0],[0,0,255],[255,255,0],[255,0,255],[0,255,255],[255,255,255]];
 const toHex=rgb=>'#'+rgb.map(x=>x.toString(16).padStart(2,'0')).join('');
 const rgbOf=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
 const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
 const nearest=rgb=>baseColors.reduce((best,c,i)=>{
  const d=x=>x.reduce((n,v,j)=>n+(v-rgb[j])**2,0);
  return d(c)<d(baseColors[best])?i:best;
 },0);
 // Reuse the actual device palette before changing any colors. Slots can contain
 // custom colors, so the nearest factory color is not always the correct slot.
 function paletteSlot(palette,id,rgb,current){
  const start=(id-1)*21;
  for(let slot=0;slot<7;slot++){
   if(same(palette.slice(start+slot*3,start+slot*3+3),rgb))return slot;
  }
  return current>=0&&current<7?current:nearest(rgb);
 }
 const marker=p=>p.length===128&&p[126]===0x5a&&p[127]===0xa5;
 const modelName=/^RX75(?:\s+Pro)?(?:\s+[35]\.0)?\s*$/i;
 const psd=[3,0,0,0,3,0x1a];
 const tail=p=>p.slice(483,489);
 const readConfig=(p,pal,id=p[10])=>{
  const valid=id>=1&&id<=18,at=0x3a+2*(id-1);
  const slot=valid?(p[at+1]&15):7,off=(id-1)*21+slot*3;
  return normalizeLight({id:valid||id===0?id:-1,brightness:valid?Math.min(4,p[at]):4,
   speed:valid?Math.min(4,p[at+1]>>4):4,cycle:slot===7,
   color:valid&&slot<7?toHex(pal.slice(off,off+3)):'#ff4b00'});
 };
 function loadPresets(){try{
  const p=JSON.parse(localStorage.getItem('rx75-web-presets')||'[]');
  return Array.isArray(p)?p.filter(x=>typeof x.name==='string'&&x.config&&
   Number.isInteger(x.config.id)&&(x.config.id>=0&&x.config.id<=18||isCreative(x.config.id))&&
   [x.config.brightness,x.config.speed].every(v=>Number.isInteger(v)&&v>=0&&v<=4)&&
   typeof x.config.cycle==='boolean'&&/^#[0-9a-f]{6}$/i.test(x.config.color)):[];
 }catch{return []}}
 function App(){
  const ws=RxStudio.useWorkspace();
  const [lang,setLang]=useState(()=>{try{return localStorage.getItem('rx-language')==='en'?'en':'id'}catch{return 'id'}});
  RxI18n.set(lang);
  useEffect(()=>{document.documentElement.lang=lang},[lang]);
  const [section,setSection]=useState('lighting'),[selected,setSelected]=useState(null);
  const [zoom,setZoom]=useState(false);
  const [keyLayer,setKeyLayer]=useState(0);
  const [paintSlots,setPaintSlots]=useState([]),[keyRead,setKeyRead]=useState({}),[readingKeys,setReadingKeys]=useState(false);
  const [state,setState]=useState('idle'),[message,setMessage]=useState('Hubungkan keyboard untuk membaca pengaturan.');
  const [name,setName]=useState(''),[config,setConfig]=useState(()=>normalizeLight(ws.active.lighting));
  const [animate,setAnimate]=useState(()=>!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [diagnostic,setDiagnostic]=useState(null),[showDiag,setShowDiag]=useState(false);
  const [presets,setPresets]=useState(loadPresets),[presetName,setPresetName]=useState('');
  const [notice,setNotice]=useState('');
  const session=useRef(null),device=useRef(null),blocks=useRef(null),lock=useRef(false),confirmed=useRef(false);
  const previousLight=useRef(null),effectDrafts=useRef(new Map());
  const connected=state==='connected'||state==='saving';
  const busy=state==='reading'||state==='saving'||readingKeys;
  const supported=window.isSecureContext&&!!navigator.hid;
  function language(v){setLang(v);try{localStorage.setItem('rx-language',v)}catch{}}
  function navigate(next){
   if(next===section)return;
   if(section==='colors'&&config.id===104&&previousLight.current)setConfig(previousLight.current);
   if(next==='colors'){
    previousLight.current=config.id===104?previousLight.current:config;
    setConfig({...config,id:104,keyColors:{...ws.active.keyColors}});
   }
   setSelected(null);setPaintSlots([]);setKeyLayer(0);setSection(next);setNotice('');
  }
  function lightFromTools(value){
   const next=typeof value==='function'?value(config):value;
   setConfig(normalizeLight(next));
   if(section==='colors')ws.patch(p=>({...p,keyColors:{...next.keyColors}}));
  }
  async function readKeys(layer){
   if(!session.current||lock.current){setNotice('Hubungkan keyboard terlebih dahulu.');return}
   lock.current=true;setReadingKeys(true);setNotice('Membaca layer perangkat…');
   try{
    const raw=await session.current.read(0x41,layer);
    if(raw.length!==504&&raw.length!==512)throw Error('Panjang layer tidak dikenal.');
    setKeyRead(x=>({...x,[layer]:raw}));setNotice('Layer terbaca. Cadangan dapat diekspor.');
   }catch(e){setNotice(e.message)}finally{lock.current=false;setReadingKeys(false)}
  }
  async function readColors(){
   if(!session.current||lock.current){setNotice('Hubungkan keyboard terlebih dahulu.');return}
   lock.current=true;setReadingKeys(true);setNotice('Membaca warna perangkat…');
   try{
    const raw=await session.current.read(0x42);
    if(raw.length!==378)throw Error('Panjang tabel warna tidak dikenal.');
    const keyColors={};
    RX_KEYS.forEach(k=>{keyColors[k.slot]='#'+[raw[k.slot],raw[126+k.slot],raw[252+k.slot]]
     .map(v=>v.toString(16).padStart(2,'0')).join('')});
    setConfig(c=>({...c,id:104,keyColors}));ws.patch(p=>({...p,keyColors}));
    setNotice('Warna perangkat terbaca ke pratinjau.');
   }catch(e){setNotice(e.message)}finally{lock.current=false;setReadingKeys(false)}
  }
  async function checkedPage(){
   const s=session.current,old=blocks.current;
   if(!s||!old||!confirmed.current)throw Error('Hubungkan keyboard terlebih dahulu.');
   const page=await s.read(0x44),pal=await s.read(0x49);
   if(!marker(page)||pal.length!==490||!same(tail(pal),tail(old.palette)))
    throw Error('Identitas atau format perangkat berubah. Hubungkan kembali.');
   return page;
  }
  async function saveColors(){
   if(lock.current||!session.current)return;
   const entries=Object.entries(config.keyColors||{}).filter(([k,v])=>
    RX_KEYS.some(x=>x.slot===+k)&&/^#[0-9a-f]{6}$/i.test(v));
   if(!entries.length){setNotice('Pilih dan warnai tombol terlebih dahulu.');return}
   lock.current=true;setReadingKeys(true);setNotice('Menyimpan warna dan memeriksa hasil…');
   try{
    const s=session.current,page=await checkedPage(),raw=await s.read(0x42);
    if(raw.length!==378)throw Error('Tabel warna tidak lengkap.');
    const next=[...raw];
    for(const [slot,color] of entries){
     const [r,g,b]=rgbOf(color),i=+slot;next[i]=r;next[126+i]=g;next[252+i]=b;
    }
    if(!same(next,raw))await s.write(0x02,next);
    if(!same(await s.read(0x42),next))throw Error('Warna belum terverifikasi.');
    const p=[...page];p[10]=32;
    if(page[10]!==32)await s.write(0x04,p);
    const back=await s.read(0x44);if(!marker(back)||back[10]!==32)throw Error('Mode per tombol belum terverifikasi.');
    blocks.current={...blocks.current,page:back};setNotice('Warna tersimpan dan terbaca kembali.');
   }catch(e){close();setState('idle');setMessage('Hasil belum terverifikasi. Hubungkan ulang. '+e.message);setNotice('')}
   finally{lock.current=false;setReadingKeys(false)}
  }
  const sleepValues=[0,60,90,120,180,240,300,600,900,1200];
  async function readPower(){
   if(lock.current||!session.current)return;
   lock.current=true;setReadingKeys(true);
   try{
    const p=await checkedPage(),sleep=p[24]*30;
    if(!sleepValues.includes(sleep)||p[3]>4||p[15]>1)throw Error('Format pengaturan daya belum dikenal.');
    ws.patch(q=>({...q,power:{sleep,debounce:p[3],winLock:p[15]===1}}));
    setNotice('Pengaturan daya terbaca ke profil lokal.');
   }catch(e){setNotice(e.message)}finally{lock.current=false;setReadingKeys(false)}
  }
  async function savePower(power){
   if(lock.current||!session.current)return;
   if(!sleepValues.includes(power.sleep)||!Number.isInteger(power.debounce)||power.debounce<0||power.debounce>4){
    setNotice('Nilai daya tidak valid.');return
   }
   lock.current=true;setReadingKeys(true);setNotice('Menyimpan pengaturan daya…');
   try{
    const s=session.current,p=await checkedPage(),next=[...p];
    next[24]=power.sleep/30;next[3]=power.debounce;next[15]=power.winLock?1:0;
    if(!same(next,p))await s.write(0x04,next);
    const back=await s.read(0x44);
    if(!marker(back)||[3,15,24].some(i=>back[i]!==next[i]))throw Error('Pengaturan daya belum terverifikasi.');
    blocks.current={...blocks.current,page:back};setNotice('Pengaturan daya tersimpan dan terbaca kembali.');
   }catch(e){close();setState('idle');setMessage('Hasil belum terverifikasi. Hubungkan ulang. '+e.message);setNotice('')}
   finally{lock.current=false;setReadingKeys(false)}
  }
  function exportKeys(layer){
   if(!keyRead[layer])return;
   const blob=new Blob([JSON.stringify({schema:'rx-key-layer/1',layer,bytes:keyRead[layer]},null,2)],{type:'application/json'});
   const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='rx-layer-'+layer+'.json';a.click();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function update(field,value){setConfig(c=>normalizeLight({...c,[field]:value}));setNotice('')}
  function close(){
   session.current?.close();session.current=null;
   const d=device.current;device.current=null;blocks.current=null;confirmed.current=false;
   setKeyRead({});
   if(d?.opened)d.close().catch(()=>{});
  }
  useEffect(()=>{
   if(!navigator.hid)return;
   const onDisconnect=e=>{
    if(e.device===device.current){close();setState('idle');setName('');setMessage('Keyboard terputus. Hubungkan kembali.')}
   };
   navigator.hid.addEventListener('disconnect',onDisconnect);
   return ()=>{navigator.hid.removeEventListener('disconnect',onDisconnect);close()};
  },[]);
  async function connect(){
   if(lock.current)return;
   if(!supported){setMessage('WebHID memerlukan HTTPS atau localhost dan browser yang mendukungnya.');return}
   lock.current=true;
   try{
    const devices=await navigator.hid.requestDevice({filters:[
     {vendorId:0x3554,productId:0xfa07},{vendorId:0x3554,productId:0xfa08},
     {vendorId:0x3554,productId:0xfa09},{vendorId:0x258a,productId:0x010c}]});
    if(!devices.length)return;
    close();setState('reading');setMessage('Membaca konfigurasi keyboard…');setNotice('');
    const d=devices.find(x=>wireless(x)&&hasChannel(x));
    if(!d){
     if(devices.some(x=>x.vendorId===0x258a&&x.productId===0x010c))
      throw Error('RX terdeteksi lewat kabel. Konfigurasi kabel belum terverifikasi; gunakan Bluetooth atau dongle.');
     throw Error('Antarmuka konfigurasi tidak terlihat oleh WebHID. Periksa mode keyboard dan izin browser.');
    }
    device.current=d;if(!d.opened)await d.open();
    const s=new Session(d);session.current=s;
    const profile=await s.read(0x4a),page=await s.read(0x44),palette=await s.read(0x49);
    const info={nama:d.productName,vid:d.vendorId.toString(16),pid:d.productId.toString(16),
     baterai:profile[0]<=100?profile[0]:null,
     idPalet:hex(tail(palette)),panjangHalaman:page.length,penanda:hex(page.slice(-2))};
    setDiagnostic(info);
    if(!marker(page)||palette.length!==490)throw Error('Format pengaturan tidak cocok. Tidak ada data yang ditulis.');
    const id=tail(palette),empty=id.every(v=>v===0);
    let matched=same(id,psd)||(empty&&modelName.test(d.productName||''));
    if(!matched&&empty){
     matched=window.confirm('Browser menampilkan "'+(d.productName||'HID')+'". Apakah perangkat ini benar RX75 Pro?');
    }
    if(!matched)throw Error('ID model belum cocok. Buka Diagnostik untuk melihat data perangkat.');
    confirmed.current=true;blocks.current={page,palette};effectDrafts.current.clear();
    let current=readConfig(page,palette),keyColorReadFailed=false;
    if(page[10]===32){
     let keyColors={...ws.active.keyColors};
     try{
      const raw=await s.read(0x42);
      if(raw.length!==378)throw Error('Tabel warna tidak lengkap.');
      keyColors={};RX_KEYS.forEach(k=>{keyColors[k.slot]=toHex([raw[k.slot],raw[126+k.slot],raw[252+k.slot]])});
     }catch{keyColorReadFailed=true}
     previousLight.current=ws.active.lighting.id===104?{...ws.active.lighting,id:1}:ws.active.lighting;
     current={...previousLight.current,id:104,keyColors};setSection('colors');
    }
    setConfig(current);setName(d.productName||'RX75 Pro');
    setState('connected');setMessage('Terhubung · pengaturan terbaca'+(profile[0]<=100?' · baterai '+profile[0]+'%':'')+
     (keyColorReadFailed?' · warna per tombol belum terbaca, coba Baca warna perangkat':'')+
     (current.id<0?' · efek aktif belum didukung, pilih efek lain untuk mengubahnya':''));
   }catch(e){
    close();setState('idle');setName('');
    setMessage(e.name==='NotFoundError'?'Pemilihan perangkat dibatalkan.':
     e.name==='NotAllowedError'?'Akses HID ditolak. Periksa izin browser.':e.message);
   }finally{lock.current=false}
  }
  function selectEffect(id){
   if(busy||config.id===id)return;
   if(config.id>=0&&config.id!==104)effectDrafts.current.set(config.id,{...config});
   const b=blocks.current;
   const draft=effectDrafts.current.get(id);
   setConfig(normalizeLight(draft||(b&&!isCreative(id)?readConfig(b.page,b.palette,id):
    {...config,id,cycle:[3,6,11,16,18,101,102,103].includes(id)||softwareEffects.some(e=>e.id===id)})));
   setNotice('');
  }
  async function save(target){
   if(lock.current||!session.current||!confirmed.current||target.id<0||isCreative(target.id))return;
   lock.current=true;setState('saving');setNotice('Menyimpan dan memeriksa hasil…');
   try{
    const s=session.current,old=blocks.current;
    const page=await s.read(0x44),pal=await s.read(0x49);
    if(!marker(page)||pal.length!==490||!same(tail(pal),tail(old.palette)))throw Error('Identitas atau format perangkat berubah. Hubungkan kembali.');
    const next=[...page],colors=[...pal];next[10]=target.id;
    // Leave the current mode byte alone for built-in effects. Exit per-key
    // lighting only when switching away from that mode.
    if(page[10]===32||page[9]===1)next[9]=0;
    if(target.id>0&&target.id<=18){
     const at=0x3a+2*(target.id-1);let slot=fixedPalette.has(target.id)?page[at+1]&15:7;
     if(!target.cycle&&!fixedPalette.has(target.id)){
      const rgb=rgbOf(target.color);slot=paletteSlot(pal,target.id,rgb,page[at+1]&15);
      const offset=(target.id-1)*21+slot*3;
      if(!same(pal.slice(offset,offset+3),rgb))colors.splice(offset,3,...rgb);
     }
     next[at]=Number(target.brightness);next[at+1]=(Number(target.speed)<<4)|slot;
    }
    if(!same(colors,pal)){
     await s.write(0x09,colors);
     if(!same(await s.read(0x49),colors))throw Error('Palet belum terverifikasi.');
    }
    if(!same(next,page)){
     await s.write(0x04,next);
     if(!same(await s.read(0x44),next))throw Error('Pengaturan belum terverifikasi.');
    }
    blocks.current={page:next,palette:colors};setNotice('Pengaturan tersimpan dan terbaca kembali.');
    setState('connected');
   }catch(e){
    close();setState('idle');setMessage('Penyimpanan belum terverifikasi. Hubungkan ulang. '+e.message);
    setNotice('');
   }finally{lock.current=false}
  }
  function addPreset(){
   const label=presetName.trim();if(!label||config.id<0)return;
   const next=[...presets,{name:label,config:{...config}}];
   try{localStorage.setItem('rx75-web-presets',JSON.stringify(next));setPresets(next);setPresetName('');setNotice('Preset disimpan di browser.')}
   catch{setNotice('Penyimpanan browser tidak tersedia.')}
  }
  const button=(label,fn,props={})=>h('button',{type:'button',onClick:fn,...props},label);
  const field=(label,key,min,max)=>h('label',{class:'field'},
   h('span',{},label),h('input',{type:'range',min,max,value:config[key],disabled:busy||config.id<=0,
    onInput:e=>update(key,+e.currentTarget.value)}),h('output',{},config[key]));
  const groups=[
   {id:'lighting',label:'Lampu',desc:'Warna dan efek',icon:'light',sections:[['lighting','Efek lampu'],['colors','Warna per tombol']]},
   {id:'keys',label:'Tombol',desc:'Fungsi dan macro',icon:'keys',sections:[['keys','Tombol dan layer'],['macros','Macro']]},
   {id:'profiles',label:'Profil',desc:'Simpan dan mode game',icon:'folder',sections:[['profiles','Profil'],['games','Mode game']]},
   {id:'device',label:'Perangkat',desc:'Daya dan informasi',icon:'settings',sections:[['device','Informasi perangkat']]}
  ];
  const activeGroup=groups.find(g=>g.sections.some(([id])=>id===section))||groups[0];
  const sectionTitle=activeGroup.sections.find(([id])=>id===section)?.[1]||activeGroup.label;
  const descriptions={
   lighting:'Pilih efek, atur warna, lalu simpan ke keyboard.',
   colors:'Pilih tombol pada gambar dan beri warna yang berbeda.',
   keys:'Pilih tombol pada gambar untuk mengatur fungsinya di profil.',
   macros:'Rekam urutan tombol atau edit langkah satu per satu.',
   profiles:'Kelola profil dan pindahkan pengaturan dengan berkas JSON.',
   games:'Atur lima slot profil untuk mode game lokal.',
   device:'Lihat informasi koneksi dan atur daya keyboard.'
  };
  const paths={
   light:['M9 18h6','M10 21h4','M8 14a7 7 0 1 1 8 0c-1 .8-1.5 1.8-1.5 3h-5c0-1.2-.5-2.2-1.5-3z'],
   keys:['M3 6h18v12H3z','M6 9h1m3 0h1m3 0h1m3 0h1M6 12h1m3 0h1m3 0h1m3 0h1M8 15h8'],
   folder:['M3 7h7l2 2h9v10H3z','M3 7V5h7l2 2h9v2'],
   settings:['M4 7h16M4 17h16','M8 4v6M16 14v6'],
   link:['M10 13a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5','M14 11a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5'],
   help:['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z','M9.5 9a2.7 2.7 0 1 1 4.4 2.1c-1.4 1-1.9 1.6-1.9 3','M12 17h.01'],
   check:['M5 12l4 4L19 6']
  };
  const icon=(kind,size=20)=>h('svg',{viewBox:'0 0 24 24',width:size,height:size,fill:'none',
   stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},
   (paths[kind]||[]).map((d,i)=>h('path',{key:i,d})));
  const samples={
   1:'linear-gradient(135deg,#ff774a,#ffb079)',2:'linear-gradient(135deg,#ff5d48,#643239)',
   3:'linear-gradient(100deg,#ff554d,#ffd65b,#4adca1,#528cff,#ad65ff)',
   101:'linear-gradient(120deg,#3bd8a4,#36a8d8,#9260e8)',
   102:'repeating-linear-gradient(90deg,#52e88a 0 5px,#18784a 5px 12px)',
   103:'linear-gradient(135deg,#6162e9,#43c5e8,#f06ec2)'
  };
  const effectCard=(id,label,detail)=>h('button',{type:'button',key:id,
   class:'effect-card '+(config.id===id?'active':''),onClick:()=>selectEffect(id),
   disabled:busy,'aria-pressed':config.id===id},
   h('span',{class:'effect-sample',style:{background:samples[id]||'#50545c'}}),
   h('span',{class:'effect-copy'},h('strong',{},label),detail&&h('small',{},detail)),
   config.id===id&&h('span',{class:'effect-check'},icon('check',16)));
  const colorControl=fixedPalette.has(config.id)?h('div',{class:'colorfield'},'Warna bawaan efek',
   h('span',{class:'rainbow-chip','aria-label':'Palet pelangi bawaan'})):h('label',{class:'colorfield'},'Warna',h('input',{
   type:'color',value:config.color,disabled:busy||config.id<=0||config.cycle||fixedPalette.has(config.id),
   onInput:e=>update('color',e.currentTarget.value),onChange:e=>update('color',e.currentTarget.value)}));
  const swatches=['#ff0000','#ff4b00','#ffff00','#00ff00','#00ffff','#0080ff','#8000ff','#ff00ff','#ffffff'];
  const colorChoices=h('div',{class:'color-choices'},colorControl,
   config.id>0&&!config.cycle&&!fixedPalette.has(config.id)&&h('div',{class:'swatches','aria-label':'Pilihan warna'},
    swatches.map(c=>h('button',{type:'button',key:c,class:'swatch'+(config.color.toLowerCase()===c?' chosen':''),
     style:{background:c},title:c,'aria-label':'Warna '+c,'aria-pressed':config.color.toLowerCase()===c,
     disabled:busy,onClick:()=>update('color',c)}))));
  const cycleControl=h('label',{class:'check',title:fixedPalette.has(config.id)?'Warna ditentukan oleh efek bawaan.':undefined},h('input',{
   type:'checkbox',checked:fixedPalette.has(config.id)||config.cycle,disabled:busy||config.id<=0||fixedPalette.has(config.id),
   onChange:e=>update('cycle',e.currentTarget.checked)}),'Warna berganti');
  const directionControl=h('label',{class:'direction'},'Arah pratinjau',h('select',{
   value:config.direction||'right',onChange:e=>update('direction',e.currentTarget.value)},
   [['right','Kanan'],['left','Kiri'],['up','Atas'],['down','Bawah']].map(([v,n])=>h('option',{value:v},n))));
  const appearanceControls=h('div',{class:'settings-block preview-settings'},h('h3',{},'Atur tampilan'),
   h('div',{class:'controls'},field('Kecerahan','brightness',0,4),field('Kecepatan','speed',0,4),
    colorChoices,cycleControl,directionControl));
  return h('div',{class:'shell'},
   h('header',{class:'topbar'},
    h('div',{class:'brand'},h('div',{class:'logo'},'RX'),
     h('div',{},h('strong',{},'Keyboard Control'),h('small',{},'RX75 · Web Studio'))),
    h('div',{class:'top-actions'},
     h('select',{value:lang,'aria-label':'Bahasa',onChange:e=>language(e.currentTarget.value)},
      h('option',{value:'id'},'Bahasa Indonesia'),h('option',{value:'en'},'English')),
     connected?button('Putuskan',()=>{close();setState('idle');setName('');setMessage('Koneksi ditutup.')},
      {disabled:state==='saving'||readingKeys}):
      button(state==='reading'?'Membaca…':'Hubungkan keyboard',connect,{class:'primary',disabled:state==='reading'}))),
   h('main',{class:'studio-main'},
    h('section',{class:'connection-card'},
     h('div',{class:'connection-icon'},icon('keys',24)),
     h('div',{class:'connection-copy'},h('strong',{},name||'RX75 Keyboard'),
      h('div',{class:'connection-status'},h('span',{class:'dot '+(connected?'on':'')}),
       connected?'Terhubung':'Belum terhubung'),
      h('p',{role:'status'},message)),
     h('details',{class:'help'},h('summary',{},icon('help',18),'Bantuan koneksi'),
      h('div',{class:'help-body'},h('ol',{},
       h('li',{},'Sambungkan keyboard lewat Bluetooth atau dongle 2,4 GHz.'),
       h('li',{},'Buka halaman HTTPS di Chrome atau Edge desktop.'),
       h('li',{},'Tekan Hubungkan keyboard dan pilih perangkat di daftar.')),
       !supported&&h('p',{class:'warning'},'WebHID belum tersedia di browser ini.'),
       button('Diagnostik',()=>setShowDiag(true))))),
    h('nav',{class:'main-nav','aria-label':'Menu'},groups.map(g=>
     h('button',{type:'button',key:g.id,class:'nav-card '+(g===activeGroup?'active':''),
      disabled:busy,'aria-current':g===activeGroup?'page':undefined,
      onClick:()=>navigate(g.id)},
      h('span',{class:'nav-icon'},icon(g.icon,22)),
      h('span',{class:'nav-copy'},h('strong',{},g.label),h('small',{},g.desc))))),
    activeGroup.sections.length>1&&h('nav',{class:'sub-nav','aria-label':'Bagian'},activeGroup.sections.map(([id,label])=>
     button(label,()=>navigate(id),{key:id,class:section===id?'active':'',disabled:busy,
      'aria-current':section===id?'page':undefined}))),
    h('div',{class:'page-heading'},h('h1',{},sectionTitle),h('p',{},descriptions[section])),
    h('div',{class:'workspace-layout '+(!['lighting','colors','keys'].includes(section)?'single':'')},
    ['lighting','colors','keys'].includes(section)&&h('section',{class:'preview-card'},
     h('div',{class:'previewbar'},h('div',{},h('strong',{},'Pratinjau LED'),
      h('small',{},section==='colors'?'Klik tombol untuk memilih beberapa tombol.':
       section==='keys'?'Klik satu tombol untuk mengatur fungsinya.':'Perubahan terlihat langsung di sini.')),
      h('div',{class:'preview-actions'},button(zoom?'Sesuaikan':'Perbesar',()=>setZoom(!zoom),
       {class:'small-button','aria-pressed':zoom}),
       h('label',{class:'check'},h('input',{type:'checkbox',checked:animate,
        onChange:e=>setAnimate(e.currentTarget.checked)}),'Animasi'))),
     h('div',{class:'preview-stage '+(zoom?'zoomed':'')},h(RxLedPreview,{config,animate,
      labels:section==='keys'?Object.fromEntries(Object.entries(ws.active.layers[keyLayer]).map(([slot,action])=>
       [slot,RxStudio.describeAction(action,ws.active)])):undefined,
      onKeySelect:section==='keys'?setSelected:section==='colors'?k=>setPaintSlots(a=>a.includes(k)?a.filter(x=>x!==k):[...a,k]):null,
      selectedSlots:section==='colors'?paintSlots:selected===null?[]:[selected]})),
     section==='lighting'&&h('p',{class:'previewhint'},'Perubahan terlihat langsung di sini.'),
     section==='lighting'&&appearanceControls),
    h('div',{class:'workspace-content'},
    section==='lighting'&&h('section',{class:'panel lighting-panel'},
     h('div',{class:'panelhead'},h('div',{},h('h2',{},'Pilih efek'),h('p',{class:'section-help'},'Klik satu efek untuk melihat hasilnya.'))),
     h('h3',{class:'creative-title'},'Efek utama'),
     h('div',{class:'effect-grid'},[
      [1,'Menyala tetap','Warna konstan'],[2,'Bernapas','Terang dan redup'],[3,'Pelangi','Warna bergerak']
     ].map(([id,n,d])=>effectCard(id,n,d))),
     h('h3',{class:'creative-title'},'Efek kreatif'),
     h('div',{class:'effect-grid'},creative.map(e=>effectCard(e.id,e.name,'Pratinjau browser'))),
     h('h3',{class:'creative-title'},'Pola RX ET / Cartoon'),
     h('div',{class:'effect-grid'},softwareEffects.map(e=>effectCard(e.id,e.name,'Pratinjau browser'))),
     h('details',{class:'more-effects'},h('summary',{},'Semua efek bawaan'),
      h('div',{class:'effect-grid'},[0,...Array.from({length:15},(_,i)=>i+4)].map(id=>
       effectCard(id,id?effects[id-1]:'Mati','')))),
     h('div',{class:'save-bar'},h('p',{class:'notice',role:'status'},notice||
      (isCreative(config.id)?'Efek kreatif hanya tersedia di pratinjau browser.':
       connected?'Simpan saat pengaturan sudah sesuai.':'Hubungkan keyboard untuk menyimpan efek bawaan.')),
      button('Simpan ke profil aktif',()=>{ws.patch(p=>({...p,lighting:{...config}}));setNotice('Pratinjau disimpan ke profil lokal.')},
       {disabled:busy||config.id<0}),
      button('Simpan ke keyboard',()=>save(config),{class:'primary',disabled:!connected||state==='saving'||config.id<0||isCreative(config.id)}))),
    section==='lighting'&&h('details',{class:'panel quick-presets'},h('summary',{},'Preset cepat di browser'),
     h('div',{class:'actions wrap'},h('input',{placeholder:'Nama preset',value:presetName,
      onInput:e=>setPresetName(e.currentTarget.value)}),button('Simpan preset',addPreset)),
      h('div',{class:'effects'},presets.map((p,i)=>button(p.name,()=>{setConfig(normalizeLight(p.config));setNotice('Preset dimuat ke pratinjau.')},
      {key:i,disabled:state==='saving'})))),
    section!=='lighting'&&h('fieldset',{class:'toolset',disabled:readingKeys||state==='saving'},
     h(RxStudio.Tools,{key:section,section,ws,config,onLight:lightFromTools,
      onLayerChange:setKeyLayer,
      onApplyLighting:target=>{setConfig(normalizeLight(target));save(normalizeLight(target))},
      selected,onSelected:setSelected,paintSlots,onPaintSlots:setPaintSlots,
      onReadKeys:readKeys,onExportKeys:exportKeys,onReadColors:readColors,onSaveColors:saveColors,
      onReadPower:readPower,onSavePower:savePower,keyRead,readingKeys,deviceInfo:diagnostic,connected})),
    section!=='lighting'&&notice&&h('p',{class:'notice',role:'status'},notice)))),
   showDiag&&h('div',{class:'overlay',onClick:()=>setShowDiag(false)},
    h('section',{class:'dialog',role:'dialog','aria-modal':'true','aria-label':'Diagnostik',onClick:e=>e.stopPropagation()},
     h('h2',{},'Diagnostik'),h('textarea',{readOnly:true,value:JSON.stringify({
      secureContext:window.isSecureContext,webHID:!!navigator.hid,...diagnostic,pesan:message},null,2)}),
     h('div',{class:'actions'},button('Salin',async()=>{
      try{await navigator.clipboard.writeText(JSON.stringify({secureContext:window.isSecureContext,webHID:!!navigator.hid,...diagnostic,pesan:message},null,2))}
      catch{setNotice('Salin teks diagnostik secara manual.')}
     }),button('Tutup',()=>setShowDiag(false))))));
 }
export default App;
