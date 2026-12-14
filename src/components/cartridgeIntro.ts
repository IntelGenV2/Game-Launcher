// Keep the PAL choreography in source time and scale the entire sequence together.
const palFrameSeconds = 39312 / 985248;
const sourceSeconds = 425 * palFrameSeconds;
export const introSeconds = 13;

type Context = CanvasRenderingContext2D;
type Ink = string | CanvasGradient;

function progress(time: number, start: number, end: number) {
  return Math.min(1, Math.max(0, (time - start) / (end - start)));
}

function smooth(value: number) {
  return value * value * (3 - 2 * value);
}

const spectrum = [
  "#004cff", "#56aff7", "#37f1f0", "#2ee955", "#bbf234",
  "#ffea00", "#ff891b", "#fa4039", "#fe67a8", "#bd22ff",
];

// Offsets on the C64's 40-column dot grid, in the original eight-dot reveal order.
const dotOrder = [
  17, 59, 250, 267, 269, 285, 467, 590, 18, 214, 243, 256, 395, 482, 534, 538,
  27, 62, 296, 527, 532, 564, 580, 588, 16, 60, 146, 396, 565, 571, 586, 591,
  33, 69, 71, 74, 255, 306, 529, 536, 32, 61, 67, 171, 273, 299, 355, 581,
  45, 245, 252, 261, 297, 356, 464, 475, 57, 134, 215, 257, 282, 289, 540, 551,
  20, 47, 48, 50, 132, 316, 424, 563, 12, 31, 34, 106, 294, 309, 403, 575,
  51, 64, 187, 295, 507, 548, 550, 587, 8, 52, 174, 301, 362, 442, 567, 577,
  11, 107, 175, 264, 271, 276, 291, 578, 14, 19, 58, 147, 249, 290, 504, 516,
  66, 307, 311, 323, 436, 526, 542, 569, 21, 35, 49, 186, 262, 423, 546, 554,
  46, 68, 72, 274, 383, 528, 544, 566, 7, 22, 23, 30, 268, 303, 531, 562,
  54, 70, 246, 260, 275, 476, 549, 595, 15, 95, 211, 212, 247, 298, 543, 592,
  4, 5, 44, 284, 426, 525, 530, 541, 29, 63, 251, 259, 314, 386, 535, 584,
  6, 92, 135, 244, 270, 283, 344, 537, 9, 28, 91, 272, 304, 313, 523, 524,
  56, 226, 254, 322, 387, 483, 568, 576, 73, 76, 258, 266, 343, 506, 522, 552,
  3, 55, 94, 287, 346, 384, 435, 594, 227, 248, 302, 347, 363, 427, 443, 503,
  300, 312, 315, 402, 539, 555, 556, 589, 10, 131, 242, 286, 292, 466, 570, 593,
  75, 263, 288, 310, 463, 515, 553, 582, 36, 42, 43, 172, 308, 547, 579, 583,
];

// Only the edges catching light are visible before the shell fills in.
const shell = new Path2D("M57 392 Q0 392 0 336 V132 Q0 75 57 75 H455 Q512 75 512 132");
const bevel = new Path2D("M19 307 Q19 354 67 354 H442 Q493 354 493 303 V176 Q493 127 447 127");
const bezel = new Path2D("M471.5 177.5 Q471.5 148.5 442.5 148.5 H69.5 Q40.5 148.5 40.5 177.5 V302.5 Q40.5 331.5 69.5 331.5 H442.5");
const contacts = [102, 188, 275, 361].map(x =>
  new Path2D(`M${x} 383 v37 q0 16 16 16`)
);
const slash = new Path2D("M0 42.5 A11 11 0 0 1 -11 31.5 V-31.5 A11 11 0 0 1 11 -31.5");
const strip = new Path2D("M451 288 Q449 284 444 284 H66.5 A7.5 7.5 0 0 0 66.5 299");

// Rounded, slightly oblique lettering for the solid half of the original wordmark.
const studio = new Path2D([
  "M48 0H15C5 0 0 6 0 15V19C0 28 5 33 15 33H31Q35 33 35 37V38Q35 42 31 42H0V54H34C44 54 49 48 49 39V34C49 25 44 21 34 21H18Q14 21 14 17V16Q14 12 18 12H48Z",
  "M53 0H101V13H84V54H70V13H53Z",
  "M106 0H120V35Q120 42 127 42H134Q141 42 141 35V0H155V36Q155 54 136 54H125Q106 54 106 36Z",
  "M162 0H191Q213 0 213 21V33Q213 54 191 54H162ZM176 13V41H190Q199 41 199 32V22Q199 13 190 13Z",
  "M220 0H234V54H220Z",
  "M261 0H273Q293 0 293 20V34Q293 54 273 54H261Q241 54 241 34V20Q241 0 261 0ZM263 13Q255 13 255 21V33Q255 41 263 41H271Q279 41 279 33V21Q279 13 271 13Z",
].join(" "));

function trace(ctx: Context, path: Path2D, length: number, fraction: number, ink: Ink, segments = 1) {
  if (fraction <= 0) return;
  const interval = length / segments;
  ctx.strokeStyle = ink;
  ctx.setLineDash(fraction >= 1 ? [] : [interval * fraction, interval * (1 - fraction)]);
  ctx.lineDashOffset = interval * (fraction / 2 - 0.1);
  ctx.stroke(path);
}

