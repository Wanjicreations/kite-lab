// The first-person pistol: a small 3D model (extruded parts, flat-shaded with one
// light) drawn in view space with its own field of view, like a shooter's view model.
// It is an original, generic semi-automatic pistol: slide with serrations and an
// ejection port, frame with an accessory rail, trigger guard, raked grip and sights.
// Units are metres; +x right, +y up, +z forward (down the barrel).

type V3 = [number, number, number];

interface Part {
  faces: V3[][];
  color: [number, number, number];
  /** Moves back with the slide when firing. */
  slide: boolean;
}

/** Extrudes a 2D profile. `axis` 'x': profile is (z, y), extruded over x; 'z': profile is (x, y), over z. */
function prism(profile: [number, number][], axis: 'x' | 'z', from: number, to: number): V3[][] {
  const at = (p: [number, number], d: number): V3 =>
    axis === 'x' ? [d, p[1], p[0]] : [p[0], p[1], d];
  const a = profile.map((p) => at(p, from));
  const b = profile.map((p) => at(p, to));
  const faces: V3[][] = [a, [...b].reverse()];
  for (let i = 0; i < profile.length; i++) {
    const j = (i + 1) % profile.length;
    faces.push([a[i], a[j], b[j], b[i]]);
  }
  return faces;
}

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): V3[][] =>
  prism(
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
    'z',
    z0,
    z1,
  );

const STEEL: [number, number, number] = [96, 102, 114];
const POLYMER: [number, number, number] = [50, 53, 60];
const DARK: [number, number, number] = [24, 25, 29];
const GLOVE: [number, number, number] = [74, 70, 62];
const SLEEVE: [number, number, number] = [52, 60, 72];
const SIGHT: [number, number, number] = [235, 235, 230];

const SLIDE_W = 0.0135;
const SLIDE_FRONT = 0.17;
const SLIDE_BACK = -0.02;

const PARTS: Part[] = [
  // Slide: bevelled top.
  {
    faces: prism(
      [
        [-SLIDE_W, 0],
        [SLIDE_W, 0],
        [SLIDE_W, 0.024],
        [0.009, 0.032],
        [-0.009, 0.032],
        [-SLIDE_W, 0.024],
      ],
      'z',
      SLIDE_BACK,
      SLIDE_FRONT,
    ),
    color: STEEL,
    slide: true,
  },
  // Frame / dust cover with the rail underneath.
  { faces: box(-0.012, 0.012, -0.016, 0, -0.026, 0.152), color: POLYMER, slide: false },
  { faces: box(-0.009, 0.009, -0.021, -0.016, 0.085, 0.15), color: POLYMER, slide: false },
  // Grip, raked back.
  {
    faces: prism(
      [
        [-0.03, -0.016],
        [0.034, -0.016],
        [0.012, -0.122],
        [-0.054, -0.122],
      ],
      'x',
      -0.015,
      0.015,
    ),
    color: POLYMER,
    slide: false,
  },
  // Magazine base plate.
  { faces: box(-0.016, 0.016, -0.128, -0.122, -0.058, 0.016), color: DARK, slide: false },
  // Trigger guard: front post and bottom bar.
  {
    faces: prism(
      [
        [0.07, -0.016],
        [0.078, -0.016],
        [0.074, -0.05],
        [0.066, -0.05],
      ],
      'x',
      -0.006,
      0.006,
    ),
    color: POLYMER,
    slide: false,
  },
  {
    faces: prism(
      [
        [0.03, -0.05],
        [0.074, -0.05],
        [0.074, -0.044],
        [0.03, -0.044],
      ],
      'x',
      -0.006,
      0.006,
    ),
    color: POLYMER,
    slide: false,
  },
  // Trigger.
  {
    faces: prism(
      [
        [0.046, -0.016],
        [0.054, -0.016],
        [0.05, -0.04],
        [0.044, -0.038],
      ],
      'x',
      -0.003,
      0.003,
    ),
    color: DARK,
    slide: false,
  },
  // Rear sight: two posts with a notch between them.
  { faces: box(-0.011, -0.0025, 0.032, 0.04, -0.014, -0.004), color: DARK, slide: true },
  { faces: box(0.0025, 0.011, 0.032, 0.04, -0.014, -0.004), color: DARK, slide: true },
  // Front sight.
  { faces: box(-0.002, 0.002, 0.032, 0.039, 0.156, 0.164), color: DARK, slide: true },
  // Gloved hand wrapped around the grip, thumb along the frame, and the sleeve.
  {
    faces: prism(
      [
        [-0.05, -0.008],
        [0.03, -0.048],
        [0.042, -0.064],
        [0.028, -0.116],
        [-0.054, -0.122],
        [-0.07, -0.07],
      ],
      'x',
      -0.022,
      0.024,
    ),
    color: GLOVE,
    slide: false,
  },
  { faces: box(0.012, 0.026, -0.024, -0.008, -0.04, 0.05), color: GLOVE, slide: false },
  {
    faces: prism(
      [
        [-0.062, -0.03],
        [-0.022, -0.118],
        [-0.15, -0.26],
        [-0.25, -0.17],
      ],
      'x',
      -0.032,
      0.036,
    ),
    color: SLEEVE,
    slide: false,
  },
];

