import { useEffect, useState } from "react";

export type MotionStatus =
  | "unsupported" // no motion events in this browser at all
  | "prompt" // iOS: needs a user gesture to ask for permission
  | "denied"
  | "waiting" // listeners attached, no readings yet
  | "live" // readings arriving
  | "silent"; // listeners attached but nothing ever fired (desktop)

export type Motion = {
  status: MotionStatus;
  /** Left/right tilt, -1 (left edge down) .. 1 (right edge down). */
  tiltX: number;
  /** Front/back tilt, -1 (screen tipped away) .. 1 (tipped toward you). */
  tiltY: number;
  /** Raw orientation in degrees, screen-rotation corrected. */
  pitch: number;
  roll: number;
  /** Gravity-removed acceleration, m/s². */
  ax: number;
  ay: number;
  az: number;
  /** Rotation rate magnitude, deg/s. */
  spin: number;
  /** Signed rotation rate about the screen-normal axis, deg/s. */
  twist: number;
  /** Smoothed movement energy, roughly 0 (still) .. 1 (vigorous). */
  energy: number;
  /** Instantaneous jerk magnitude, m/s². */
  jolt: number;
};

const state: Motion = {
  status: "unsupported",
  tiltX: 0,
  tiltY: 0,
  pitch: 0,
  roll: 0,
  ax: 0,
  ay: 0,
  az: 0,
  spin: 0,
  twist: 0,
  energy: 0,
  jolt: 0,
};

/** Live, mutating snapshot — read this inside requestAnimationFrame loops. */
export const motion: Readonly<Motion> = state;

const listeners = new Set<() => void>();
const shakeHandlers = new Set<{ fn: () => void; threshold: number; cooldown: number; last: number }>();

function emit() {
  for (const fn of listeners) fn();
}

export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function setStatus(next: MotionStatus) {
  if (state.status === next) return;
  state.status = next;
  emit();
}

type PermissionCapable = { requestPermission?: () => Promise<PermissionState | "granted" | "denied"> };

const motionEventCtor = typeof DeviceMotionEvent !== "undefined" ? DeviceMotionEvent : undefined;
const orientationEventCtor = typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : undefined;

const hasMotionEvents =
  typeof window !== "undefined" && ("ondevicemotion" in window || "ondeviceorientation" in window);

const needsPermission =
  hasMotionEvents && typeof (motionEventCtor as unknown as PermissionCapable)?.requestPermission === "function";

state.status = !hasMotionEvents ? "unsupported" : needsPermission ? "prompt" : "waiting";

let attached = false;
let sawReading = false;
let silenceTimer: number | null = null;

// Screen rotation changes which physical axis is "left/right" for the user.
function screenAngle() {
  const angle = window.screen?.orientation?.angle;
  return typeof angle === "number" ? angle : 0;
}

function rotate(x: number, y: number) {
  switch (screenAngle()) {
    case 90:
      return { x: -y, y: x };
    case 180:
      return { x: -x, y: -y };
    case 270:
      return { x: y, y: -x };
    default:
      return { x, y };
  }
}

function reading() {
  sawReading = true;
  if (silenceTimer !== null) {
    clearTimeout(silenceTimer);
    silenceTimer = null;
  }
  setStatus("live");
}

// Low-pass estimate of gravity so acceleration can be high-passed out of it.
const gravity = { x: 0, y: 0, z: 0 };
let prevAccel = { x: 0, y: 0, z: 0 };

function onOrientation(e: DeviceOrientationEvent) {
  if (e.beta === null && e.gamma === null) return;
  reading();
  const { x: roll, y: pitch } = rotate(e.gamma ?? 0, e.beta ?? 0);
  state.roll = roll;
  state.pitch = pitch;
  state.tiltX = Math.max(-1, Math.min(1, roll / 45));
  state.tiltY = Math.max(-1, Math.min(1, (pitch - 45) / 45));
  emit();
}

