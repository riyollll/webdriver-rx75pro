// Workspace conversion for the documented BY Tech matrix layout. This does not
// write to a device. Unknown entries and trailing bytes remain unchanged.
const keyboard = {
  Enter:0x28, Escape:0x29, Backspace:0x2a, Tab:0x2b, Space:0x2c, Minus:0x2d,
  Equal:0x2e, BracketLeft:0x2f, BracketRight:0x30, Backslash:0x31, Semicolon:0x33,
  Quote:0x34, Backquote:0x35, Comma:0x36, Period:0x37, Slash:0x38, CapsLock:0x39,
  Insert:0x49, Home:0x4a, PageUp:0x4b, Delete:0x4c, End:0x4d, PageDown:0x4e,
  ArrowRight:0x4f, ArrowLeft:0x50, ArrowDown:0x51, ArrowUp:0x52
};
for (let i=0;i<26;i++) keyboard['Key'+String.fromCharCode(65+i)]=4+i;
for (let i=1;i<=9;i++) keyboard['Digit'+i]=0x1d+i;
keyboard.Digit0=0x27;
for (let i=1;i<=12;i++) keyboard['F'+i]=0x39+i;
const modifiers=['ControlLeft','ShiftLeft','AltLeft','MetaLeft','ControlRight','ShiftRight','AltRight','MetaRight'];
const media={MediaPlayPause:0xcd,MediaTrackNext:0xb5,MediaTrackPrevious:0xb6,AudioVolumeMute:0xe2,
  AudioVolumeUp:0xe9,AudioVolumeDown:0xea,ScreenBrightnessUp:0x6f,ScreenBrightnessDown:0x70};
const mouse={MouseLeft:1,MouseRight:2,MouseMiddle:3,MouseBack:4,MouseForward:5,WheelUp:8,WheelDown:9};
const lookup=(table,n)=>Object.entries(table).find(([,v])=>v===n)?.[0];
export function slotForCode(code, keys) {
  const aliases={Escape:'Esc',ControlLeft:'LCtrl',ControlRight:'RCtrl',ShiftLeft:'LShift',ShiftRight:'RShift',
    AltLeft:'LAlt',AltRight:'RAlt',MetaLeft:'LWin',Space:'Space',ArrowUp:'Up',ArrowDown:'Down',
    ArrowLeft:'Left',ArrowRight:'Right',Backquote:'`',Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']',
    Backslash:'\\',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/'};
  const name=aliases[code]??code.replace(/^Key(?=[A-Z]$)/,'').replace(/^Digit(?=\d$)/,'');
  return keys.find(k=>k.name===name)?.slot;
}
export function validLayer(raw) {
  return Array.isArray(raw) && (raw.length===504 || raw.length===512) &&
    raw.every(b=>Number.isInteger(b)&&b>=0&&b<=255) &&
    (raw.length!==512 || raw[510]===0x5a&&raw[511]===0xa5);
}
export function decodeLayer(raw, slots) {
  if(!validLayer(raw))throw Error('Format layer belum dikenal.');
  const actions={};let unknown=0;
  for(const slot of slots){
    if(!Number.isInteger(slot)||slot<0||slot>=126)continue;
    const at=slot*4,type=raw[at],param=raw[at+1],code=(raw[at+2]<<8)|raw[at+3];
    let value;
    if(type===0&&param===0&&code===0)value='Disable';
    else if(type===0&&code<=255){
      const mods=modifiers.filter((_,i)=>param&(1<<i)),key=lookup(keyboard,code);
      if(key&&mods.length)value='combo:'+ [...mods,key].join('+');
      else if(key)value=key;
      else if(code===0&&mods.length===1)value=mods[0];
      else if(code===0&&mods.length>1)value='combo:'+mods.join('+');
    }else if(type===2&&param===0)value=lookup(media,code);
    else if(type===1&&code===0x100)value=lookup(mouse,param);
    if(value)actions[slot]=value;else unknown++;
  }
  return {actions,unknown};
}
function encode(value){
  if(value==='Disable')return [0,0,0,0];
  if(Object.hasOwn(keyboard,value))return [0,0,0,keyboard[value]];
  const mod=modifiers.indexOf(value);if(mod>=0)return [0,1<<mod,0,0];
  if(value.startsWith('combo:')){
    const parts=value.slice(6).split('+');let mask=0,key=0;
    for(const part of parts){const i=modifiers.indexOf(part);
      if(i>=0)mask|=1<<i;else if(Object.hasOwn(keyboard,part)&&!key)key=keyboard[part];else return null;}
    return mask?[0,mask,0,key]:null;
  }
  if(Object.hasOwn(media,value)){const n=media[value];return [2,0,n>>8,n&255]}
  if(Object.hasOwn(mouse,value))return [1,mouse[value],1,0];
  return null;
}
export function prepareLayer(raw, actions){
  if(!validLayer(raw))throw Error('Cadangan layer belum tersedia atau format tidak dikenal.');
  const bytes=[...raw],unsupported=[];
  for(const [key,value] of Object.entries(actions)){
    const slot=Number(key),encoded=typeof value==='string'?encode(value):null;
    if(!Number.isInteger(slot)||slot<0||slot>=126||!encoded){unsupported.push(key);continue}
    bytes.splice(slot*4,4,...encoded);
  }
  return {bytes,unsupported};
}