/** Little lines on the slide's sides at the back (the grip serrations). */
const SERRATIONS: [V3, V3][] = (() => {
  const out: [V3, V3][] = [];
  for (let i = 0; i < 7; i++) {
    const z = SLIDE_BACK + 0.006 + i * 0.0055;
    for (const x of [SLIDE_W + 0.0003, -SLIDE_W - 0.0003]) {
      out.push([
        [x, 0.004, z],
        [x, 0.022, z],
      ]);
    }
  }
  return out;
})();

/** Ejection port on the right side of the slide. */
const PORT: V3[] = [
  [SLIDE_W + 0.0003, 0.008, 0.05],
  [SLIDE_W + 0.0003, 0.008, 0.095],
  [SLIDE_W + 0.0003, 0.024, 0.095],
  [SLIDE_W + 0.0003, 0.024, 0.05],
];

/** Muzzle, in model space. */
const MUZZLE: V3 = [0, 0.016, SLIDE_FRONT];

/** Light direction in view space (towards the light: up, left, a little behind). */
const LIGHT = (() => {
  const v: V3 = [-0.45, 0.8, -0.4];
  const l = Math.hypot(...v);
  return v.map((c) => c / l) as V3;
})();

export interface GunPose {
  /** 0..1 recoil kick, decaying after each shot. */
  kick: number;
  /** 0..1 muzzle flash strength. */
  flash: number;
}

const DEG = Math.PI / 180;
/** View-model field of view (horizontal), narrower than the world's so the gun isn't stretched. */
const GUN_FOV = 74;