function onMotion(e: DeviceMotionEvent) {
  const withG = e.accelerationIncludingGravity;
  if (!withG || (withG.x === null && withG.y === null && withG.z === null)) return;
  reading();

  const gx = withG.x ?? 0;
  const gy = withG.y ?? 0;
  const gz = withG.z ?? 0;
  const k = 0.85;
  gravity.x = gravity.x * k + gx * (1 - k);
  gravity.y = gravity.y * k + gy * (1 - k);
  gravity.z = gravity.z * k + gz * (1 - k);

  const lin = e.acceleration?.x != null
    ? { x: e.acceleration.x ?? 0, y: e.acceleration.y ?? 0, z: e.acceleration.z ?? 0 }
    : { x: gx - gravity.x, y: gy - gravity.y, z: gz - gravity.z };

  const flat = rotate(lin.x, lin.y);
  state.ax = flat.x;
  state.ay = flat.y;
  state.az = lin.z;

  const jolt = Math.hypot(lin.x - prevAccel.x, lin.y - prevAccel.y, lin.z - prevAccel.z);
  prevAccel = lin;
  state.jolt = jolt;

  const rot = e.rotationRate;
  if (rot) {
    state.spin = Math.hypot(rot.alpha ?? 0, rot.beta ?? 0, rot.gamma ?? 0);
    state.twist = rot.alpha ?? 0;
  }

  const drive = Math.max(Math.hypot(lin.x, lin.y, lin.z) / 14, state.spin / 400);
  state.energy = state.energy * 0.86 + Math.min(1, drive) * 0.14;

  const now = performance.now();
  for (const h of shakeHandlers) {
    if (jolt > h.threshold && now - h.last > h.cooldown) {
      h.last = now;
      h.fn();
    }
  }
  emit();
}

function attach() {
  if (attached) return;
  attached = true;
  window.addEventListener("deviceorientation", onOrientation);
  window.addEventListener("devicemotion", onMotion);
  window.addEventListener("orientationchange", emit);
  setStatus("waiting");
  // Nothing ever fires on a desktop browser, so stop claiming we're waiting.
  silenceTimer = window.setTimeout(() => {
    if (!sawReading) setStatus("silent");
  }, 1600);
}

let pending: Promise<MotionStatus> | null = null;

/**
 * Turn sensors on. On iOS this must be called synchronously from a real user
 * gesture (a tap handler) or the permission prompt never appears.
 */
export function enableMotion(): Promise<MotionStatus> {
  if (!hasMotionEvents) return Promise.resolve<MotionStatus>("unsupported");
  if (pending) return pending;
  if (!needsPermission) {
    attach();
    return Promise.resolve(state.status);
  }
  const ask = (target: unknown) => {
    const fn = (target as PermissionCapable | undefined)?.requestPermission;
    return typeof fn === "function"
      ? fn.call(target).catch(() => "denied" as const)
      : Promise.resolve("granted" as const);
  };
  pending = ask(motionEventCtor)
    .then(async (motionResult) => {
      if (motionResult !== "granted") {
        setStatus("denied");
        return state.status;
      }
      await ask(orientationEventCtor);
      attach();
      return state.status;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

export function motionReady() {
  return state.status === "live";
}

/** True once we know the device will never send readings (desktop or refused). */
export function motionUnavailable() {
  return state.status === "unsupported" || state.status === "silent" || state.status === "denied";
}

export function onShake(fn: () => void, threshold = 22, cooldown = 700) {
  const handler = { fn, threshold, cooldown, last: 0 };
  shakeHandlers.add(handler);
  return () => shakeHandlers.delete(handler);
}

/** Reactive snapshot for render-driven UI, sampled at `fps`. */
export function useMotion(fps = 24): Motion {
  const [snap, setSnap] = useState<Motion>(() => ({ ...state }));
  useEffect(() => {
    let dirty = true;
    const unsub = subscribe(() => {
      dirty = true;
    });
    const id = window.setInterval(() => {
      if (!dirty) return;
      dirty = false;
      setSnap({ ...state });
    }, Math.max(16, Math.round(1000 / fps)));
    return () => {
      unsub();
      clearInterval(id);
    };
  }, [fps]);
  return snap;
}

/** Android-only; iOS Safari has never shipped the Vibration API. */
export const canVibrate = typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

export function haptic(pattern: number | number[]) {
  if (!canVibrate) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* some browsers throw when the page is not visible */
  }
}