function drawOutline(ctx: Context, t: number) {
  const steel = ctx.createLinearGradient(40, 75, 310, 420);
  steel.addColorStop(0, "#f2f6ff");
  steel.addColorStop(0.55, "#78818e");
  steel.addColorStop(1, "#c3cad2");
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 2.4;
  trace(ctx, shell, 878, smooth(progress(t, 1.85, 4.39)), steel, 3);
  ctx.lineWidth = 2;
  trace(ctx, bevel, 735, smooth(progress(t, 0.75, 4.15)), "#747d88", 2);
  ctx.lineWidth = 2.8;
  trace(ctx, bezel, 1014, smooth(progress(t, -0.1, 3.45)), "#e8eaf1", 3);
  // Grow each open highlight along its own contour, never around the unlit side.
  const edge = (path: Path2D, length: number, amount: number, ink: Ink) => {
    if (!amount) return;
    ctx.setLineDash([length * amount, length]);
    ctx.lineDashOffset = -length * 0.6 * (1 - amount);
    ctx.strokeStyle = ink;
    ctx.stroke(path);
  };
  const tint = 55 + 23 * smooth(progress(t, 1.8, 4.25));
  const outlineInk = (color: string) => `color-mix(in srgb, ${color} ${tint}%, #343c48)`;
  ctx.lineWidth = 2.2;
  contacts.forEach((path, i) => {
    edge(path, 63, smooth(progress(t, 1.05 + i * 0.1, 3.26 + i * 0.14)), outlineInk("#ffce28"));
  });
  spectrum.forEach((color, i) => {
    ctx.save();
    ctx.translate(85.5 + i * 38.3, 227);
    ctx.rotate(0.647);
    edge(slash, 115, smooth(progress(t, 0.44 + 0.1 * i, 3.11 + 0.095 * i)), outlineInk(color));
    ctx.restore();
  });
  const ink = ctx.createLinearGradient(60, 0, 452, 0);
  spectrum.forEach((color, i) => ink.addColorStop(i / (spectrum.length - 1), outlineInk(color)));
  edge(strip, 411, smooth(progress(t, 0.65, 3.22)), ink);
  ctx.restore();
}

function drawSpectrum(ctx: Context, t: number) {
  const phase = Math.max(0, t - 12.38) * 5.25;
  const offset = phase - Math.floor(phase);
  const step = 394 / spectrum.length;
  const left = 59 - offset * step;
  const ink = ctx.createLinearGradient(left, 0, left + 394 + step, 0);
  for (let i = 0; i <= spectrum.length + 1; i++) {
    ink.addColorStop(i / (spectrum.length + 1), spectrum[(i + Math.floor(phase)) % spectrum.length]);
  }
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.roundRect(59, 284, 394, 15, 7.5);
  ctx.fill();
}

function drawTitle(ctx: Context, t: number, accent: string, hot: string) {
  const enter = progress(t, 6.58, 8.16);
  if (!enter) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(154, 471, 652, 117);
  ctx.clip();
  ctx.translate(204 + 608 * (1 - enter) ** 3, 492);
  ctx.transform(1.12, 0, -0.11, 1.22, 0, 0);
  const face = ctx.createLinearGradient(50, 0, 283, 55);
  face.addColorStop(0, "#ffffff");
  face.addColorStop(0.64, "#e7f0fa");
  face.addColorStop(1, hot);
  ctx.fillStyle = "#455463";
  for (let z = 4; z > 0; z--) {
    ctx.save();
    ctx.translate(0.36 * z, z);
    ctx.fill(studio, "evenodd");
    ctx.restore();
  }
  ctx.fillStyle = face;
  ctx.fill(studio, "evenodd");
  ctx.restore();

  const ink = ctx.createLinearGradient(552, 487, 761, 569);
  ink.addColorStop(0, hot);
  ink.addColorStop(1, accent);
  ctx.fillStyle = ink;
  ctx.beginPath();
  for (let i = 0; i < dotOrder.length; i++) {
    const start = (210 + Math.floor(i / 8)) * palFrameSeconds;
    const appear = progress(t, start, start + 0.1);
    if (!appear) break;
    const column = dotOrder[i] % 40 - 2;
    const x = 552 + column * 6 + Math.floor(column / 12) * 6;
    const y = 482 + Math.floor(dotOrder[i] / 40) * 6.1;
    const radius = 2.59 * smooth(appear);
    ctx.moveTo(x + radius, y);
    ctx.arc(x, y, radius, 0, Math.PI * 2);
  }
  ctx.fill();
}

export function drawIntro(ctx: Context, image: HTMLImageElement, elapsed: number, accent: string, hot: string) {
  const t = elapsed * sourceSeconds / introSeconds;
  const reveal = smooth(progress(t, 4.45, 5.95));
  const fade = smooth(progress(t, 12.36, 15.16));
  ctx.save();
  ctx.scale(ctx.canvas.width / 960, ctx.canvas.height / 600);
  ctx.clearRect(0, 0, 960, 600);
  ctx.save();
  // Align the visible 512 x 362 body of the supplied PNG with the native cartridge.
  ctx.translate(168, 24 - 75 * 624 / 512);
  ctx.scale(624 / 512, 624 / 512);
  if (reveal < 1) {
    ctx.globalAlpha = 1 - reveal;
    drawOutline(ctx, t);
  }
  if (reveal > 0 && fade < 1) {
    ctx.globalAlpha = reveal * (1 - fade);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, 512, 512);
  }
  if (t > 12.36) {
    ctx.globalAlpha = smooth(progress(t, 12.36, 12.58));
    drawSpectrum(ctx, t);
  }
  ctx.restore();
  ctx.globalAlpha = 1 - fade;
  if (fade < 1) drawTitle(ctx, t, accent, hot);
  ctx.restore();
}
