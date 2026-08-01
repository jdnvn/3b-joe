import { useCallback, useEffect, useRef, useState } from "react";

export type MidiState = {
  status: "idle" | "unsupported" | "requesting" | "ready" | "denied";
  devices: string[];
  active: Map<number, number>; // midi note -> velocity
  connect: () => void;
  press: (note: number, velocity?: number) => void;
  release: (note: number) => void;
};

type Options = {
  /** True when this note came from a drum pad rather than a key. */
  isPad?: (note: number, channel: number) => boolean;
  onPad?: (note: number, velocity: number) => void;
  /** Every note-on, whatever it is — drives "hit a pad to assign it". */
  onAnyNote?: (note: number, channel: number) => void;
};

export function useMidi(
  onNoteOn: (note: number, velocity: number) => void,
  onNoteOff: (note: number) => void,
  options: Options = {},
): MidiState {
  const [status, setStatus] = useState<MidiState["status"]>("idle");
  const [devices, setDevices] = useState<string[]>([]);
  const [active, setActive] = useState<Map<number, number>>(new Map());
  const on = useRef(onNoteOn);
  const off = useRef(onNoteOff);
  const opts = useRef(options);
  on.current = onNoteOn;
  off.current = onNoteOff;
  opts.current = options;

  const press = useCallback((note: number, velocity = 96) => {
    setActive((prev) => {
      if (prev.get(note) === velocity) return prev;
      const next = new Map(prev);
      next.set(note, velocity);
      return next;
    });
    on.current(note, velocity);
  }, []);

  const release = useCallback((note: number) => {
    setActive((prev) => {
      if (!prev.has(note)) return prev;
      const next = new Map(prev);
      next.delete(note);
      return next;
    });
    off.current(note);
  }, []);

  const connect = useCallback(() => {
    const nav = navigator as Navigator & { requestMIDIAccess?: () => Promise<any> };
    if (!nav.requestMIDIAccess) {
      setStatus("unsupported");
      return;
    }
    setStatus("requesting");
    nav
      .requestMIDIAccess()
      .then((access: any) => {
        setStatus("ready");
        const refresh = () => {
          const names: string[] = [];
          access.inputs.forEach((input: any) => {
            names.push(input.name ?? "MIDI input");
            input.onmidimessage = (e: any) => {
              const [raw, note, vel] = e.data;
              const cmd = raw & 0xf0;
              const channel = raw & 0x0f;
              if (cmd === 0x90 && vel > 0) {
                opts.current.onAnyNote?.(note, channel);
                // Channel 10 is the MIDI drum channel; otherwise trust the pad map.
                if (channel === 9 || opts.current.isPad?.(note, channel)) {
                  opts.current.onPad?.(note, vel);
                } else {
                  press(note, vel);
                }
              } else if (cmd === 0x80 || (cmd === 0x90 && vel === 0)) release(note);
              else if (cmd === 0xb0 && note === 123) setActive(new Map());
            };
          });
          setDevices(names);
        };
        refresh();
        access.onstatechange = refresh;
      })
      .catch(() => setStatus("denied"));
  }, [press, release]);

  useEffect(() => {
    const nav = navigator as Navigator & { requestMIDIAccess?: () => Promise<any> };
    if (!nav.requestMIDIAccess) setStatus("unsupported");
  }, []);

  return { status, devices, active, connect, press, release };
}
