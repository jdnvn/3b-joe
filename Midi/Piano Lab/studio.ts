import {KITS,TONES} from './sounds';
export type Note={step:number;note:number;length:number;velocity:number};
export type Track={name:string;kind:'drums'|'keys'|'bass'|'audio';volume:number;mute:boolean;solo:boolean;notes:Note[];buffer?:AudioBuffer;sound:string;cutoff:number;resonance:number;attack:number;release:number;delay:number};
export const names=['Kick','Snare','Hat','Clap','Tom','Rim','Open hat','Ride'];
const params={cutoff:.85,resonance:.08,attack:0,release:.15,delay:0};
export const initialTracks=():Track[]=>[
 {...params,name:'Drums',kind:'drums',volume:.7,mute:false,solo:false,sound:'kit',notes:[0,8].map(step=>({step,note:0,length:1,velocity:.8})).concat([4,12].map(step=>({step,note:1,length:1,velocity:.7})),[0,2,4,6,8,10,12,14].map(step=>({step,note:2,length:1,velocity:.45})))},
 {...params,name:'Keys',kind:'keys',volume:.55,mute:false,solo:false,sound:'warm',notes:[]},
 {...params,name:'Bass',kind:'bass',volume:.5,mute:false,solo:false,sound:'round',notes:[]},
 {...params,name:'Guitar / audio',kind:'audio',volume:.7,mute:false,solo:false,sound:'clean',notes:[]}
];
export type Voice={release:(at?:number)=>void;stop:()=>void};
const noises=new WeakMap<BaseAudioContext,AudioBuffer>();
function noise(ctx:BaseAudioContext){let b=noises.get(ctx);if(!b){b=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);let seed=123456789;const data=b.getChannelData(0);for(let i=0;i<data.length;i++){seed=(1664525*seed+1013904223)>>>0;data[i]=seed/2147483648-1}noises.set(ctx,b)}return b}
export function voice(ctx:BaseAudioContext,out:AudioNode,track:Track,n:number,at:number,duration:number|null,velocity:number):Voice{
 const envelope=ctx.createGain();envelope.connect(out);const sources:(OscillatorNode|AudioBufferSourceNode)[]=[];const nodes:AudioNode[]=[envelope];let ended=0;let released=false;
 const register=(s:OscillatorNode|AudioBufferSourceNode)=>{sources.push(s);s.onended=()=>{s.disconnect();ended++;if(ended===sources.length)nodes.forEach(x=>x.disconnect())}};
 const stop=()=>{released=true;sources.forEach(s=>{try{s.stop()}catch{}});envelope.disconnect()};
 const peak=Math.max(.001,Math.min(1,velocity))*.22;
 if(track.kind==='drums'){
  const kit=KITS.find(x=>x.id===track.sound)??KITS[0];const len=(n===0?.3:n===2?.055:n===6?.36:n===7?.65:.18)*kit.decay;
  envelope.gain.setValueAtTime(peak,at);envelope.gain.exponentialRampToValueAtTime(.0001,at+len);
  if([0,4,5].includes(n)){const o=ctx.createOscillator();o.type=n===5?'triangle':'sine';o.frequency.setValueAtTime((n===0?155:n===4?240:650)*kit.pitch,at);o.frequency.exponentialRampToValueAtTime((n===0?44:n===4?105:370)*kit.pitch,at+len*.65);const g=ctx.createGain();g.gain.value=kit.body;nodes.push(g);o.connect(g).connect(envelope);register(o);o.start(at);o.stop(at+len+.02)}
  else {const s=ctx.createBufferSource();s.buffer=noise(ctx);const f=ctx.createBiquadFilter();f.type=n===3?'bandpass':'highpass';f.frequency.value=n===1?1000*kit.pitch:n===3?1600*kit.pitch:kit.hat;const g=ctx.createGain();g.gain.value=kit.noise*(n===2||n===6?.55:1);nodes.push(f,g);s.connect(f).connect(g).connect(envelope);register(s);s.start(at);s.stop(at+len+.02);
   if(n===1||n===7){const o=ctx.createOscillator();o.type=n===7?'square':'triangle';o.frequency.value=(n===7?2800:185)*kit.pitch;const b=ctx.createGain();b.gain.value=n===7?.04*kit.metal:.28*kit.body;nodes.push(b);o.connect(b).connect(envelope);register(o);o.start(at);o.stop(at+len+.02)}
  }return {release:()=>{},stop};
 }
 const p=TONES.find(x=>x.id===track.sound)??TONES[0];const attack=p.attack+track.attack*.9,release=p.release+track.release*1.5;
 const levelAt=(t:number)=>{const d=t-at;if(d<attack)return .0001+(peak-.0001)*Math.max(0,d/attack);if(d<attack+p.decay)return peak*Math.pow(p.sustain,(d-attack)/p.decay);return Math.max(.0001,peak*p.sustain)};
 envelope.gain.setValueAtTime(.0001,at);envelope.gain.linearRampToValueAtTime(peak,at+attack);envelope.gain.exponentialRampToValueAtTime(Math.max(.0001,peak*p.sustain),at+attack+p.decay);
 const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=p.cutoff;filter.Q.value=.5;filter.connect(envelope);nodes.push(filter);
 const frequency=440*2**((n-69)/12),norm=p.harmonics.reduce((a,b)=>a+b,0)*(p.detune?2:1);
 p.harmonics.forEach((level,i)=>{if(!level)return;for(const cents of p.detune?[-p.detune,p.detune]:[0]){const o=ctx.createOscillator();o.type=p.wave;o.frequency.value=frequency*(i+1);o.detune.value=cents;const g=ctx.createGain();g.gain.value=level/norm;nodes.push(g);o.connect(g).connect(filter);register(o);o.start(at);
 if(p.fm&&i===0){const mod=ctx.createOscillator(),depth=ctx.createGain();mod.frequency.value=frequency*2.01;depth.gain.setValueAtTime(frequency*p.fm,at);depth.gain.exponentialRampToValueAtTime(frequency*.04,at+p.decay);mod.connect(depth).connect(o.frequency);nodes.push(depth);register(mod);mod.start(at)}
 }});
 const finish=(time=ctx.currentTime)=>{if(released)return;released=true;const t=Math.max(time,at+.005);if(typeof envelope.gain.cancelAndHoldAtTime==='function')envelope.gain.cancelAndHoldAtTime(t);else{envelope.gain.cancelScheduledValues(t);envelope.gain.setValueAtTime(levelAt(t),t)}envelope.gain.exponentialRampToValueAtTime(.0001,t+release);sources.forEach(s=>s.stop(t+release+.02))};
 if(duration!==null)finish(at+Math.max(.04,duration));return {release:finish,stop};
}
type Strip={input:GainNode;volume:GainNode;filter:BiquadFilterNode;wet:GainNode;delay:DelayNode;nodes:AudioNode[]};
function strip(ctx:BaseAudioContext,out:AudioNode,t:Track,bpm:number):Strip{const input=ctx.createGain(),filter=ctx.createBiquadFilter(),volume=ctx.createGain(),delay=ctx.createDelay(2),feedback=ctx.createGain(),wet=ctx.createGain();filter.type='lowpass';input.connect(filter).connect(volume).connect(out);filter.connect(delay).connect(wet).connect(volume);delay.connect(feedback).connect(delay);feedback.gain.value=.28;const result={input,volume,filter,wet,delay,nodes:[input,filter,volume,delay,feedback,wet]};updateStrip(result,t,bpm,ctx.currentTime,!t.mute);return result}
function updateStrip(s:Strip,t:Track,bpm:number,at:number,audible:boolean){s.volume.gain.setTargetAtTime(audible?t.volume:0,at,.015);s.filter.frequency.setTargetAtTime(100*160**t.cutoff,at,.02);s.filter.Q.setTargetAtTime(.3+t.resonance*8,at,.02);s.wet.gain.setTargetAtTime(t.delay*.6,at,.02);s.delay.delayTime.setTargetAtTime(60/bpm*.75,at,.03)}
export type Arp={enabled:boolean;latch:boolean;rate:number;mode:'up'|'down'|'updown'|'random';octaves:number};
export const arpSequence=(notes:number[],octaves:number,mode:Arp['mode'])=>{const sorted=[...new Set(notes)].sort((a,b)=>a-b);const full=Array.from({length:octaves},(_,i)=>sorted.map(n=>n+12*i)).flat().filter(n=>n<=127);if(mode==='down')full.reverse();if(mode==='updown'&&full.length>2)full.push(...full.slice(1,-1).reverse());return full};
export class Studio{
 ctx:AudioContext|null=null;timer:number|null=null;tracks=initialTracks();bpm=92;click=false;masterVolume=.8;arp:Arp={enabled:false,latch:false,rate:4,mode:'up',octaves:1};arpTrack=1;onStep=(n:number)=>{};onArp=(note:number,track:number,step:number)=>{};
 private master:GainNode|null=null;private strips:Strip[]=[];private epoch=0;private next=0;private step=0;private nextArp=0;private arpIndex=0;private held=new Map<string,{note:number;track:number;velocity:number}>();private latched:number[]=[];private voices=new Map<string,Voice>();private scheduled=new Set<Voice>();private uiTimers=new Set<number>();
 async unlock(){if(!this.ctx){this.ctx=new AudioContext({latencyHint:'interactive'});const comp=this.ctx.createDynamicsCompressor();comp.connect(this.ctx.destination);this.master=this.ctx.createGain();this.master.connect(comp);this.strips=this.tracks.map(t=>strip(this.ctx!,this.master!,t,this.bpm));this.sync()}if(this.ctx.state==='suspended')await this.ctx.resume();this.ensureTimer();return this.ctx}
 sync(){if(!this.ctx)return;this.master?.gain.setTargetAtTime(this.masterVolume,this.ctx.currentTime,.015);this.strips.forEach((s,i)=>updateStrip(s,this.tracks[i],this.bpm,this.ctx!.currentTime,this.audible(this.tracks[i])))}
 audible(t:Track){return !t.mute&&(!this.tracks.some(x=>x.solo)||t.solo)}
 private ensureTimer(){if(this.timer===null)this.timer=window.setInterval(()=>this.schedule(),20)}
 playing=false;
 async start(){await this.unlock();if(this.playing)return;this.playing=true;this.step=0;this.next=this.ctx!.currentTime+.08;this.nextArp=this.next;this.arpIndex=0}
 private later(at:number,fn:()=>void){const token=this.epoch;const timer=window.setTimeout(()=>{this.uiTimers.delete(timer);if(token===this.epoch)fn()},Math.max(0,(at-this.ctx!.currentTime)*1000));this.uiTimers.add(timer)}
 private scheduledVoice(t:number,n:number,at:number,duration:number,velocity:number){const v=voice(this.ctx!,this.strips[t].input,this.tracks[t],n,at,duration,velocity);this.scheduled.add(v);this.later(at+duration+4,()=>this.scheduled.delete(v))}
 private schedule(){if(!this.ctx||this.ctx.state!=='running')return;const now=this.ctx.currentTime,dt=60/this.bpm/4;
 if(this.playing){if(this.next<now-.2)this.next=now+.03;while(this.next<now+.07){const at=this.next,s=this.step;this.tracks.forEach((t,i)=>{if(t.kind==='audio'){if(s===0&&t.buffer){const src=this.ctx!.createBufferSource();src.buffer=t.buffer;src.connect(this.strips[i].input);const v:Voice={release:()=>{},stop:()=>{try{src.stop()}catch{}}};this.scheduled.add(v);src.onended=()=>{src.disconnect();this.scheduled.delete(v)};src.start(at,0,Math.min(t.buffer.duration,dt*16))}}else t.notes.filter(n=>n.step===s).forEach(n=>this.scheduledVoice(i,n.note,at,n.length*dt,n.velocity))});if(this.click&&s%4===0){const o=this.ctx.createOscillator(),g=this.ctx.createGain();o.frequency.value=s===0?1400:1000;g.gain.setValueAtTime(.06,at);g.gain.exponentialRampToValueAtTime(.0001,at+.03);o.connect(g).connect(this.master!);o.start(at);o.stop(at+.04);o.onended=()=>{o.disconnect();g.disconnect()}}
 this.later(at,()=>this.onStep(s));this.next+=dt;this.step=(s+1)%16}}
 const held=[...this.held.values()].filter(x=>x.track===this.arpTrack).map(x=>x.note),notes=this.arp.latch?this.latched:held;
 if(this.arp.enabled&&notes.length){const seq=arpSequence(notes,this.arp.octaves,this.arp.mode);if(!seq.length)return;if(this.nextArp<now-.1)this.nextArp=now+.01;while(this.nextArp<now+.07){const at=this.nextArp,n=seq[this.arp.mode==='random'?Math.floor(Math.random()*seq.length):this.arpIndex++%seq.length],dur=60/this.bpm/this.arp.rate;this.scheduledVoice(this.arpTrack,n,at,dur*.7,.8);const s=this.playing?((this.step-1+Math.round((at-(this.next-dt))/dt))%16+16)%16:0;this.later(at,()=>this.onArp(n,this.arpTrack,s));this.nextArp+=dur}}
 else this.nextArp=now+.01;
 }
 async noteOn(id:string,note:number,track:number,velocity=.8){if(this.held.has(id))return;const entry={note,track,velocity};this.held.set(id,entry);if(this.arp.enabled&&track===this.arpTrack){const notes=[...this.held.values()].filter(x=>x.track===track).map(x=>x.note);this.latched=[...new Set(notes)];if(notes.length===1){this.arpIndex=0;this.nextArp=(this.ctx?.currentTime??0)+.015}}const ctx=await this.unlock();if(this.held.get(id)!==entry)return;if(this.arp.enabled&&track===this.arpTrack)return;if(this.voices.size>=48){const first=this.voices.keys().next().value;if(first)this.noteOff(first)}this.voices.set(id,voice(ctx,this.strips[track].input,this.tracks[track],note,ctx.currentTime,null,velocity))}
 noteOff(id:string){this.held.delete(id);this.voices.get(id)?.release();this.voices.delete(id)}
 async hit(track:number,note:number,velocity=.8){const token=this.epoch;const ctx=await this.unlock();if(token!==this.epoch)return;this.scheduledVoice(track,note,ctx.currentTime,.5,velocity)}
 setArp(arp:Arp,track:number){if(arp.enabled!==this.arp.enabled||track!==this.arpTrack){this.releaseInputs();this.latched=[]}if(!arp.latch)this.latched=[];this.arp={...arp};this.arpTrack=track;this.nextArp=(this.ctx?.currentTime??0)+.015;this.arpIndex=0}
 releaseInputs(){this.held.clear();this.latched=[];this.voices.forEach(v=>v.release());this.voices.clear()}
 releaseDevice(prefix:string){[...this.held.keys()].filter(k=>k.startsWith(prefix)).forEach(k=>this.noteOff(k));this.latched=[]}
 stop(){this.playing=false;this.epoch++;this.uiTimers.forEach(t=>clearTimeout(t));this.uiTimers.clear();this.scheduled.forEach(v=>v.stop());this.scheduled.clear();this.releaseInputs();this.onStep(-1)}
 async export(){const tracks=this.tracks.map(t=>({...t,notes:t.notes.map(n=>({...n}))})),bpm=this.bpm,dt=60/bpm/4;const ctx=new OfflineAudioContext(2,Math.ceil(44100*(dt*64+4)),44100);const master=ctx.createGain(),comp=ctx.createDynamicsCompressor();master.gain.value=this.masterVolume;master.connect(comp).connect(ctx.destination);const hasSolo=tracks.some(t=>t.solo);const strips=tracks.map(t=>strip(ctx,master,{...t,mute:t.mute||(hasSolo&&!t.solo)},bpm));for(let s=0;s<64;s++)tracks.forEach((t,i)=>{const at=s*dt;if(t.kind==='audio'){if(s%16===0&&t.buffer){const src=ctx.createBufferSource();src.buffer=t.buffer;src.connect(strips[i].input);src.start(at,0,Math.min(t.buffer.duration,dt*16))}}else t.notes.filter(n=>n.step===s%16).forEach(n=>voice(ctx,strips[i].input,t,n.note,at,n.length*dt,n.velocity))});return wav(await ctx.startRendering())}
 dispose(){this.stop();if(this.timer!==null)clearInterval(this.timer);this.timer=null;this.strips.forEach(s=>s.nodes.forEach(n=>n.disconnect()));void this.ctx?.close()}
}
export function wav(buffer:AudioBuffer){const channels=buffer.numberOfChannels,data=new ArrayBuffer(44+buffer.length*channels*2),v=new DataView(data);const text=(p:number,s:string)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i))};text(0,'RIFF');v.setUint32(4,data.byteLength-8,true);text(8,'WAVE');text(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,buffer.sampleRate,true);v.setUint32(28,buffer.sampleRate*channels*2,true);v.setUint16(32,channels*2,true);v.setUint16(34,16,true);text(36,'data');v.setUint32(40,data.byteLength-44,true);for(let i=0;i<buffer.length;i++)for(let c=0;c<channels;c++){const s=Math.max(-1,Math.min(1,buffer.getChannelData(c)[i]));v.setInt16(44+(i*channels+c)*2,s<0?s*32768:s*32767,true)}return new Blob([data],{type:'audio/wav'})}
export function download(blob:Blob,name:string){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)}
