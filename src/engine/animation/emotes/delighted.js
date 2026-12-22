/* ── ส่วนที่ 1: ข้อมูลท่า ─────────────────────────────────────────────────────
 * keys: แต่ละช่องเป็น [วินาที, ค่า]
 *   ลำตัว (องศา)   lean โน้มหน้า+  turn หันซ้ายของตัวละคร+  tilt เอียงขวา+  open แอ่นอก+
 *   ศีรษะ (องศา)   nod ก้ม+  look หันซ้าย+  cock เอียงขวา+
 *   ไหล่ (องศา)    shrugL/R ยก+  rollL/R ห่อไปหน้า+
 *   สะโพก          hipX/hipY เมตร, heel เขย่งองศา (เฉพาะท่ายืน)
 *   สายตา          own 1 = สบตาผู้ชม
 *   สีหน้า (0–1)   b… คิ้ว  e… ตา  m… ปาก, face = แทนที่สีหน้าเดิมมากแค่ไหน
 * blinks: [เวลา, ค้าง, ความแรง, เวลาปิด, เวลาเปิด]
 * hands: weight = มือออกจากท่าพื้นฐานแค่ไหน, wrist = ข้อมือและนิ้ว
 *   p ตำแหน่งเทียบอก (เมตร) เขียนแบบมือขวา มือซ้ายกลับด้านให้เอง (x ลบ = ออกข้าง)
 *   f ทิศนิ้ว  n ทิศฝ่ามือ  e ทิศข้อศอก  s รูปมือ: rest soft flat drape cup fist loose offer chin
 *   bulk ระยะเผื่อปลอกแขนหนา (ใช้เมื่อ outfit: 'base')
 */
export const DELIGHTED = {
  id: "emote.delighted",
  name: "Delighted",
  thai: "ดีใจ ตื่นเต้น",
  note: "ย่อตัวรับแรง เด้งขึ้น กำมือเล็ก ๆ ใต้คาง แล้วค่อย ๆ คลายลง",
  duration: 4.7,
  blinks: [[0.08, 0.02, 1, 0.07, 0.12], [2.62, 0.03], [3.95]],
  keys: {
    bSur: [[0.04, 0], [0.3, 0.55], [0.9, 0.3], [2.2, 0.2], [3.6, 0]],
    bJoy: [[0.2, 0], [0.7, 0.6], [2.6, 0.6], [4.5, 0]],
    own: [[0, 0], [0.15, 1], [4, 1], [4.7, 0]],
    nod: [[0, 0], [0.2, 4.5], [0.5, -6], [0.76, 1.5], [0.98, -4], [1.24, 2.5], [1.5, -3], [1.78, 2], [2.1, -2], [2.7, 2.5], [3.5, -0.8], [4.6, 0]],
    cock: [[0.2, 0], [0.66, 6.5], [1.05, 5], [1.55, -5.5], [2.1, -6], [2.75, 3], [3.6, 3.5], [4.6, 0]],
    look: [[0.2, 0], [0.7, -2], [1.55, 2.5], [2.4, 1], [3.4, -1], [4.5, 0]],
    lean: [[0, 0], [0.2, 3.6], [0.5, -2.8], [0.76, 1.2], [0.98, -2], [1.24, 1], [1.5, -1.6], [1.8, 0.8], [2.6, 1.8], [3.6, 0.4], [4.6, 0]],
    open: [[0, 0], [0.18, -1.5], [0.52, 5], [1.5, 3.5], [2.4, 2.5], [3.1, -1], [4.4, 0]],
    tilt: [[0.3, 0], [0.8, -1.8], [1.6, 1.8], [2.6, -0.6], [3.8, 0]],
    turn: [[0.3, 0], [0.85, 1.6], [1.65, -1.6], [2.7, 0]],
    shrugR: [[0, 0], [0.18, -2], [0.5, 15], [0.76, 9], [0.98, 14], [1.24, 8.5], [1.5, 12.5], [1.8, 8], [2.4, 7], [3.1, -1], [4.1, 0]],
    shrugL: [[0, 0], [0.2, -2], [0.53, 14.5], [0.79, 8.5], [1.01, 14], [1.27, 8], [1.53, 12.5], [1.84, 7.5], [2.45, 6.5], [3.15, -1], [4.15, 0]],
    rollL: [[0.2, 0], [0.7, 6], [2.4, 5], [3.4, 0]],
    rollR: [[0.2, 0], [0.7, 6], [2.4, 5], [3.4, 0]],
    hipY: [[0, 0], [0.24, -0.021], [0.5, 0.012], [0.76, -0.016], [0.98, 0.008], [1.24, -0.013], [1.5, 0.004], [1.8, -0.009], [2.3, -0.002], [2.9, -0.004], [3.8, 0]],
    heel: [[0.22, 0], [0.48, 14], [0.74, 2], [0.98, 10], [1.24, 1.5], [1.5, 6], [1.8, 0]],
    hipX: [[0.3, 0], [0.8, 0.008], [1.55, -0.009], [2.6, 0.004], [3.8, 0]],
    face: [[0, 0], [0.3, 1], [3.8, 1], [4.7, 0]],
    eSur: [[0.1, 0], [0.34, 0.4], [0.72, 0.05], [1, 0]],
    eJoy: [[0.62, 0], [0.82, 1], [2.5, 1], [2.68, 0]],
    eFun: [[2.5, 0], [2.8, 0.4], [3.9, 0.35], [4.7, 0]],
    mJoy: [[0.12, 0], [0.46, 0.75], [0.9, 0.95], [2.2, 0.8], [2.95, 0.12], [3.4, 0]],
    mFun: [[2.2, 0], [3.0, 0.8], [4, 0.6], [4.7, 0]],
  },
  hands: {
    any: {
      right: {
        weight: [[0.08, 0], [0.62, 1], [2.45, 1], [3.75, 0]],
        wrist: [[0.12, 0], [0.55, 1], [2.45, 1], [3.6, 0]],
        bulk: [-0.036, -0.006, 0],
        keys: [
          { t: 0.1, at: "chest", c: "wrist", p: [-0.11, -0.05, 0.21], f: [0.25, 0.7, 0.62], n: [0.7, -0.2, -0.55], e: [-0.42, -0.9, -0.1], s: "soft" },
          { t: 0.56, p: [-0.048, 0.07, 0.16], f: [0.22, 0.95, 0.12], n: [0.5, 0.05, -0.86], e: [-0.26, -0.96, 0.04], s: "fist" },
          { t: 1.05, p: [-0.046, 0.066, 0.157], f: [0.28, 0.93, 0.1] },
          { t: 1.8, p: [-0.044, 0.06, 0.157], f: [0.32, 0.92, 0.1], s: "fist" },
          { t: 2.5, p: [-0.05, 0.036, 0.165], f: [0.38, 0.88, 0.2], s: "loose" },
          { t: 3.75, p: [-0.12, -0.12, 0.2], f: [0.3, 0.1, 0.95], n: [0.5, -0.85, -0.1], s: "soft" },
        ],
      },
      left: {
        weight: [[0.1, 0], [0.66, 1], [2.55, 1], [3.9, 0]],
        wrist: [[0.15, 0], [0.59, 1], [2.55, 1], [3.75, 0]],
        bulk: [-0.036, -0.006, 0],
        keys: [
          { t: 0.13, at: "chest", c: "wrist", p: [-0.11, -0.05, 0.21], f: [0.25, 0.7, 0.62], n: [0.7, -0.2, -0.55], e: [-0.42, -0.9, -0.1], s: "soft" },
          { t: 0.6, p: [-0.047, 0.058, 0.158], f: [0.26, 0.94, 0.12], n: [0.5, 0.05, -0.86], e: [-0.26, -0.96, 0.04], s: "fist" },
          { t: 1.1, p: [-0.045, 0.055, 0.156], f: [0.3, 0.93, 0.1] },
          { t: 1.85, p: [-0.043, 0.05, 0.156], f: [0.32, 0.92, 0.1], s: "fist" },
          { t: 2.6, p: [-0.05, 0.028, 0.165], f: [0.38, 0.88, 0.2], s: "loose" },
          { t: 3.9, p: [-0.12, -0.12, 0.2], f: [0.3, 0.1, 0.95], n: [0.5, -0.85, -0.1], s: "soft" },
        ],
      },
    },
  },
};

