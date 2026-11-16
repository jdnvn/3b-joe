import {useEffect,useRef,useState} from 'react';
const PREFIX='music-studio:hN5k4i87T5uv:';
export function readPreference<T>(key:string,fallback:T,valid:(x:unknown)=>boolean):T{try{const value=JSON.parse(localStorage.getItem(PREFIX+key)??'null');return valid(value)?value:fallback}catch{return fallback}}
export function savePreference(key:string,value:unknown){try{localStorage.setItem(PREFIX+key,JSON.stringify(value))}catch{/* Preferences remain available for the current session if storage is blocked. */}}
export type KnobBinding={device:string;channel:number;cc:number;mode:'absolute'|'relative'};
export const CONTROLS=['Track volume','Brightness','Resonance','Attack','Release','Delay','Arp rate','Master volume'];
const validBinding=(x:any)=>x&&typeof x.device==='string'&&Number.isInteger(x.channel)&&x.channel>=0&&x.channel<16&&Number.isInteger(x.cc)&&x.cc>=0&&x.cc<120&&['absolute','relative'].includes(x.mode);
const validPads=(x:any)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.values(x).every(v=>Number.isInteger(v)&&Number(v)>=0&&Number(v)<8);
export function useController(callbacks:{onNote:(id:string,note:number,velocity:number)=>void;onOff:(id:string)=>void;onDrum:(note:number,velocity:number)=>void;onControl:(slot:number,value:number,relative:boolean)=>void;onDisconnect:(prefix:string)=>void;onMessage:(s:string)=>void}){
 const cb=useRef(callbacks);cb.current=callbacks;
 const [auto,setAuto]=useState(()=>readPreference('auto-midi',false,x=>typeof x==='boolean'));
 const [devices,setDevices]=useState<string[]>([]);const [status,setStatus]=useState('Not connected');
 const [pads,setPads]=useState<Record<string,number>>(()=>readPreference('pads',{},validPads));
 const [bindings,setBindings]=useState<(KnobBinding|null)[]>(()=>readPreference('knobs',Array(8).fill(null),x=>Array.isArray(x)&&x.length===8&&x.every(v=>v===null||validBinding(v))));
 const [learn,setLearn]=useState<{kind:'pad'|'knob';index:number}|null>(null);const [mode,setMode]=useState<'absolute'|'relative'>('absolute');
 const [lastCC,setLastCC]=useState('No controller messages yet');
 const state=useRef({pads,bindings,learn,mode});state.current={pads,bindings,learn,mode};
 const access=useRef<any>(null),ports=useRef<any[]>([]),pending=useRef(false),mounted=useRef(true);
 useEffect(()=>savePreference('auto-midi',auto),[auto]);useEffect(()=>savePreference('pads',pads),[pads]);useEffect(()=>savePreference('knobs',bindings),[bindings]);
 const message=(d:any,e:any)=>{const data=e.data;if(!data||data.length<3)return;const [raw,n,v]=data,cmd=raw&240,channel=raw&15;const id=`midi:${d.id}:${channel}:${n}`,key=`${d.id}:${channel}:${n}`;const s=state.current;
  if(cmd===176){if(n===120||n===123){cb.current.onDisconnect(`midi:${d.id}:${channel}:`);return}setLastCC(`Channel ${channel+1} · CC ${n} · ${v}`);
   if(s.learn?.kind==='knob'){if(n>=120){cb.current.onMessage('Use a knob sending CC 0–119, not a MIDI channel-mode command.');return}const slot=s.learn.index;setBindings(prev=>prev.map((b,i)=>i===slot?{device:d.id,channel,cc:n,mode:s.mode}:b?.device===d.id&&b.channel===channel&&b.cc===n?null:b));state.current={...s,learn:null};setLearn(null);cb.current.onMessage(`${CONTROLS[slot]} assigned. Move the knob again to change it.`);return}
   s.bindings.forEach((b,i)=>{if(b?.device===d.id&&b.channel===channel&&b.cc===n){const delta=v===0||v===64?0:v<64?v:v-128;cb.current.onControl(i,b.mode==='relative'?delta/127:v/127,b.mode==='relative')}});return;
  }
  if(cmd===128||(cmd===144&&v===0)){cb.current.onOff(id);return}
  if(cmd!==144)return;
  if(s.learn?.kind==='pad'){const drum=s.learn.index;setPads(prev=>{const next=Object.fromEntries(Object.entries(prev).filter(([,value])=>value!==drum));return {...next,[key]:drum}});state.current={...s,learn:null};setLearn(null);cb.current.onDrum(drum,v/127);cb.current.onMessage('Pad assigned.');return}
  const mapped=s.pads[key];if(mapped!==undefined||channel===9){const gm:Record<number,number>={35:0,36:0,38:1,40:1,42:2,44:2,39:3,41:4,43:4,45:4,37:5,46:6,51:7,59:7};cb.current.onDrum(mapped??gm[n]??n%8,v/127)}else cb.current.onNote(id,n,v/127);
 };
 const bind=()=>{if(!mounted.current||!access.current)return;const inputs=([...access.current.inputs.values()] as any[]).filter(d=>d.state==='connected');ports.current.forEach(d=>{d.onmidimessage=null;if(!inputs.some(x=>x.id===d.id))cb.current.onDisconnect(`midi:${d.id}:`)});ports.current=inputs;inputs.forEach(d=>{d.onmidimessage=(e:any)=>message(d,e)});setDevices(inputs.map(d=>d.name||'MIDI input'));setStatus(inputs.length?'Connected':'Waiting for a device')};
 async function connect(automatic=false){if(pending.current)return;if(!(navigator as any).requestMIDIAccess){setStatus('MIDI unsupported');if(!automatic)cb.current.onMessage('MIDI requires Chrome or Edge. On-screen instruments remain available.');return}if(access.current){bind();return}pending.current=true;setStatus('Connecting…');try{if(automatic){let permitted=false;try{const result=await navigator.permissions.query({name:'midi',sysex:false} as any);permitted=result.state==='granted'}catch{}if(!permitted){setStatus('Permission required');cb.current.onMessage('Select Connect MIDI once to grant permission. Auto-connect will use that permission on future visits.');return}}
 const a=await (navigator as any).requestMIDIAccess({sysex:false});if(!mounted.current)return;access.current=a;a.onstatechange=bind;bind();cb.current.onMessage(automatic?'MIDI reconnected. Click Enable audio if sound is blocked.':'MIDI connected. Assign pads and knobs in MIDI controls.');}catch(e){if(mounted.current){setStatus('Permission unavailable');cb.current.onMessage('MIDI connection failed: '+(e as Error).message)}}finally{pending.current=false}}
 useEffect(()=>{mounted.current=true;if(auto)void connect(true);return()=>{mounted.current=false;if(access.current)access.current.onstatechange=null;ports.current.forEach(d=>{d.onmidimessage=null;cb.current.onDisconnect(`midi:${d.id}:`);void d.close?.()})}},[]);
 return {auto,setAuto,devices,status,connect,learn,setLearn,bindings,mode,setMode,lastCC,clearBindings:()=>setBindings(Array(8).fill(null))};
}