function sub(a: V3, b: V3): V3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: V3, b: V3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** Draws the pistol held low on the right. */
export function drawGun(ctx: CanvasRenderingContext2D, w: number, h: number, pose: GunPose): void {
  const k = pose.kick;
  const focal = w / 2 / Math.tan((GUN_FOV * DEG) / 2);
  const cx = w / 2;
  const cy = h / 2;

  // Hold pose, plus recoil: muzzle rises and the gun pushes back.
  const yaw = -14 * DEG;
  const pitch = (2 + 9 * k) * DEG;
  const roll = -6 * DEG;
  const pos: V3 = [0.16, -0.115 + 0.01 * k, 0.4 - 0.035 * k];
  const slideBack = Math.min(1, k * 1.6) * 0.028;

  const cyw = Math.cos(yaw);
  const syw = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  // Pivot at the grip so recoil rotates around the hand.
  const pivot: V3 = [0, -0.06, 0];
  const toView = (p: V3, slide: boolean): V3 => {
    let x = p[0] - pivot[0];
    let y = p[1] - pivot[1];
    let z = p[2] - pivot[2] - (slide ? slideBack : 0);
    // Roll (around z), pitch (around x; positive lifts the muzzle), yaw (around y).
    [x, y] = [x * cr - y * sr, x * sr + y * cr];
    [y, z] = [y * cp + z * sp, -y * sp + z * cp];
    [x, z] = [x * cyw + z * syw, -x * syw + z * cyw];
    return [x + pivot[0] + pos[0], y + pivot[1] + pos[1], z + pivot[2] + pos[2]];
  };
  const project = (p: V3): [number, number] => [
    cx + (p[0] / p[2]) * focal,
    cy - (p[1] / p[2]) * focal,
  ];

  interface Drawn {
    pts: [number, number][];
    depth: number;
    fill: string;
  }
  const drawn: Drawn[] = [];
  for (const part of PARTS) {
    const views = part.faces.map((face) => face.map((p) => toView(p, part.slide)));
    // The part's centre, to point every face normal outwards.
    const mid: V3 = [0, 0, 0];
    let count = 0;
    for (const f of views) {
      for (const p of f) {
        mid[0] += p[0];
        mid[1] += p[1];
        mid[2] += p[2];
        count++;
      }
    }
    mid[0] /= count;
    mid[1] /= count;
    mid[2] /= count;
    for (const v of views) {
      const centre: V3 = [0, 0, 0];
      for (const p of v) {
        centre[0] += p[0] / v.length;
        centre[1] += p[1] / v.length;
        centre[2] += p[2] / v.length;
      }
      let n = cross(sub(v[1], v[0]), sub(v[2], v[0]));
      const len = Math.hypot(...n);
      if (len < 1e-12) continue;
      n = [n[0] / len, n[1] / len, n[2] / len];
      if (dot(n, sub(centre, mid)) < 0) n = [-n[0], -n[1], -n[2]];
      // Back faces (pointing away from the eye at the origin) are hidden.
      const toEye = -dot(n, centre) / Math.hypot(...centre);
      if (toEye <= 0) continue;
      const light = 0.3 + 0.7 * Math.max(0, dot(n, LIGHT));
      // A soft sheen on faces turned towards the eye.
      const sheen = toEye ** 6 * 0.22;
      const [r, g, b] = part.color;
      const c = (ch: number): number => Math.min(255, Math.round(ch * light + 255 * sheen));
      drawn.push({
        pts: v.map(project),
        depth: Math.hypot(...centre),
        fill: `rgb(${c(r)},${c(g)},${c(b)})`,
      });
    }
  }
  drawn.sort((a, b) => b.depth - a.depth);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, w / 1600);
  for (const d of drawn) {
    ctx.beginPath();
    ctx.moveTo(d.pts[0][0], d.pts[0][1]);
    for (let i = 1; i < d.pts.length; i++) ctx.lineTo(d.pts[i][0], d.pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = d.fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.stroke();
  }

  // Details on the right side of the slide (the side we see): port and serrations.
  const side = toView([SLIDE_W, 0.016, 0.07], true);
  const sideN = toView([SLIDE_W + 1, 0.016, 0.07], true);
  const outward = sub(sideN, side);
  if (dot(outward, side) < 0) {
    const port = PORT.map((p) => project(toView(p, true)));
    ctx.fillStyle = 'rgb(14,15,18)';
    ctx.beginPath();
    ctx.moveTo(port[0][0], port[0][1]);
    for (let i = 1; i < port.length; i++) ctx.lineTo(port[i][0], port[i][1]);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = Math.max(1, w / 1100);
  ctx.beginPath();
  for (const [a, b] of SERRATIONS) {
    if (a[0] > 0 !== dot(outward, side) < 0) continue;
    const pa = project(toView(a, true));
    const pb = project(toView(b, true));
    ctx.moveTo(pa[0], pa[1]);
    ctx.lineTo(pb[0], pb[1]);
  }
  ctx.stroke();

  // White dots on the sights.
  ctx.fillStyle = `rgb(${SIGHT.join(',')})`;
  for (const p of [
    [0, 0.0375, 0.157],
    [-0.0068, 0.038, -0.013],
    [0.0068, 0.038, -0.013],
  ] as V3[]) {
    const v = toView(p, true);
    const [x, y] = project(v);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, (0.0012 * focal) / v[2]), 0, Math.PI * 2);
    ctx.fill();
  }

  // Muzzle flash.
  if (pose.flash > 0) {
    const m = toView(MUZZLE, true);
    const [x, y] = project([m[0], m[1], m[2] + 0.02]);
    const r = (0.045 * focal) / m[2];
    const a = pose.flash;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, `rgba(255,250,225,${a})`);
    g.addColorStop(0.35, `rgba(255,205,110,${a * 0.85})`);
    g.addColorStop(1, 'rgba(255,150,50,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
