export type Note = {step:number; note:number; length:number; velocity:number};
export type Track = {name:string; kind:'drums'|'keys'|'bass'|'audio'; volume:number; mute:boolean; solo:boolean; notes:Note[]; buffer?:AudioBuffer; sound:string};
export const names=['Kick','Snare','Hat','Clap','Tom','Rim','Open hat','Ride'];
export const initialTracks=():Track[]=>[
 {name:'Pocket drums',kind:'drums',volume:.7,mute:false,solo:false,sound:'kit',notes:[0,8].map(step=>({step,note:0,length:1,velocity:.8})).concat([4,12].map(step=>({step,note:1,length:1,velocity:.7})),[0,2,4,6,8,10,12,14].map(step=>({step,note:2,length:1,velocity:.45})))},
 {name:'Warm keys',kind:'keys',volume:.55,mute:false,solo:false,sound:'warm',notes:[]},
 {name:'Low end',kind:'bass',volume:.5,mute:false,solo:false,sound:'round',notes:[]},
 {name:'Guitar / audio',kind:'audio',volume:.7,mute:false,solo:false,sound:'clean',notes:[]}
];
export function voice(ctx:BaseAudioContext,out:AudioNode,kind:string,n:number,at:number,duration:number,velocity:number,sound='warm') {
 const g=ctx.createGain();g.connect(out); const peak=Math.max(.001,velocity)*.22;
 if(kind==='drums' && ![0,4,5].includes(n)){
 const source=ctx.createBufferSource();const b=ctx.createBuffer(1,ctx.sampleRate*.6,ctx.sampleRate);const a=b.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
 source.buffer=b;const f=ctx.createBiquadFilter();f.type='highpass';f.frequency.value=n===1?1200:n===3?1800:6500;
 const len=n===2?.06:n===6||n===7?.4:.17;g.gain.setValueAtTime(peak,at);g.gain.exponentialRampToValueAtTime(.0001,at+len);source.connect(f).connect(g);source.start(at);source.stop(at+len+.01);source.onended=()=>{source.disconnect();f.disconnect();g.disconnect()};return;
 }
 const o=ctx.createOscillator();o.type=kind==='bass'?'triangle':sound==='organ'?'triangle':sound==='bright'?'sawtooth':'sine';
 const freq=440*2**((n-69)/12);o.frequency.setValueAtTime(kind==='drums'?(n===0?150:n===4?230:500):freq,at);
 if(kind==='drums')o.frequency.exponentialRampToValueAtTime(n===0?45:100,at+.15);
 const len=kind==='drums'?.25:Math.max(.06,duration);g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(peak,at+.008);g.gain.exponentialRampToValueAtTime(.0001,at+len);o.connect(g);o.start(at);o.stop(at+len+.02);o.onended=()=>{o.disconnect();g.disconnect()};
}
export function wav(buffer:AudioBuffer){const channels=buffer.numberOfChannels;const data=new ArrayBuffer(44+buffer.length*channels*2);const v=new DataView(data);const text=(p:number,s:string)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i))};text(0,'RIFF');v.setUint32(4,data.byteLength-8,true);text(8,'WAVE');text(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,buffer.sampleRate,true);v.setUint32(28,buffer.sampleRate*channels*2,true);v.setUint16(32,channels*2,true);v.setUint16(34,16,true);text(36,'data');v.setUint32(40,data.byteLength-44,true);for(let i=0;i<buffer.length;i++)for(let c=0;c<channels;c++){const s=Math.max(-1,Math.min(1,buffer.getChannelData(c)[i]));v.setInt16(44+(i*channels+c)*2,s<0?s*32768:s*32767,true)}return new Blob([data],{type:'audio/wav'})}
export function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)}
export class Studio {
 ctx:AudioContext|null=null; bus:GainNode|null=null; timer:number|null=null; tracks:Track[]=initialTracks();bpm=92;step=0;next=0;epoch=0;click=false;onStep=(n:number)=>{};sources:AudioBufferSourceNode[]=[];
 async unlock(){if(!this.ctx){this.ctx=new AudioContext();this.bus=this.ctx.createGain();const comp=this.ctx.createDynamicsCompressor();this.bus.connect(comp).connect(this.ctx.destination)}await this.ctx.resume();return this.ctx}
 audible(t:Track){return !t.mute&&(!this.tracks.some(x=>x.solo)||t.solo)}
 playTrack(ctx:BaseAudioContext,out:AudioNode,t:Track,step:number,at:number,dt:number){if(!this.audible(t))return;const g=ctx.createGain();g.gain.value=t.volume;g.connect(out);
 if(t.kind==='audio'){if(step===0&&t.buffer){const s=ctx.createBufferSource();s.buffer=t.buffer;s.connect(g);s.start(at,0,Math.min(t.buffer.duration,dt*16));s.onended=()=>{s.disconnect();g.disconnect()};if(ctx===this.ctx)this.sources.push(s)}else g.disconnect();return}
 const notes=t.notes.filter(n=>n.step===step);notes.forEach(n=>voice(ctx,g,t.kind,n.note,at,n.length*dt,n.velocity,t.sound));if(ctx===this.ctx)setTimeout(()=>g.disconnect(),(Math.max(1,...notes.map(n=>n.length))*dt+1)*1000);
 }
 async start(){await this.unlock();if(this.timer!==null)return;this.step=0;this.next=this.ctx!.currentTime+.1;const token=++this.epoch;this.timer=window.setInterval(()=>{const ctx=this.ctx!;if(this.next<ctx.currentTime-.2)this.next=ctx.currentTime+.05;while(this.next<ctx.currentTime+.1){const at=this.next;const step=this.step;const dt=60/this.bpm/4;this.tracks.forEach(t=>this.playTrack(ctx,this.bus!,t,step,at,dt));if(this.click&&step%4===0)voice(ctx,this.bus!,'keys',step===0?96:89,at,.035,.3);setTimeout(()=>{if(this.epoch===token)this.onStep(step)},Math.max(0,(at-ctx.currentTime)*1000));this.step=(step+1)%16;this.next+=dt}},25)}
 stop(){this.epoch++;if(this.timer!==null)clearInterval(this.timer);this.timer=null;this.sources.forEach(s=>{try{s.stop()}catch{}});this.sources=[];this.onStep(-1);if(this.bus&&this.ctx){this.bus.gain.setValueAtTime(0,this.ctx.currentTime);const old=this.bus;this.bus=this.ctx.createGain();const c=this.ctx.createDynamicsCompressor();this.bus.connect(c).connect(this.ctx.destination);setTimeout(()=>old.disconnect(),500)}}
 async hit(track:number,note:number,velocity=.8){const ctx=await this.unlock();const t=this.tracks[track];voice(ctx,this.bus!,t.kind,note,ctx.currentTime,.5,velocity*t.volume,t.sound)}
 async export(){const dt=60/this.bpm/4;const ctx=new OfflineAudioContext(2,Math.ceil(44100*(dt*16*4+1)),44100);const comp=ctx.createDynamicsCompressor();comp.connect(ctx.destination);for(let s=0;s<64;s++)this.tracks.forEach(t=>this.playTrack(ctx,comp,t,s%16,s*dt,dt));return wav(await ctx.startRendering())}
}