/* ── ส่วนที่ 2: ตัวเล่น ─────────────────────────────────────────────────────── */
/* ════════════════════════════════════════════════════════════════════════════
 * Airina Emotes · performance layer
 *
 * A layer that sits on top of posture → Living Idle → clips and *adds* acting
 * to whatever is underneath, so breathing, drift, blinks and lip sync go on.
 *
 *   curves      hand-timed keys, C1 monotone splines (moving holds, no steps)
 *   torso/head  additive offsets; the head is stabilised against the torso
 *   arms        two-bone IK to contact points anchored on the chest or head,
 *               so a hand on the cheek stays on the cheek while she moves
 *   legs        planted feet while the hips shift, dip or bounce (standing)
 *   eyes        lead the head; counter-rotate to stay on the viewer
 *   face        brows, eyes and mouth are separate channels; vowels belong to
 *               lip sync whenever a voice is playing
 *   blending    inertialisation: interrupting keeps position *and* velocity
 * ════════════════════════════════════════════════════════════════════════════ */
const AirinaEmotes = (() => {
  const RAD = Math.PI / 180;
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => ((x = clamp((x - a) / (b - a))), x * x * (3 - 2 * x));

  // ── vectors and quaternions on plain arrays ───────────────────────────────
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const norm = (a) => mul(a, 1 / (len(a) || 1));
  const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const ortho = (v, n) => sub(v, mul(n, dot(v, n)));

  const ID = [0, 0, 0, 1];
  const qmul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  const conj = (q) => [-q[0], -q[1], -q[2], q[3]];
  const qnorm = (q) => {
    const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  };
  const rot = (q, v) => {
    const u = [q[0], q[1], q[2]],
      t = mul(cross(u, v), 2);
    return add(add(v, mul(t, q[3])), cross(u, t));
  };
  const slerp = (a, b, t) => {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    const s = d < 0 ? -1 : 1;
    d = Math.min(1, d * s);
    if (d > 0.9995) return qnorm([0, 1, 2, 3].map((i) => mix(a[i], b[i] * s, t)));
    const o = Math.acos(d),
      k = 1 / Math.sin(o),
      x = Math.sin((1 - t) * o) * k,
      y = Math.sin(t * o) * k * s;
    return [0, 1, 2, 3].map((i) => a[i] * x + b[i] * y);
  };
  /** Euler XYZ in degrees, same convention as the clip library. */
  const euler = (x, y, z) => {
    const a = (x * RAD) / 2,
      b = (y * RAD) / 2,
      c = (z * RAD) / 2;
    return qmul(qmul([Math.sin(a), 0, 0, Math.cos(a)], [0, Math.sin(b), 0, Math.cos(b)]), [0, 0, Math.sin(c), Math.cos(c)]);
  };
  const fromTo = (a, b) => {
    const d = dot(a, b);
    if (d < -0.99999) {
      const p = norm(Math.abs(a[0]) < 0.8 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]));
      return [p[0], p[1], p[2], 0];
    }
    const c = cross(a, b);
    return qnorm([c[0], c[1], c[2], 1 + d]);
  };
  const basis = (x, y, z) => {
    const [a, b, c] = x,
      [d, e, f] = y,
      [g, h, i] = z,
      t = a + e + i;
    let q;
    if (t > 0) {
      const s = 2 * Math.sqrt(t + 1);
      q = [(f - h) / s, (g - c) / s, (b - d) / s, s / 4];
    } else if (a > e && a > i) {
      const s = 2 * Math.sqrt(1 + a - e - i);
      q = [s / 4, (d + b) / s, (g + c) / s, (f - h) / s];
    } else if (e > i) {
      const s = 2 * Math.sqrt(1 + e - a - i);
      q = [(d + b) / s, s / 4, (h + f) / s, (g - c) / s];
    } else {
      const s = 2 * Math.sqrt(1 + i - a - e);
      q = [(g + c) / s, (h + f) / s, s / 4, (b - d) / s];
    }
    return qnorm(q);
  };
  const qlog = (q) => {
    if (q[3] < 0) q = [-q[0], -q[1], -q[2], -q[3]];
    const s = Math.hypot(q[0], q[1], q[2]);
    return s < 1e-6 ? [2 * q[0], 2 * q[1], 2 * q[2]] : mul(q, (2 * Math.atan2(s, q[3])) / s);
  };
  const qexp = (v) => {
    const a = len(v);
    if (a < 1e-7) return ID;
    const s = Math.sin(a / 2) / a;
    return [v[0] * s, v[1] * s, v[2] * s, Math.cos(a / 2)];
  };
  /** Mirror across the body's sagittal plane (left ↔ right). */
  const mir = (v) => [-v[0], v[1], v[2]];
  const qmir = (q) => [q[0], -q[1], -q[2], q[3]];

  // ── curves ────────────────────────────────────────────────────────────────
  /** Fritsch–Carlson tangents: eases into every extreme, never overshoots a key. */
  function tangents(ts, vs) {
    const n = ts.length,
      m = new Array(n).fill(0),
      d = [];
    for (let i = 0; i < n - 1; i++) d.push((vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]));
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) continue;
      const a = ts[i] - ts[i - 1],
        b = ts[i + 1] - ts[i],
        w1 = 2 * b + a,
        w2 = b + 2 * a;
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
    return m;
  }
  function span(ts, t) {
    let i = 0;
    while (i < ts.length - 2 && t >= ts[i + 1]) i++;
    return i;
  }
  function hermite(ts, vs, ms, t) {
    const n = ts.length;
    if (n === 1 || t <= ts[0]) return vs[0];
    if (t >= ts[n - 1]) return vs[n - 1];
    const i = span(ts, t),
      h = ts[i + 1] - ts[i],
      u = (t - ts[i]) / h,
      u2 = u * u,
      u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * vs[i] + (u3 - 2 * u2 + u) * h * ms[i] + (3 * u2 - 2 * u3) * vs[i + 1] + (u3 - u2) * h * ms[i + 1];
  }
  function curve(keys) {
    const ts = keys.map((k) => k[0]),
      vs = keys.map((k) => k[1]),
      ms = tangents(ts, vs);
    return (t) => hermite(ts, vs, ms, t);
  }

  // ── channels ──────────────────────────────────────────────────────────────
  // Degrees, metres or 0–1 weights. +lean forward, +turn/+look to her left,
  // +tilt/+cock toward her right shoulder, +nod down, gaze +x her left, +y down.
  const BODY = ["lean", "turn", "tilt", "open", "nod", "look", "cock", "shrugL", "shrugR", "rollL", "rollR", "hipX", "hipY", "hipYaw", "hipRoll", "heel"];
  const GAZE = ["gx", "gy", "own"];
  const FACE = {
    face: null, // how much of the current expression the emote replaces
    bJoy: "BRW_Joy", bFun: "BRW_Fun", bSad: "BRW_Sorrow", bAng: "BRW_Angry", bSur: "BRW_Surprised",
    eJoy: "EYE_Joy", eFun: "EYE_Fun", eSad: "EYE_Sorrow", eAng: "EYE_Angry", eSur: "EYE_Surprised", eWide: "EYE_Spread",
    lid: "EYE_Close", lidL: "EYE_Close_L", lidR: "EYE_Close_R",
    mJoy: "MTH_Joy", mFun: "MTH_Fun", mSad: "MTH_Sorrow", mAng: "MTH_Angry", mSur: "MTH_Surprised",
    mUp: "MTH_Up", mDown: "MTH_Down", mSmall: "MTH_Small", mLarge: "MTH_Large",
    vA: "MTH_A", vI: "MTH_I", vU: "MTH_U", vE: "MTH_E", vO: "MTH_O",
  };
  const NAMES = [...BODY, ...GAZE, ...Object.keys(FACE)];
  const AT = Object.fromEntries(NAMES.map((n, i) => [n, i]));
  const NC = NAMES.length;
  const MIRROR_NEG = new Set(["turn", "tilt", "look", "cock", "hipX", "hipYaw", "hipRoll", "gx"]);
  const MIRROR_SWAP = { shrugL: "shrugR", shrugR: "shrugL", rollL: "rollR", rollR: "rollL", lidL: "lidR", lidR: "lidL" };
  /** Settling time after an interruption, by how heavy the body part is. */
  const SETTLE = NAMES.map((n) =>
    n === "gx" || n === "gy" || n === "own" ? 0.2 : n in FACE ? 0.36 : ["nod", "look", "cock"].includes(n) ? 0.72 : n.startsWith("shrug") || n.startsWith("roll") ? 0.8 : 1,
  );
  const SCALED = new Set(BODY);

  /**
   * Inertialization: at a cut, the difference between what is on screen and the
   * new performance is kept as an offset and eased out with a quintic. It starts
   * at the current velocity and without a kick, unlike a spring, which would hit
   * hardest on its very first frame.
   */
  class Settle {
    constructor(n) {
      this.x = new Float64Array(n);
      this.x0 = new Float64Array(n);
      this.v0 = new Float64Array(n);
      this.T = new Float64Array(n).fill(1);
      this.t = 0;
    }
    start(i, x, v, T) {
      this.x[i] = this.x0[i] = x;
      this.v0[i] = v;
      // Keep all of the speed; if it is large for the distance left, brake sooner
      // rather than swing far past the new pose.
      this.T[i] = clamp((Math.abs(x) * 2.5) / (Math.abs(v) + 1e-6), Math.min(0.35, T), T);
      this.t = 0;
    }
    clear() {
      this.x.fill(0), this.x0.fill(0), this.v0.fill(0);
    }
    step(dt) {
      this.t += dt;
      for (let i = 0; i < this.x.length; i++) {
        const X = this.x0[i],
          T = this.T[i],
          u = this.t / T,
          V = this.v0[i] * T;
        this.x[i] = u >= 1 || (!X && !V) ? 0 : X + V * u + u * u * u * (-10 * X - 6 * V + u * (15 * X + 8 * V + u * (-6 * X - 3 * V)));
      }
    }
  }

  // ── hands ─────────────────────────────────────────────────────────────────
  // Curl of index…little, spread, then thumb [in, across, bend].
  const SHAPES = {
    rest: [10, 14, 18, 22, 3, 10, -4, 10],
    soft: [15, 21, 26, 31, 3, 12, -10, 13],
    flat: [5, 7, 10, 13, 3, 10, -8, 8],
    drape: [9, 15, 23, 31, 3, 12, -14, 14],
    cup: [22, 29, 33, 38, 3, 12, -10, 14],
    fist: [58, 64, 68, 70, 1, 22, -28, 28],
    loose: [40, 47, 52, 56, 2, 18, -20, 22],
    offer: [9, 13, 17, 22, 6, 6, 5, 6],
  };
  const FINGERS = ["Index", "Middle", "Ring", "Little"];
  const JOINTS = [
    ["Proximal", 1],
    ["Intermediate", 0.94],
    ["Distal", 0.55],
  ];
  /** Points on the right hand, in the hand's own axes (fingers −x, palm −y). */
  const TOUCH = { wrist: [0, 0, 0], palm: [-0.052, -0.013, 0.002], pads: [-0.105, -0.013, 0.004], heel: [-0.02, -0.013, 0], back: [-0.06, 0.012, 0] };

  function handQuat(fingers, palm) {
    const x = norm(mul(fingers, -1)),
      z = norm(cross(palm, x));
    return basis(x, cross(z, x), z);
  }
  /**
   * Hand keys are written for the right hand; the left hand mirrors them.
   * { t, at:'chest'|'head'|'arm', p, c, f:fingers, n:palm, e:elbow, s:shape }
   * `bulk` moves the whole track aside for outfits with thick cuffs.
   * 'arm' is a point low on the *other* upper arm, with the chest's axes.
   */
  function handTrack(keys, bulk = [0, 0, 0]) {
    let last = {};
    const ks = keys.map((k) => {
      const m = (last = { at: "chest", c: "palm", s: "soft", e: [-0.7, -0.7, -0.1], ...last, ...k });
      const q = handQuat(m.f, m.n),
        c = typeof m.c === "string" ? TOUCH[m.c] : m.c;
      return { t: m.t, at: m.at, p: sub(m.p, rot(q, c)), q, e: norm(m.e), s: SHAPES[m.s] ?? m.s, depth: m.depth ?? (m.at === "chest" ? 1 : 0), bulk };
    });
    const ts = ks.map((k) => k.t);
    const shape = SHAPES.soft.map((_, i) => curve(ks.length > 1 ? ks.map((k) => [k.t, k.s[i]]) : [[0, ks[0].s[i]]]));
    return { ks, ts, shape };
  }
  /** Interpolate up to four neighbouring keys, already expressed in one frame. */
  function sampleHand(track, t, frames, depth, bulky, scale) {
    const { ks, ts } = track,
      i = ks.length > 1 ? span(ts, t) : 0,
      from = Math.max(0, i - 1),
      part = ks.slice(from, i + 3);
    let prev = null;
    const rows = part.map((k) => {
      const f = frames[k.at];
      const p = add(f.p, rot(f.q, [(k.p[0] + bulky * k.bulk[0]) * scale, (k.p[1] + bulky * k.bulk[1]) * scale, (k.p[2] + bulky * k.bulk[2] + depth * k.depth) * scale]));
      let q = qmul(f.q, k.q);
      if (prev && q[0] * prev[0] + q[1] * prev[1] + q[2] * prev[2] + q[3] * prev[3] < 0) q = q.map((v) => -v);
      prev = q;
      return [...p, ...q, ...rot(f.q, k.e)];
    });
    const tt = part.map((k) => k.t),
      out = rows[0].map((_, c) => {
        const vs = rows.map((r) => r[c]);
        return part.length < 2 ? vs[0] : hermite(tt, vs, tangents(tt, vs), t);
      });
    return { p: out.slice(0, 3), q: qnorm(out.slice(3, 7)), e: norm(out.slice(7, 10)), s: track.shape.map((f) => f(t)) };
  }

  // ── inverse kinematics ────────────────────────────────────────────────────
  /** Elbow (or knee) position for a chain a→?→c, bent toward `pole`. */
  function bend(a, c, l1, l2, pole, exact = 0) {
    let d = sub(c, a),
      L = len(d) || 1e-5;
    // Reaches up to `exact` are hit precisely: a leg that already stands straight must not buckle.
    const n = mul(d, 1 / L),
      max = (l1 + l2) * (exact ? 0.99999 : 0.9985),
      soft = Math.min(Math.max(max * 0.965, exact), max * 0.99999);
    // Ease into full extension instead of snapping straight.
    if (L > soft) L = soft + (max - soft) * (1 - Math.exp(-(L - soft) / (max - soft)));
    let e = ortho(pole, n);
    e = len(e) < 1e-4 ? norm(ortho([0, 0, -1], n)) : norm(e);
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L),
      h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    return { mid: add(a, add(mul(n, x), mul(e, h))), end: add(a, mul(n, L)), dir: e, axis: n };
  }
  /** World rotations of upper and lower arm (right side) for a solved chain. */
  /** Forearm frame with no roll of its own: the upper arm's, carried over by the elbow hinge. */
  function armFrame(s, sol) {
    const u = norm(sub(sol.mid, s)),
      y = norm(cross(sol.dir, sol.axis)),
      x = mul(u, -1);
    return qmul(fromTo(u, norm(sub(sol.end, sol.mid))), basis(x, y, cross(x, y)));
  }
  function armQuats(s, sol, hand) {
    const u = norm(sub(sol.mid, s)),
      f = norm(sub(sol.end, sol.mid)),
      y = norm(cross(sol.dir, sol.axis)),
      x = mul(u, -1),
      hx = rot(hand, [1, 0, 0]);
    return { u: basis(x, y, cross(x, y)), f: qmul(fromTo(hx, mul(f, -1)), hand), up: u };
  }

  // ── definitions ───────────────────────────────────────────────────────────
  function compile(def) {
    const tracks = {};
    for (const [k, keys] of Object.entries(def.keys)) {
      if (!(k in AT)) throw Error(`${def.id}: unknown channel ${k}`);
      tracks[k] = curve(keys);
    }
    const arms = {};
    for (const [stance, set] of Object.entries(def.hands ?? {})) {
      arms[stance] = {};
      for (const side of ["left", "right"])
        if (set[side]) arms[stance][side] = { track: handTrack(set[side].keys, set[side].bulk), w: curve(set[side].weight), wrist: curve(set[side].wrist ?? set[side].weight), up: set[side].weight[1][0] };
    }
    const stances = {};
    for (const [stance, keys] of Object.entries(def.stance ?? {})) stances[stance] = Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, curve(v)]));
    return { ...def, tracks, arms, stances };
  }

  const PARENTS = {
    spine: "hips", chest: "spine", upperChest: "chest", neck: "upperChest", head: "neck",
    leftShoulder: "upperChest", rightShoulder: "upperChest",
  };
  const SIDES = ["left", "right"];

  class Engine {
    current = null;
    t = 0;
    speed = 1;
    intensity = 1;
    variation = true;
    loop = false;
    active = false;
    version = 0;
    plays = 0;
    speaking = 0;
    out = new Float64Array(NC);
    vel = new Float64Array(NC);
    off = new Settle(NC);
    raw = new Float64Array(NC);
    clock = 0;
    seed = 53;
    lid = 0;
    env = 0;
    onEnd = null;

    constructor({ noise, defs }) {
      this.noise = noise;
      this.defs = new Map(defs.map((d) => [d.id, compile(d)]));
      this.resetArms();
    }
    get list() {
      return [...this.defs.values()];
    }
    resetArms() {
      this.arm = {};
      for (const s of SIDES)
        this.arm[s] = {
          w: 0, wr: 0, dW: 0, dR: 0, w0: 0, r0: 0, // weights, their speed, and their value at the last cut
          wOff: new Settle(2), pOff: new Settle(3), hOff: new Settle(3), sOff: new Settle(8),
          p: null, h: null, e: null, s: null, // last target: position and elbow on the chest, hand on the forearm
          dP: [0, 0, 0], dH: [0, 0, 0], dS: new Array(8).fill(0),
          grip: null, fing: [0, 0, 0, 0, 0], drag: [0, 0, 0], lift: 0, reach: 0, prev: null,
        };
    }

    // ── transport ───────────────────────────────────────────────────────────
    play(id) {
      const def = this.defs.get(id);
      if (!def) throw Error(`Unknown emote ${id}`);
      this.begin(def);
      return this.duration;
    }
    stop(now = false) {
      if (now) {
        this.current = null;
        this.active = false;
        this.out.fill(0), this.vel.fill(0), this.off.clear();
        this.resetArms();
        this.lid = this.env = 0;
        this.version++;
      } else if (this.current) this.begin(null);
    }
    get duration() {
      return this.current ? this.current.duration / this.rate : 0;
    }
    get state() {
      const d = this.current;
      return { id: d?.id ?? null, active: this.active, time: d ? this.t / this.rate : 0, duration: this.duration, progress: d ? clamp(this.t / d.duration) : 0, version: this.version };
    }
    /** Switch performances: whatever is on screen becomes an offset that settles. */
    begin(def) {
      const n = ++this.plays,
        r = (k) => (this.variation ? this.noise(n * 37 + k * 11, 0.5) : 0);
      this.current = def;
      this.t = 0;
      this.rate = 1 + 0.07 * r(1);
      this.amp = 1 + 0.12 * r(2);
      this.jitter = (def?.blinks ?? []).map((_, i) => 0.06 * r(5 + i));
      this.mirror = !!def?.mirror && this.variation && n % 2 === 0;
      this.evaluate(0);
      for (let i = 0; i < NC; i++) {
        this.off.start(i, this.out[i] - this.raw[i], this.vel[i], SETTLE[i]);
      }
      for (const s of SIDES) {
        const a = this.arm[s];
        a.w0 = a.w;
        a.r0 = a.wr;
        a.recut = true;
        a.rebase = a.w > 0.02;
        if (!a.rebase) a.pOff.clear(), a.hOff.clear(), a.sOff.clear();
      }
      this.active = true;
      this.version++;
    }

    evaluate(t) {
      const d = this.current,
        raw = this.raw;
      raw.fill(0);
      if (!d) return;
      const stance = d.stances[this.stance] ?? (this.stance === "desk" ? d.stances.seat : null);
      for (const src of [d.tracks, stance]) {
        if (!src) continue;
        for (const k in src) {
          let to = k,
            v = src[k](t);
          if (this.mirror) {
            to = MIRROR_SWAP[k] ?? k;
            if (MIRROR_NEG.has(k)) v = -v;
          }
          if (SCALED.has(k)) v *= this.amp * this.intensity;
          if (src === stance) raw[AT[to]] = v;
          else raw[AT[to]] += v;
        }
      }
    }

    // ── per frame ───────────────────────────────────────────────────────────
    /** `motion` is the viewer's motion controller, after posture, idle and clips. */
    step(dt, motion, desk, speaking = false) {
      if (!this.active || !motion.vrm) return;
      const seated = !!motion.posture;
      this.stance = seated ? (desk ? "desk" : "seat") : "stand";
      this.speaking += ((speaking ? 1 : 0) - this.speaking) * (1 - Math.exp(-dt / 0.09));
      this.clock += dt;
      if (this.current) {
        this.t += dt * this.speed * this.rate;
        if (this.t >= this.current.duration) {
          const id = this.current.id;
          if (this.loop) this.begin(this.current);
          else {
            this.begin(null);
            this.onEnd?.(id);
          }
        }
      }
      this.evaluate(this.t);
      let rest = 0;
      this.off.step(dt);
      for (let i = 0; i < NC; i++) {
        const v = this.raw[i] + this.off.x[i];
        if (dt > 0) this.vel[i] = (v - this.out[i]) / dt;
        this.out[i] = v;
        rest = Math.max(rest, Math.abs(this.off.x[i]));
      }
      this.env += ((this.current ? 1 : 0) - this.env) * (1 - Math.exp(-dt / 0.35));
      this.lid = this.blink(this.t);
      this.pose(dt, motion, seated);
      if (!this.current && rest < 0.004 && this.env < 0.01 && this.arm.left.w < 0.002 && this.arm.right.w < 0.002) this.stop(true);
    }

    blink(t) {
      let v = 0;
      const d = this.current;
      if (d)
        (d.blinks ?? []).forEach((b, i) => {
          const [at, hold = 0.03, amount = 1, close = 0.075, open = 0.15] = Array.isArray(b) ? b : [b],
            x = t - at - this.jitter[i];
          if (x > 0 && x < close + hold + open) v = Math.max(v, amount * (x < close ? smooth(0, close, x) : 1 - smooth(close + hold, close + hold + open, x)));
        });
      return v;
    }

    pose(dt, motion, seated) {
      const o = (k) => this.out[AT[k]],
        ref = motion.ref,
        flip = motion.vrm.meta?.metaVersion === "0",
        read = (n) => {
          const q = ref.get(n)?.node.quaternion;
          return q ? (flip ? [-q.x, q.y, -q.z, q.w] : [q.x, q.y, q.z, q.w]) : ID;
        },
        write = (n, q) => {
          const r = ref.get(n);
          if (r) flip ? r.node.quaternion.set(-q[0], q[1], -q[2], q[3]) : r.node.quaternion.set(q[0], q[1], q[2], q[3]);
        },
        place = (n) => {
          const p = ref.get(n)?.node.position;
          return p ? (flip ? [-p.x, p.y, -p.z] : [p.x, p.y, p.z]) : [0, 0, 0];
        },
        noise = (k, f) => this.noise(this.seed + k * 977, this.clock * f),
        env = this.env,
        CHEST = ref.has("upperChest") ? "upperChest" : "chest";

      // Pose underneath, before any acting is added.
      const local = {},
        W = {};
      const chain = ["hips", "spine", "chest", "upperChest", "neck", "head", "leftShoulder", "rightShoulder"].filter((n) => ref.has(n));
      const parent = (n) => {
        let p = PARENTS[n];
        while (p && !ref.has(p)) p = PARENTS[p];
        return p;
      };
      for (const n of chain) local[n] = read(n);
      const fk = (src, hips) => {
        const w = {};
        for (const n of chain) {
          const p = parent(n);
          w[n] = p ? { p: add(w[p].p, rot(w[p].q, place(n))), q: qmul(w[p].q, src[n]) } : { p: hips, q: src[n] };
        }
        return w;
      };
      const hips0 = place("hips"),
        base = fk(local, hips0);
      const scale = this.scale ?? (this.scale = clamp(len(sub(base.head.p, base.hips.p)) / 0.439, 0.7, 1.4));

      // ── torso, neck and head ──────────────────────────────────────────────
      const idle = motion.idleActive ? 0 : env, // breathe on our own if nobody else does
        br = Math.sin(this.clock * 1.42) * idle;
      const legs = !seated && !motion.player.needsStanding;
      const lean = o("lean") + noise(1, 0.23) * 0.45 * env,
        turn = o("turn") + noise(2, 0.19) * 0.5 * env,
        tilt = o("tilt") + noise(3, 0.21) * 0.4 * env - (seated ? o("hipX") * 55 : 0),
        open = o("open") + br * 0.9;
      const sp = [lean, turn, tilt];
      const offs = {
        spine: [sp[0] * 0.42 - open * 0.12, sp[1] * 0.3, sp[2] * 0.36],
        chest: [sp[0] * 0.33 - open * 0.45, sp[1] * 0.36, sp[2] * 0.36],
        upperChest: [sp[0] * 0.25 - open * 0.43, sp[1] * 0.34, sp[2] * 0.28],
      };
      const stab = 0.72;
      const nod = o("nod") + noise(4, 0.31) * 0.7 * env - (lean - open) * stab,
        look = o("look") + noise(5, 0.27) * 0.8 * env - turn * stab,
        cock = o("cock") + noise(6, 0.24) * 0.7 * env - tilt * stab;
      offs.neck = [nod * 0.4, look * 0.4, cock * 0.38];
      offs.head = [nod * 0.6, look * 0.6, cock * 0.62];
      this.head = [o("look"), o("nod")];

      let hips = hips0;
      if (legs) {
        offs.hips = [0, o("hipYaw"), o("hipRoll")];
        hips = add(hips0, [o("hipX") * scale, o("hipY") * scale, 0]);
        offs.spine[1] -= o("hipYaw") * 0.6;
        offs.spine[2] -= o("hipRoll") * 0.85;
      }

      // Shoulders: authored shrugs plus the girdle following a raised arm.
      for (const s of SIDES) {
        const k = s === "left" ? 1 : -1,
          a = this.arm[s],
          up = o(s === "left" ? "shrugL" : "shrugR") + a.lift * 7 + br * 0.8,
          fwd = o(s === "left" ? "rollL" : "rollR") + a.reach * 5;
        offs[s + "Shoulder"] = [0, -fwd * k, up * k];
      }
      const now = {};
      for (const n of chain) now[n] = offs[n] ? qmul(local[n], euler(...offs[n])) : local[n];
      const w = fk(now, hips);
      for (const n of chain) if (offs[n]) write(n, now[n]);

      // ── feet stay planted while the hips move ─────────────────────────────
      if (legs) this.plant(ref, read, write, place, base, w, hips, o("heel"));
      if (legs && (o("hipX") || o("hipY"))) {
        const p = ref.get("hips").node.position,
          d = sub(hips, hips0);
        p.set(p.x + (flip ? -d[0] : d[0]), p.y + d[1], p.z);
      }

      // ── arms ──────────────────────────────────────────────────────────────
      const frames = { chest: w[CHEST], head: w.head, bulky: motion.outfit === "base" ? 1 : 0 }, // the varsity jacket's cuffs need room
        depth = motion.outfit === "base" ? 0.021 : motion.outfit === "maid" ? 0.007 : 0;
      const baseArm = {};
      for (const s of SIDES) {
        const sh = base[s + "Shoulder"] ?? base[CHEST];
        const U = place(s + "UpperArm"),
          F = place(s + "LowerArm"),
          H = place(s + "Hand");
        const qu = qmul(sh.q, read(s + "UpperArm")),
          qf = qmul(qu, read(s + "LowerArm")),
          qh = qmul(qf, read(s + "Hand")),
          a = add(sh.p, rot(sh.q, U)),
          b = add(a, rot(qu, F)),
          c = add(b, rot(qf, H));
        baseArm[s] = { U, F, H, qu, qf, qh, a, b, c };
      }
      // Hands resting on a desk, a lap or each other keep their place in the
      // world; hanging arms travel with the shoulder.
      const gap = len(sub(baseArm.left.c, baseArm.right.c)),
        together = 1 - smooth(0.12 * scale, 0.24 * scale, gap);
      const shift = {};
      for (const s of SIDES) {
        const sh = w[s + "Shoulder"] ?? w[CHEST];
        shift[s] = sub(add(sh.p, rot(sh.q, baseArm[s].U)), baseArm[s].a);
      }
      const mean = mul(add(shift.left, shift.right), 0.5);
      for (const s of SIDES) {
        const follow = seated ? [0, 0, 0] : mix3(shift[s], mean, together);
        this.solveArm(s, dt, { ...baseArm[s], follow }, w[s + "Shoulder"] ?? w[CHEST], frames, depth, scale, read, write, noise, env);
      }
    }

    plant(ref, read, write, place, base, w, hips, heel) {
      for (const s of SIDES) {
        const n = [`${s}UpperLeg`, `${s}LowerLeg`, `${s}Foot`, `${s}Toes`];
        if (!n.slice(0, 3).every((x) => ref.has(x))) continue;
        const [pu, pl, pf] = n.map(place),
          pt = ref.has(n[3]) ? place(n[3]) : [0, -0.06, 0.1];
        const u0 = qmul(base.hips.q, read(n[0])),
          l0 = qmul(u0, read(n[1])),
          f0 = qmul(l0, read(n[2])),
          a0 = add(base.hips.p, rot(base.hips.q, pu)),
          k0 = add(a0, rot(u0, pl)),
          c0 = add(k0, rot(l0, pf));
        // Heel lift pivots on the ball of the foot.
        const toe = add(c0, rot(f0, pt)),
          tip = euler(heel, 0, 0),
          c1 = add(toe, rot(tip, sub(c0, toe))),
          f1 = qmul(tip, f0);
        const a1 = add(hips, rot(w.hips.q, pu)),
          L0 = len(sub(c0, a0)),
          knee = ortho(sub(k0, a0), norm(sub(c0, a0))),
          // A straight knee folds by the square root of a drop, which reads as a snap.
          // Letting the first few millimetres sink into the sole takes that away.
          way = sub(c1, a1),
          drop = Math.max(0, L0 - len(way)),
          fold = drop ** 4 / (drop ** 3 + 0.007 ** 3),
          sol = bend(a1, add(a1, mul(norm(way), drop ? L0 - fold : len(way))), len(pl), len(pf), add(knee, [0, 0, 0.0012 + 0.25 * smooth(0.0005, 0.02, fold / L0)]), L0);
        const u1 = qmul(fromTo(norm(sub(k0, a0)), norm(sub(sol.mid, a1))), u0),
          l1 = qmul(fromTo(norm(sub(c0, k0)), norm(sub(sol.end, sol.mid))), l0);
        write(n[0], qmul(conj(w.hips.q), u1));
        write(n[1], qmul(conj(u1), l1));
        write(n[2], qmul(conj(l1), f1));
        if (heel && ref.has(n[3])) write(n[3], qmul(read(n[3]), euler(-heel, 0, 0)));
      }
    }

    solveArm(side, dt, b, sh, frames, depth, scale, read, write, noise, env) {
      const A = this.arm[side],
        L = side === "left",
        d = this.current,
        V = L ? mir : (v) => v, // the solver below only knows right arms
        U = L ? qmir : (q) => q;
      const from = this.mirror ? (L ? "right" : "left") : side,
        set = d ? (d.arms[this.stance] ?? (this.stance === "desk" ? d.arms.seat : null) ?? d.arms.any) : null,
        part = set?.[from] ?? null;
      const chest = frames.chest,
        inv = conj(chest.q),
        a = add(sh.p, rot(sh.q, b.U)),
        l1 = len(b.F),
        l2 = len(b.H);

      // Target from the performance. The position is expressed on the chest, so
      // moving from a cheek to a heart is one continuous path; the hand is
      // expressed on the forearm, so a blend turns the wrist, never past it.
      let w = 0,
        wr = 0,
        goal = null;
      if (part) {
        w = part.w(this.t);
        wr = part.wrist(this.t);
        const all = { ...frames, arm: { p: this.arm[L ? "right" : "left"].grip ?? chest.p, q: chest.q } },
          m = L ? { chest: mirrored(all.chest), head: mirrored(all.head), arm: mirrored(all.arm) } : all,
          g = sampleHand(part.track, this.t, m, depth, frames.bulky, scale), // already right-handed
          at = V(a);
        goal = { p: rot(inv, sub(V(g.p), chest.p)), e: rot(inv, V(g.e)), h: qmul(conj(armFrame(at, bend(at, g.p, l1, l2, g.e))), g.q), s: g.s };
        A.hold = null;
      } else if (A.p) goal = A.hold ??= { p: A.p, e: A.e, h: A.h, s: A.s };

      // A raised hand goes straight to its next place: the weight it already has
      // is kept while the new gesture rises. A hand with nothing to do is let go.
      const up = part?.up ?? 0,
        settle = part ? clamp(up, 0.6, 1.2) : 1;
      if (part && this.t < up) (w = A.w0 + (1 - A.w0) * w), (wr = A.r0 + (1 - A.r0) * wr);
      if (A.recut) {
        A.wOff.start(0, A.w - w, A.dW, settle);
        A.wOff.start(1, A.wr - wr, A.dR, settle * 0.9);
        A.recut = false;
      }
      A.wOff.step(dt);
      const pw = A.w,
        pr = A.wr;
      A.w = clamp(w + A.wOff.x[0]);
      A.wr = clamp(wr + A.wOff.x[1]);
      if (dt > 0) (A.dW = (A.w - pw) / dt), (A.dR = (A.wr - pr) / dt);

      let S = null;
      if (goal) {
        if (A.rebase && A.p) {
          const r = qlog(qmul(A.h, conj(goal.h)));
          for (let i = 0; i < 3; i++) A.pOff.start(i, A.p[i] - goal.p[i], A.dP[i], settle), A.hOff.start(i, r[i], A.dH[i], settle);
          for (let i = 0; i < 8; i++) A.sOff.start(i, A.s[i] - goal.s[i], A.dS[i], settle * 0.8);
        }
        A.rebase = false;
        A.pOff.step(dt), A.hOff.step(dt), A.sOff.step(dt);
        const p = add(goal.p, A.pOff.x),
          h = qmul(qexp(A.hOff.x), goal.h),
          s = goal.s.map((v, i) => v + A.sOff.x[i]);
        if (A.p && dt > 0) (A.dP = mul(sub(p, A.p), 1 / dt)), (A.dH = mul(qlog(qmul(h, conj(A.h))), 1 / dt)), (A.dS = s.map((v, i) => (v - A.s[i]) / dt));
        A.p = p;
        A.h = h;
        A.e = goal.e;
        A.s = S = s;
      }

      const rest = add(b.c, b.follow),
        e0 = ortho(sub(b.b, b.a), norm(sub(b.c, b.a))),
        poleRest = len(e0) > 0.004 ? norm(e0) : [L ? 0.3 : -0.3, 0, -1],
        k = A.w;
      // The arm as the pose underneath has it.
      const at0 = V(b.a),
        sol0 = bend(at0, V(b.c), l1, l2, V(poleRest)),
        hand0 = U(b.qh),
        local0 = qmul(conj(armFrame(at0, sol0)), hand0),
        s0 = armQuats(at0, sol0, hand0);
      let p1 = rest,
        pole = poleRest;
      if (goal && k > 0) {
        const n = 0.0016 * env;
        const gp = add(chest.p, rot(chest.q, add(A.p, [noise(20 + L, 0.37) * n, noise(22 + L, 0.33) * n, Math.abs(noise(24 + L, 0.29)) * n])));
        p1 = mix3(rest, gp, k);
        // Hands travel on an arc in front of the body, not on a straight line.
        const arc = 4 * k * (1 - k) * 0.034 * scale;
        p1 = add(p1, rot(chest.q, [(L ? 1 : -1) * arc * 0.35, 0, arc]));
        pole = this.swivel(A, dt, norm(sub(p1, a)), poleRest, rot(chest.q, A.e), k);
      } else A.dir = null;

      const at = V(a),
        bent = bend(at, V(p1), l1, l2, V(pole));
      let q1 = local0;
      if (goal && k > 0) {
        q1 = slerp(local0, A.h, smooth(0, 1, A.wr) * 0.35 + A.wr * 0.65);
        q1 = qmul(q1, euler(noise(26 + L, 0.35) * 1.3 * env, 0, noise(28 + L, 0.31) * 1.5 * env));
      }
      q1 = U(qmul(armFrame(at, bent), q1));
      // Loose wrists: the hand trails the forearm a little when it moves fast.
      if (A.prev && dt > 0) {
        const v = mul(sub(p1, A.prev), 1 / dt),
          fd = rot(q1, [L ? 1 : -1, 0, 0]),
          lag = mul(cross(fd, v), -0.16);
        const f = 1 - Math.exp(-dt / 0.075);
        A.drag = A.drag.map((x, i) => x + (clamp(lag[i], -0.2, 0.2) - x) * f);
      }
      A.prev = p1;
      q1 = qmul(qexp(mul(A.drag, k)), q1);

      const sol = armQuats(at, bent, U(q1));
      // Whatever twist the pose underneath had fades as the hand takes over,
      // so weight zero reproduces that pose exactly.
      const keep = 1 - smooth(0, 1, k),
        qu = U(qmul(sol.u, slerp(ID, qmul(conj(s0.u), U(b.qu)), keep))),
        qf = U(qmul(sol.f, slerp(ID, qmul(conj(s0.f), U(b.qf)), keep)));
      A.grip = add(a, mul(rot(qu, b.F), 0.7));
      write(side + "UpperArm", qmul(conj(sh.q), qu));
      write(side + "LowerArm", qmul(conj(qu), qf));
      write(side + "Hand", qmul(conj(qf), q1));

      // Shoulder girdle reacts to how high and how far forward the arm goes.
      const f = 1 - Math.exp(-dt / 0.12),
        rel = rot(conj(L ? qmir(chest.q) : chest.q), sol.up);
      A.lift += (k * smooth(-0.85, 0.2, rel[1]) - A.lift) * f;
      A.reach += (k * smooth(0.15, 0.85, rel[2]) - A.reach) * f;

      // ── fingers: each one a beat behind the last ──────────────────────────
      const lagT = [0.05, 0.075, 0.1, 0.13, 0.06];
      for (let i = 0; i < 5; i++) A.fing[i] += (A.wr - A.fing[i]) * (1 - Math.exp(-dt / lagT[i]));
      if (!S || Math.max(...A.fing) < 0.002) return;
      const g = L ? -1 : 1,
        set3 = (bone, x, y, z, i) => {
          const n = side + bone;
          write(n, slerp(read(n), euler(x, y * g, z * g), clamp(A.fing[i])));
        };
      const fan = [1, 0.16, -0.48, -1.32];
      FINGERS.forEach((n, i) => {
        const c = S[i] + noise(40 + i + (L ? 5 : 0), 0.42) * 2.2 * env;
        JOINTS.forEach(([j, r], x) => set3(n + j, 0, x ? 0 : S[4] * fan[i], c * r, i));
      });
      set3("ThumbMetacarpal", S[5], S[6], S[5], 4);
      set3("ThumbProximal", 2, S[6] * 0.5 - 4, S[7], 4);
      set3("ThumbDistal", 0, -S[7] * 0.7, 5, 4);
    }

    /**
     * Where the elbow points, as a sprung angle around the shoulder–wrist line.
     * Aiming at a fixed pole instead makes the elbow flip whenever the hand
     * passes close to that pole, which is what interrupted gestures do.
     */
    swivel(A, dt, axis, rest, want, k) {
      const flat = (v) => {
          const o = ortho(v, axis),
            n = len(o);
          return n > 1e-4 ? [mul(o, 1 / n), n] : [norm(ortho([0, 0, -1], axis)), 0];
        },
        angle = (u, v) => Math.atan2(dot(cross(u, v), axis), dot(u, v)),
        turn = (u, x) => add(mul(u, Math.cos(x)), mul(cross(axis, u), Math.sin(x))),
        [r0] = flat(rest),
        [goal, sure] = flat(mix3(rest, want, smooth(0, 1, k)));
      if (!A.dir) (A.dir = r0), (A.spin = 0);
      else A.dir = flat(rot(fromTo(A.axis, axis), A.dir))[0];
      A.axis = axis;
      const w = 15 * smooth(0.02, 0.4, sure);
      for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120);
        A.spin += (w * w * angle(A.dir, goal) - 2 * Math.max(w, 4) * A.spin) * h;
        A.dir = turn(A.dir, A.spin * h);
      }
      return turn(r0, angle(r0, A.dir) * smooth(0, 0.18, k));
    }

    // ── eyes and face, called by the viewer ─────────────────────────────────
    /** Gaze after the emote: `own` fades out glances and the manual target. */
    gaze([x, y], still) {
      if (!this.active) return [x, y];
      const own = clamp(this.out[AT.own]),
        [look, nod] = this.head ?? [0, 0];
      // The rig's eyes travel a few degrees only, so the counter-rotation that
      // keeps them on the viewer is stronger than a literal angle would be.
      // It only applies while she means to look at the viewer; averted eyes
      // travel with the head and run ahead of it.
      const gx = this.out[AT.gx],
        gy = this.out[AT.gy],
        contact = own * (1 - smooth(0.1, 0.75, Math.hypot(gx, gy)));
      return [
        clamp(mix(x, still[0], own) + gx * 1.35 - (look / 12) * contact, -1.55, 1.55),
        clamp(mix(y, still[1], own) + gy * 1.2 - (nod / 15) * contact, -1.55, 1.55),
      ];
    }
    /** Expression under the voice; vowels are added by `voice` afterwards. */
    expression(weights, rose) {
      if (!this.active || !rose) return weights;
      const keep = 1 - 0.9 * clamp(this.out[AT.face]),
        r = {};
      for (const k in weights) r[k] = weights[k] * keep;
      for (const k in FACE) {
        if (!FACE[k] || k[0] === "v") continue;
        const v = this.out[AT[k]];
        if (v > 0.001) r["Fcl_" + FACE[k]] = clamp((r["Fcl_" + FACE[k]] || 0) + v);
      }
      return r;
    }
    voice(weights, rose) {
      if (!this.active || !rose) return weights;
      const quiet = 1 - this.speaking;
      if (quiet < 0.01) return weights;
      let r = weights;
      for (const k of ["vA", "vI", "vU", "vE", "vO"]) {
        const v = this.out[AT[k]] * quiet;
        if (v > 0.001) {
          if (r === weights) r = { ...weights };
          r["Fcl_" + FACE[k]] = clamp((r["Fcl_" + FACE[k]] || 0) + v);
        }
      }
      return r;
    }
  }
  function mirrored(f) {
    return { p: mir(f.p), q: qmir(f.q) };
  }

  return { Engine, SHAPES, NAMES, make: (o) => new Engine(o) };
})();

/* ── ส่วนที่ 3: ตัวเชื่อมกับ VRM ──────────────────────────────────────────── */
// Smooth value noise, −1…1.
const hash = (seed, i) => {
  let n = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(i, 0xc2b2ae35);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
};
const wave = (seed, t) => {
  const i = Math.floor(t),
    r = t - i,
    a = hash(seed, i);
  return a + (hash(seed, i + 1) - a) * r * r * r * (r * (r * 6 - 15) + 10);
};
const noise = (seed, t) => wave(seed, t) * 0.72 + wave(seed + 101, t * 2.37 + 13.1) * 0.28;


// Transport, pose reset and rendering belong to RoseQuartz Viewer.
export const createDelightedEngine = () => {
  const engine = AirinaEmotes.make({ noise, defs: [DELIGHTED] });
  engine.variation = false; // the shared animation timeline owns time
  return engine;
};
export const DELIGHTED_DURATION = DELIGHTED.duration;
