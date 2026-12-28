import { h } from 'preact';
import { useRef, useEffect } from 'preact/hooks';
import { RX_KEYS } from './keyboard-keys.js';
import rxTemplates from './rx-templates.json' with { type: 'json' };

 
 const rgb=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
 function spectrum(hue){
  const h=((hue%360)+360)%360/60,c=255,x=c*(1-Math.abs(h%2-1));
  return [[c,x,0],[x,c,0],[0,c,x],[0,x,c],[x,0,c],[c,0,x]][Math.floor(h)].map(Math.round);
 }
 function glowColor(c,a){return 'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')'}
 function noise(i,n){const x=Math.sin(i*127.1+n*311.7)*43758.5453;return x-Math.floor(x)}
 function rounded(ctx,x,y,w,h,r){
  r=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);
  ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
 }
 // Follow the physical rows, including wide keys, for the traveling snake.
 const snakeOrder=new Map();
 [...new Set(RX_KEYS.map(k=>Math.round(k.y/37)))].sort((a,b)=>a-b).forEach((row,r)=>{
  RX_KEYS.filter(k=>Math.round(k.y/37)===row).sort((a,b)=>(r%2?-1:1)*(a.x-b.x))
   .forEach(k=>snakeOrder.set(k.slot,snakeOrder.size));
 });
 const wrap=(v,n)=>((v%n)+n)%n;
 const templates=new Map(rxTemplates.map(t=>[t.id,t.frames.map(f=>({...f,keys:new Set(f.slots)}))]));
 function lightAt(k,i,t,cfg,pulses){
  const px=k.x+k.w/2,py=k.y+k.h/2;
  let x=px,y=py;
  if(cfg.direction==='left')x=638-x;
  if(cfg.direction==='up'||cfg.direction==='down'){
   const old=x;x=(cfg.direction==='up'?272-y:y)*638/272;y=old*272/638;
  }
  const phase=t*(.4+cfg.speed*.42);
  const frames=templates.get(cfg.id);
  if(frames?.length){
   const tick=Math.floor(phase*4),index=wrap(cfg.direction==='left'? -tick:tick,frames.length);
   const frame=frames[index];
   if(!frame.keys.has(k.slot))return [[0,0,0],0];
   const color=cfg.cycle?(frame.color?rgb(frame.color):spectrum(index*360/frames.length)):rgb(cfg.color);
   return [color,1];
  }
  let a=1,hue=null;
  switch(cfg.id){
   case 104:{
    const c=cfg.keyColors?.[k.slot];return c?[rgb(c),1]:[[0,0,0],0];
   }
   case 2:a=.5+.5*Math.cos(phase*2);break;
   case 3:hue=x*.56+y*.2-phase*65;break;
   case 4:{a=0;for(const p of pulses){const age=(performance.now()-p.time)/1000;
    if(age<.65)a=Math.max(a,Math.exp(-age*5)*Math.exp(-Math.abs(px-p.x)/100))}break}
   case 5:{const col=Math.floor(x/38),offset=noise(col,7)*290;
    const drop=((phase*95+offset)%310+310)%310,d=drop-y;
    a=d>=0&&d<58?1-d/58:0;break}
   case 6:{const angle=Math.atan2((y-136)*1.7,x-319)*180/Math.PI;
    if(cfg.cycle)hue=angle-phase*65;else a=.5+.5*Math.cos((angle-phase*65)*Math.PI/180);break}
   case 7:{a=0;for(const p of pulses){const age=(performance.now()-p.time)/1000,d=Math.hypot(px-p.x,py-p.y);
    if(age<2.2)a=Math.max(a,Math.exp(-Math.pow((d-age*180)/25,2))*(1-age/2.2))}break}
   case 8:{const n=Math.floor(phase+noise(i,1)*8),f=phase+noise(i,1)*8-n;
    a=Math.pow(Math.sin(Math.PI*f),4)*noise(i,n);break}
   case 9:{a=1;for(const p of pulses){const age=(performance.now()-p.time)/1000,d=Math.hypot(px-p.x,py-p.y);
    if(age<1.5)a=Math.min(a,Math.min(1,Math.max(0,(d-age*190)/40)))}break}
   case 10:{const distance=wrap(phase*15-snakeOrder.get(k.slot),RX_KEYS.length);
    a=distance<12?1-distance/12:0;break}
   case 11:{const band=wrap(x-phase*100,760);
    a=band<145?Math.sin(Math.PI*band/145):0;
    if(cfg.cycle)hue=x*.45-phase*35;break}
   case 12:{
    a=.17;
    for(const p of pulses){const age=(performance.now()-p.time)/1000,d=Math.hypot(px-p.x,py-p.y);
     if(age<1.2)a=Math.max(a,Math.exp(-age*3)*Math.exp(-d/34))}
    break
   }
   case 13:{const crest=136+75*Math.sin(x*.017-phase*2.5);
    a=Math.exp(-Math.pow((y-crest)/42,2));break}
   case 14:{const scan=wrap(phase*150,1276),head=scan>638?1276-scan:scan;
    a=Math.exp(-Math.pow((x-head)/52,2));break}
   case 15:{const angle=Math.atan2((y-136)*1.8,x-319);
    a=Math.pow(.5+.5*Math.cos(angle*4-phase*3),3);
    hue=angle*180/Math.PI-phase*45;break}
   case 16:{const fall=wrap(y-phase*75,360);
    a=fall<272?1:0;hue=fall*1.25+x*.1;break}
   case 17:{const dx=(x-319)/2.1,dy=y-136,angle=Math.atan2(dy,dx),radius=Math.hypot(dx,dy);
    const petals=65+25*Math.cos(angle*5),bloom=wrap(phase*48,150);
    a=Math.exp(-Math.pow((radius-bloom*petals/85)/20,2));
    hue=angle*180/Math.PI+radius*1.5-phase*35;break}
   case 18:{const dx=(x-319)/2.1,dy=y-136,angle=Math.atan2(dy,dx),radius=Math.hypot(dx,dy);
    const spiral=angle*3-radius*.045-phase*3;
    a=Math.pow(.5+.5*Math.cos(spiral),2);
    if(cfg.cycle)hue=angle*180/Math.PI+radius*1.6-phase*55;break}
   case 101:{
    const wave=Math.sin(x*.019+phase*1.7)+Math.sin(y*.047-x*.012-phase*1.3);
    a=.35+.65*(.5+.5*Math.sin(wave*2));
    if(cfg.cycle)hue=145+wave*55+x*.13+phase*14;
    break
   }
   case 102:{
    const col=Math.floor(x/38),offset=noise(col,7)*272;
    const drop=((phase*85+offset)%310+310)%310;
    const distance=drop-y;
    a=distance>=0&&distance<76?1-distance/76:.12;
    if(cfg.cycle)hue=105+noise(col,3)*65+phase*8;
    break
   }
   case 103:{
    const w=Math.cos(x*.047-phase*3)*Math.cos(y*.065+phase*2);
    a=.18+.82*(w+1)/2;
    if(cfg.cycle)hue=190+w*95+x*.25-phase*35;
    break
   }
  }
  // Single-color effects change together when color cycling is enabled.
  if(cfg.cycle&&hue===null)hue=phase*60;
  return [hue===null?rgb(cfg.color):spectrum(hue),a];
 }
 const shifted={'1':'!','2':'@','3':'#','4':'$','5':'%','6':'^','7':'&','8':'*','9':'(','0':')',
  '-':'_','=':'+','\x60':'~','[':'{',']':'}','\\':'|',';':':',"'":'"',',':'<','.':'>','/':'?'};
 const captions={Backspace:'← Backspace',Enter:'↵ Enter',LShift:'⇧ Shift',RShift:'⇧ Shift',
  LCtrl:'Ctrl',RCtrl:'Ctrl',LWin:'Win',LAlt:'Alt',FN:'Fn',Space:'',
  Up:'↑',Down:'↓',Left:'←',Right:'→',CapsLock:'Caps Lock',Insert:'Ins',Delete:'Del'};
 function KeyboardArt({legends=false,labels={}}){
  if(legends)return h('svg',{class:'keyboard-legends',viewBox:'0 0 638 272','aria-hidden':'true'},
   RX_KEYS.map(k=>{
    const cx=k.x+k.w/2,dual=labels[k.slot]?null:shifted[k.name],label=labels[k.slot]??captions[k.name]??k.name;
    const text=(s,y,size)=>h('text',{x:cx,y,'font-size':size,'text-anchor':'middle',
     'dominant-baseline':'middle',fill:'#d8dce1',stroke:'#121417','stroke-width':.45,
     'paint-order':'stroke','font-family':'Segoe UI, Arial, sans-serif','font-weight':600},s);
    return h('g',{key:k.slot},dual&&k.y>=70&&k.y<100?
     [text(dual,k.y+9,7.3),text(label,k.y+20,8.5)]:text(label.length>12?label.slice(0,11)+'…':label,k.y+k.h/2,
      Math.min(label.length>5?7.4:9,(k.w-3)/Math.max(1,label.length*.58))));
   }));
  return h('svg',{class:'keyboard-art',viewBox:'0 0 638 272','aria-hidden':'true'},
   h('defs',{},
    h('linearGradient',{id:'rx-case',x1:'0',y1:'0',x2:'0',y2:'1'},
     h('stop',{offset:'0%','stop-color':'#42464b'}),h('stop',{offset:'14%','stop-color':'#24272b'}),
     h('stop',{offset:'86%','stop-color':'#17191c'}),h('stop',{offset:'100%','stop-color':'#373a3e'})),
    h('linearGradient',{id:'rx-cap',x1:'0',y1:'0',x2:'0.12',y2:'1'},
     h('stop',{offset:'0%','stop-color':'#505459'}),h('stop',{offset:'38%','stop-color':'#373b40'}),
     h('stop',{offset:'100%','stop-color':'#26292d'})),
    h('linearGradient',{id:'rx-knob',x1:'0',y1:'0',x2:'1',y2:'1'},
     h('stop',{offset:'0%','stop-color':'#62666c'}),h('stop',{offset:'50%','stop-color':'#222529'}),
     h('stop',{offset:'100%','stop-color':'#45494f'}))),
   h('rect',{x:1,y:2,width:636,height:268,rx:11,fill:'url(#rx-case)',stroke:'#565a60','stroke-width':1.2}),
   h('rect',{x:7,y:8,width:624,height:252,rx:7,fill:'#15171a',stroke:'#292c30','stroke-width':1}),
   RX_KEYS.map(k=>h('g',{key:k.slot},
    h('rect',{x:k.x-2,y:k.y-2,width:k.w+4,height:k.h+5,rx:5,fill:'#0b0d0f',stroke:'#292c30','stroke-width':.6}),
    h('rect',{x:k.x,y:k.y,width:k.w,height:k.h+1,rx:4,fill:'#141619',stroke:'#111316','stroke-width':1}),
    h('rect',{x:k.x+1,y:k.y+.5,width:k.w-2,height:k.h-2.5,rx:3.4,fill:'url(#rx-cap)',stroke:'#555a60','stroke-width':.65}),
    h('path',{d:'M '+(k.x+4)+' '+(k.y+2)+' h '+Math.max(0,k.w-8),stroke:'#797e84',
     'stroke-width':.55,opacity:.55,'stroke-linecap':'round'}))),
   h('circle',{cx:598,cy:38,r:21,fill:'#101215',stroke:'#292c31','stroke-width':1}),
   h('circle',{cx:598,cy:37,r:18.5,fill:'url(#rx-knob)',stroke:'#777d85','stroke-width':1.2}),
   h('circle',{cx:598,cy:37,r:15.5,fill:'#2b2e33',stroke:'#45494f','stroke-width':.7}),
   [188,198,208].map(y=>h('rect',{x:584,y,width:10,height:3.3,rx:1.6,fill:'#101215',stroke:'#555a60','stroke-width':.7})));
 }
 function LedPreview({config,animate,onKeySelect,selectedSlots=[],labels={}}){
  const canvas=useRef(null),pulses=useRef([]),clock=useRef({id:config.id,elapsed:0});
  function addPulse(x,y){
   const now=performance.now();
   pulses.current=[...pulses.current.filter(p=>now-p.time<2200),{x,y,time:now}].slice(-32);
  }
  useEffect(()=>{
   const aliases={Escape:'Esc',Space:'Space',ControlLeft:'LCtrl',ControlRight:'RCtrl',
    ShiftLeft:'LShift',ShiftRight:'RShift',AltLeft:'LAlt',MetaLeft:'LWin',
    ArrowUp:'Up',ArrowDown:'Down',ArrowLeft:'Left',ArrowRight:'Right',
    Backquote:'`',Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']',Backslash:'\\',
    Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/'};
   const onKey=e=>{
    if(e.repeat||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName||''))return;
    const name=aliases[e.code]||e.code.replace(/^Key(?=[A-Z]$)/,'').replace(/^Digit(?=\d$)/,'');
    const k=RX_KEYS.find(k=>k.name===name);if(k)addPulse(k.x+k.w/2,k.y+k.h/2);
   };
   window.addEventListener('keydown',onKey);return ()=>window.removeEventListener('keydown',onKey);
  },[]);
  useEffect(()=>{
   const el=canvas.current,ctx=el?.getContext('2d');if(!ctx)return;
   if(clock.current.id!==config.id)clock.current={id:config.id,elapsed:0};
   let frame=0,last=-1;const start=performance.now(),elapsed=clock.current.elapsed;
   function resize(){
    const r=el.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,3);
    const w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));
    if(el.width!==w||el.height!==h){el.width=w;el.height=h;last=-1}
    if(!animate){cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)}
   }
   function draw(now){
    if(last<0||now-last>=32){
     last=now;ctx.setTransform(el.width/638,0,0,el.height/272,0,0);ctx.clearRect(0,0,638,272);
     if(config.id>0&&config.brightness>0){
      const t=(elapsed+(animate?Math.max(0,now-start):0))/1000,level=config.brightness/4;
      ctx.globalCompositeOperation='source-over';
      RX_KEYS.forEach((k,i)=>{
       const [c,power]=lightAt(k,i,t,config,pulses.current),alpha=Math.min(1,level*power);
       rounded(ctx,k.x+1.5,k.y+1,k.w-3,k.h-3,3);
       ctx.fillStyle=glowColor(c,.42*alpha);ctx.fill();
       ctx.strokeStyle=glowColor(c,.65*alpha);ctx.lineWidth=.8;ctx.stroke();
      });
      ctx.globalCompositeOperation='source-over';
     }
    }
    if(animate)frame=requestAnimationFrame(draw);
   }
   resize();if(animate)frame=requestAnimationFrame(draw);
   const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;
   observer?.observe(el);window.addEventListener('resize',resize);
   return ()=>{if(animate)clock.current.elapsed=elapsed+performance.now()-start;
    cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener('resize',resize)};
  },[config,animate]);
  return h('div',{class:'keyboard',
   onPointerDown:e=>{
    const r=e.currentTarget.getBoundingClientRect();
    addPulse((e.clientX-r.left)*638/r.width,(e.clientY-r.top)*272/r.height);
   }},
   h(KeyboardArt),
   RX_KEYS.map(k=>h('span',{key:k.slot,title:labels[k.slot]?k.name+' → '+labels[k.slot]:k.name,class:'key'+(selectedSlots.includes(k.slot)?' key-selected':''),
    role:onKeySelect?'button':undefined,tabIndex:onKeySelect?0:undefined,
    'aria-label':onKeySelect?k.name:undefined,'aria-pressed':onKeySelect?selectedSlots.includes(k.slot):undefined,
    onClick:onKeySelect?()=>onKeySelect(k.slot):undefined,
    onKeyDown:onKeySelect?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onKeySelect(k.slot)}}:undefined,
    style:{left:k.x/638*100+'%',top:k.y/272*100+'%',width:k.w/638*100+'%',height:k.h/272*100+'%'}})),
   h('canvas',{ref:canvas,width:1276,height:544,class:'led-canvas','aria-hidden':'true'}),
   h(KeyboardArt,{legends:true,labels}));
 }
 export default LedPreview;
