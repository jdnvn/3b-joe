export type Tone = {
  id: string; name: string; group: string; wave: OscillatorType;
  attack: number; decay: number; sustain: number; release: number;
  cutoff: number; detune: number; harmonics: number[]; fm: number;
};
function tone(id:string,name:string,group:string,wave:OscillatorType,attack:number,decay:number,sustain:number,release:number,cutoff:number,detune=0,harmonics=[1],fm=0):Tone {
  return {id,name,group,wave,attack,decay,sustain,release,cutoff,detune,harmonics,fm};
}
/** Original synthesized presets. These are not sampled acoustic instruments. */
export const TONES:Tone[] = [
  tone('warm','Soft keys','Keys','sine',.008,.8,.18,.3,5200,0,[1,.26,.08]),
  tone('bright-keys','Bright keys','Keys','triangle',.004,.6,.12,.18,10000,0,[1,.22,.12]),
  tone('felt','Muted keys','Keys','triangle',.025,.65,.08,.25,1800,0,[1,.15]),
  tone('tine','Tine electric','Keys','sine',.005,1.1,.14,.4,6500,0,[1,.12],1.6),
  tone('reed','Reed electric','Keys','triangle',.006,.8,.24,.3,3200,0,[1,.3],.5),
  tone('fm-keys','FM electric','Keys','sine',.003,.75,.15,.35,11000,0,[1],3.5),
  tone('clav','Clavinet-style','Keys','sawtooth',.002,.18,.06,.08,3800,0,[1,.1]),
  tone('organ','Drawbar organ','Organs','sine',.018,.1,.85,.1,10000,0,[1,.55,.35,.15]),
  tone('church','Full organ','Organs','sine',.07,.3,.9,.4,9000,0,[1,.7,.5,.4,.1]),
  tone('combo','Combo organ','Organs','square',.01,.1,.7,.09,3600),
  tone('glass','Glass bell','Bells','sine',.002,1.7,.025,.9,12000,0,[1,.08],5),
  tone('music-box','Music box','Bells','sine',.002,1.1,.02,.5,13000,0,[1,.05,.23],2.1),
  tone('vibes','Vibraphone-style','Bells','sine',.006,1.3,.07,.6,6000,4,[1,.08],.7),
  tone('marimba','Wood mallet','Bells','sine',.002,.28,.025,.12,3500,0,[1,0,.3]),
  tone('nylon','Nylon pluck','Plucks','triangle',.003,.45,.03,.15,3100,0,[1,.2]),
  tone('steel','Metal pluck','Plucks','sawtooth',.002,.55,.025,.22,7600,3,[1,.1]),
  tone('kalimba','Thumb pluck','Plucks','sine',.002,.6,.025,.16,8000,0,[1,0,.25],1.2),
  tone('short-pluck','Short synth pluck','Plucks','square',.002,.18,.02,.08,1800),
  tone('bright','Saw lead','Leads','sawtooth',.006,.2,.65,.15,7000,8),
  tone('square','Square lead','Leads','square',.009,.18,.55,.12,5400),
  tone('soft-lead','Soft lead','Leads','triangle',.04,.25,.6,.3,2800,5),
  tone('fm-lead','FM lead','Leads','sine',.008,.25,.55,.2,8500,0,[1],2.8),
  tone('analog-pad','Analog pad','Pads','sawtooth',.6,.6,.65,1.4,1700,12),
  tone('air','Air pad','Pads','triangle',.8,.5,.6,1.8,4000,9,[1,.15]),
  tone('strings','String-style pad','Pads','sawtooth',.35,.7,.75,.9,2900,7),
  tone('hollow','Hollow pad','Pads','sine',.45,.6,.7,1.3,3400,6,[1,0,.4]),
  tone('sub','Sub bass','Bass','sine',.008,.25,.75,.12,450),
  tone('round','Round bass','Bass','triangle',.006,.35,.55,.16,1500),
  tone('rubber','Rubber bass','Bass','square',.005,.25,.35,.12,950),
  tone('acid','Acid bass','Bass','sawtooth',.003,.16,.28,.09,2200),
  tone('picked','Picked bass','Bass','triangle',.003,.4,.12,.12,2800,0,[1,.35]),
  tone('wide-bass','Wide bass','Bass','sawtooth',.01,.3,.6,.2,1200,10)
];
export type Kit = {id:string;name:string;pitch:number;decay:number;noise:number;body:number;hat:number;metal:number};
export const KITS:Kit[] = [
 {id:'kit',name:'Studio',pitch:1,decay:1,noise:1,body:1,hat:6800,metal:1},
 {id:'808',name:'808-style',pitch:.8,decay:1.9,noise:.7,body:1.3,hat:8200,metal:1.2},
 {id:'909',name:'909-style',pitch:1.12,decay:.95,noise:1.2,body:1.2,hat:6200,metal:1.5},
 {id:'lofi',name:'Lo-fi',pitch:.82,decay:.75,noise:.8,body:.85,hat:3400,metal:.55},
 {id:'dry',name:'Dry',pitch:1.05,decay:.45,noise:.8,body:.9,hat:7400,metal:.6},
 {id:'tape',name:'Tape',pitch:.93,decay:1.1,noise:.65,body:1.1,hat:4200,metal:.7},
 {id:'electro',name:'Electro',pitch:1.3,decay:.7,noise:.7,body:1.4,hat:9000,metal:2},
 {id:'deep',name:'Deep',pitch:.63,decay:1.65,noise:.8,body:1.4,hat:5500,metal:.7},
 {id:'brush',name:'Brush-style',pitch:.95,decay:1.55,noise:.65,body:.45,hat:3800,metal:.35},
 {id:'crisp',name:'Crisp',pitch:1.16,decay:.7,noise:1.1,body:.75,hat:10000,metal:1.2},
 {id:'industrial',name:'Industrial',pitch:.72,decay:1.4,noise:1.3,body:1.1,hat:2600,metal:2.4},
 {id:'minimal',name:'Minimal',pitch:1.4,decay:.32,noise:.65,body:.8,hat:8500,metal:.5}
];
export const soundName=(id:string)=>TONES.find(x=>x.id===id)?.name??KITS.find(x=>x.id===id)?.name??id;
export const groups=[...new Set(TONES.map(x=>x.group))];
