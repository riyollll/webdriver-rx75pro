// Wireless adapter based on the OpenKey CDev3632 protocol reference (MIT).
// RX75 identification is checked against the vendor's RX75 KB.ini Psd value.
const RxProtocol = (() => {
 const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
 const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(' ');
 const checksum = p => (0x13 + p.slice(0,18).reduce((a,b) => a+b,0)) & 255;
 const packet = (cmd, total=1, index=0, data=[], sub=0) => {
  const p = new Uint8Array(19);
  p.set([cmd,total,index,(sub<<4)|data.length]); p.set(data,4); p[18]=checksum(p);
  return p;
 };
 const parse = p => {
  if(p.length!==19 || checksum(p)!==p[18] || (p[3]&15)>14) return null;
  return {cmd:p[0], total:p[1]&127, error:!!(p[1]&128), index:p[2],
   sub:p[3]>>4, data:p.slice(4,4+(p[3]&15))};
 };
 const channel = c => c.usagePage===0xff02 && c.usage===2 &&
  c.inputReports?.some(r=>r.reportId===0x13) &&
  c.outputReports?.some(r=>r.reportId===0x13);
 const flatten = cs => cs.flatMap(c=>[c,...flatten(c.children||[])]);
 const hasChannel = d => flatten(d.collections).some(channel);
 const wireless = d => d.vendorId===0x3554 && [0xfa07,0xfa08,0xfa09].includes(d.productId);
 class Session {
  constructor(d) {
   this.d=d; this.bt=d.productId!==0xfa09; this.queue=[]; this.lastWrite=0;
   this.listener=e=>{
    if(e.reportId!==0x13)return;
    const r=parse(new Uint8Array(e.data.buffer,e.data.byteOffset,e.data.byteLength));
    if(r){this.queue.push(r);if(this.queue.length>512)this.queue.shift()}
   };
   d.addEventListener('inputreport',this.listener);
  }
  close(){this.d.removeEventListener('inputreport',this.listener);this.queue=[]}
  async send(p){await this.d.sendReport(0x13,p)}
  async next(cmd,ms){
   const end=Date.now()+ms;
   while(Date.now()<end){
    const i=this.queue.findIndex(r=>r.cmd===cmd);
    if(i>=0)return this.queue.splice(i,1)[0];
    if(!this.d.opened)throw Error('Keyboard disconnected');
    await sleep(5);
   }
   return null;
  }
  async read(cmd,sub=0){
   if(![0x4a,0x44,0x49,0x42,0x41].includes(cmd) && !(cmd===0x05 && !this.bt))
    throw Error('Unsupported read');
   if(this.lastWrite)await sleep(Math.max(0,(this.bt?450:250)-(Date.now()-this.lastWrite)));
   const parts=new Map();let total=0,stall=0;
   for(let attempt=0;attempt<(this.bt?24:4) && stall<8;attempt++){
    const before=parts.size;
    if(attempt && this.bt && cmd!==0x4a){
     for(let s=0;s<attempt%4;s++)await this.send(packet(0x4a));
     await sleep(15+(attempt*13)%35);
    }
    this.queue=[];await this.send(packet(cmd,1,0,[],sub));
    const end=Date.now()+1000;let got=false;
    while(Date.now()<end){
     const r=await this.next(cmd,Math.min(got?250:1000,end-Date.now()));
     if(!r)break;
     if(r.error)throw Error('Keyboard rejected read '+cmd.toString(16));
     if(!r.total || r.index>=r.total || r.sub!==sub)continue;
     if(total && total!==r.total){parts.clear()}
     total=r.total;got=true;parts.set(r.index,r.data);
     if(parts.size===total){
      const out=[];for(let i=0;i<total;i++){if(!parts.has(i))throw Error('Missing packet');out.push(...parts.get(i))}
      return out;
     }
    }
    stall=parts.size>before?0:stall+1;
    if(!got&&!this.bt&&!total)break;
   }
   throw Error('Incomplete Bluetooth/receiver response '+cmd.toString(16)+' ('+parts.size+'/'+(total||'?')+')');
  }
  async write(cmd,data){
   if(![0x02,0x04,0x09].includes(cmd))throw Error('Unsupported write');
   const total=Math.ceil(data.length/14);
   for(let i=0;i<total;i++){
    const p=packet(cmd,total,i,data.slice(i*14,(i+1)*14));let ok=false;
    for(let retry=0;retry<5;retry++){
     if(retry)await sleep(80*retry);
     this.queue=[];await this.send(p);
     const end=Date.now()+1000;
     while(Date.now()<end){
      const r=await this.next(cmd,Math.min(300,end-Date.now()));
      if(!r)break;
      if(r.index!==i)continue;
      if(r.error)throw Error('Keyboard rejected packet '+i);
      ok=true;break;
     }
     if(ok)break;
    }
    if(!ok)throw Error('No acknowledgement for packet '+i);
    await sleep(15);
   }
   this.lastWrite=Date.now();
  }
 }

 return {Session,hasChannel,wireless,hex};
})();
export default RxProtocol;
