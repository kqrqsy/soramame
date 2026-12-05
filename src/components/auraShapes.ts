/**
 * オーラの粒の形を、キャンバスに描く（SPEC §8.3）。
 * どれもこのアプリのコードで描く、簡単な図形。東方Projectのキャラクターは描かない（SPEC §8.4・§9.2）。
 * 描く前に、キャンバスの原点を粒の中心に動かしておく。
 */
import type { AuraEffect, ShapeKind } from '../data/auras';

const TAU = Math.PI * 2;

/** 描くのに使う粒の情報 */
export interface DrawParticle {
  size: number;
  color: string;
  rotation: number;
  vx: number;
  vy: number;
  age: number;
  phase: number;
}

type Ctx = CanvasRenderingContext2D;
type Drawer = (ctx: Ctx, p: DrawParticle, effect: AuraEffect) => void;

function circlePath(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, TAU);
}

function fillCircle(ctx: Ctx, x: number, y: number, r: number, color: string) {
  circlePath(ctx, x, y, r);
  ctx.fillStyle = color;
  ctx.fill();
}

/** とがった星（points 個のとがり。inner は内側の半径の割合） */
function starPath(ctx: Ctx, r: number, points: number, inner: number) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? r : r * inner;
    const a = (i / (points * 2)) * TAU - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
    else ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
  }
  ctx.closePath();
}

/** 葉っぱの形（上下にとがる） */
function leafPath(ctx: Ctx, length: number, width: number) {
  ctx.beginPath();
  ctx.moveTo(0, -length / 2);
  ctx.quadraticCurveTo(width, 0, 0, length / 2);
  ctx.quadraticCurveTo(-width, 0, 0, -length / 2);
  ctx.closePath();
}

/** 動いている向き（ラジアン）。止まっていれば粒の向き */
function headingOf(p: DrawParticle): number {
  return p.vx !== 0 || p.vy !== 0 ? Math.atan2(p.vy, p.vx) : p.rotation;
}

const DRAWERS: Record<ShapeKind, Drawer> = {
  dot: (ctx, p) => fillCircle(ctx, 0, 0, p.size / 2, p.color),

  fluff: (ctx, p) => {
    // タンポポの綿毛：真ん中の点から細い毛が広がる
    const r = p.size / 2;
    ctx.rotate(p.rotation);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
    fillCircle(ctx, 0, 0, r * 0.22, p.color);
  },

  bubble: (ctx, p) => {
    const r = p.size / 2;
    circlePath(ctx, 0, 0, r);
    ctx.fillStyle = p.color;
    ctx.globalAlpha *= 0.35;
    ctx.fill();
    ctx.globalAlpha /= 0.35;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.65, Math.PI * 1.1, Math.PI * 1.45);
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  },

  cloud: (ctx, p) => {
    const r = p.size / 2;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(-r * 0.45, r * 0.1, r * 0.45, 0, TAU);
    ctx.arc(r * 0.05, -r * 0.15, r * 0.55, 0, TAU);
    ctx.arc(r * 0.55, r * 0.15, r * 0.4, 0, TAU);
    ctx.fill();
  },

  steam: (ctx, p) => {
    // ゆらゆら上る湯気
    const h = p.size;
    const sway = Math.sin(p.age * 4 + p.phase) * h * 0.15;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = Math.max(0.8, h * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.bezierCurveTo(h * 0.3 + sway, h * 0.15, -h * 0.3 + sway, -h * 0.15, sway, -h / 2);
    ctx.stroke();
  },

  confetti: (ctx, p) => {
    ctx.rotate(p.rotation);
    // くるくる回って見えるよう、横幅を変える
    ctx.scale(Math.cos(p.age * 6 + p.phase), 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
  },

  leaf: (ctx, p) => {
    ctx.rotate(p.rotation);
    leafPath(ctx, p.size, p.size * 0.45);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.moveTo(0, -p.size / 2);
    ctx.lineTo(0, p.size / 2);
    ctx.stroke();
  },

  drop: (ctx, p) => {
    // しずく：動く向きの反対にとがる（落ちる雨粒は上がとがる）
    const r = p.size / 2;
    ctx.rotate(headingOf(p) - Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.4);
    ctx.bezierCurveTo(r, -r * 0.2, r, r, 0, r);
    ctx.bezierCurveTo(-r, r, -r, -r * 0.2, 0, -r * 1.4);
    ctx.fillStyle = p.color;
    ctx.fill();
  },

  feather: (ctx, p) => {
    ctx.rotate(p.rotation * 0.3 + Math.sin(p.age * 2 + p.phase) * 0.5);
    leafPath(ctx, p.size, p.size * 0.32);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.strokeStyle = '#c9d6df';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, -p.size / 2);
    ctx.lineTo(0, p.size / 2 + p.size * 0.12);
    ctx.stroke();
  },

  star: (ctx, p) => {
    ctx.rotate(p.rotation);
    starPath(ctx, p.size / 2, 5, 0.45);
    ctx.fillStyle = p.color;
    ctx.fill();
  },

  breeze: (ctx, p) => {
    // 風のすじ：ゆるい曲線
    const r = p.size / 2;
    ctx.rotate(headingOf(p));
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 0.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.bezierCurveTo(-r * 0.3, -r * 0.5, r * 0.3, r * 0.5, r, -r * 0.1);
    ctx.stroke();
  },

  ring: (ctx, p) => {
    circlePath(ctx, 0, 0, p.size / 2);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  },

  petal: (ctx, p) => {
    // 花びら：先に小さな切れこみ
    const r = p.size / 2;
    ctx.rotate(p.rotation);
    ctx.beginPath();
    ctx.moveTo(0, r);
    ctx.bezierCurveTo(r * 0.95, r * 0.35, r * 0.65, -r * 0.8, r * 0.18, -r);
    ctx.lineTo(0, -r * 0.72);
    ctx.lineTo(-r * 0.18, -r);
    ctx.bezierCurveTo(-r * 0.65, -r * 0.8, -r * 0.95, r * 0.35, 0, r);
    ctx.closePath();
    ctx.fillStyle = p.color;
    ctx.fill();
  },

  maple: (ctx, p) => {
    ctx.rotate(p.rotation);
    starPath(ctx, p.size / 2, 5, 0.5);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, p.size * 0.55);
    ctx.stroke();
  },

  snowflake: (ctx, p) => {
    const r = p.size / 2;
    ctx.rotate(p.rotation);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 0.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      ctx.moveTo(0, 0);
      ctx.lineTo(cos * r, sin * r);
      // 枝
      const bx = cos * r * 0.55;
      const by = sin * r * 0.55;
      for (const side of [-1, 1]) {
        const b = a + side * 0.7;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(b) * r * 0.3, by + Math.sin(b) * r * 0.3);
      }
    }
    ctx.stroke();
  },

  bean: (ctx, p) => {
    // コーヒー豆
    ctx.rotate(p.rotation);
    ctx.beginPath();
    ctx.ellipse(0, 0, p.size * 0.36, p.size * 0.5, 0, 0, TAU);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,20,10,0.6)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(0, -p.size * 0.45);
    ctx.bezierCurveTo(-p.size * 0.12, -p.size * 0.15, p.size * 0.12, p.size * 0.15, 0, p.size * 0.45);
    ctx.stroke();
  },

  flower: (ctx, p) => {
    // ひまわり：黄色い花びらと茶色の真ん中
    const r = p.size / 2;
    ctx.rotate(p.rotation);
    ctx.fillStyle = p.color;
    for (let i = 0; i < 10; i++) {
      ctx.save();
      ctx.rotate((i / 10) * TAU);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.62, r * 0.2, r * 0.38, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    fillCircle(ctx, 0, 0, r * 0.38, '#7a4a22');
  },

  note: (ctx, p) => {
    // 音符（8分音符）
    const s = p.size;
    ctx.rotate(Math.sin(p.age * 3 + p.phase) * 0.25);
    ctx.fillStyle = p.color;
    ctx.strokeStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(-s * 0.15, s * 0.3, s * 0.2, s * 0.14, -0.4, 0, TAU);
    ctx.fill();
    ctx.lineWidth = Math.max(0.6, s * 0.08);
    ctx.beginPath();
    ctx.moveTo(s * 0.03, s * 0.28);
    ctx.lineTo(s * 0.03, -s * 0.45);
    ctx.quadraticCurveTo(s * 0.35, -s * 0.3, s * 0.3, -s * 0.05);
    ctx.stroke();
  },

  ginkgo: (ctx, p) => {
    // 銀杏の葉：扇の形
    const r = p.size / 2;
    ctx.rotate(p.rotation);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.5);
    ctx.arc(0, r * 0.5, r * 1.1, -Math.PI * 0.82, -Math.PI * 0.18);
    ctx.closePath();
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.5);
    ctx.lineTo(0, r);
    ctx.stroke();
  },

  butterfly: (ctx, p) => {
    const r = p.size / 2;
    // 羽ばたき
    const flap = 0.35 + 0.65 * Math.abs(Math.sin(p.age * 9 + p.phase));
    ctx.rotate(Math.sin(p.phase) * 0.4);
    ctx.fillStyle = p.color;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side * flap, 1);
      ctx.beginPath();
      ctx.ellipse(r * 0.45, -r * 0.25, r * 0.5, r * 0.4, -0.5, 0, TAU);
      ctx.ellipse(r * 0.35, r * 0.35, r * 0.32, r * 0.28, 0.5, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#5a4636';
    ctx.fillRect(-r * 0.06, -r * 0.5, r * 0.12, r);
  },

  clover: (ctx, p) => {
    const r = p.size / 2;
    ctx.rotate(p.rotation);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      fillCircle(ctx, Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, r * 0.36, p.color);
    }
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(r * 0.2, r * 0.7, r * 0.1, r);
    ctx.stroke();
  },

  goldfish: (ctx, p) => {
    const r = p.size / 2;
    // 泳ぐ向きに頭を向ける
    ctx.rotate(headingOf(p));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(r * 0.15, 0, r * 0.55, r * 0.35, 0, 0, TAU);
    ctx.fill();
    const wag = Math.sin(p.age * 8 + p.phase) * r * 0.15;
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, 0);
    ctx.lineTo(-r, -r * 0.45 + wag);
    ctx.lineTo(-r * 0.8, wag);
    ctx.lineTo(-r, r * 0.45 + wag);
    ctx.closePath();
    ctx.fill();
    fillCircle(ctx, r * 0.45, -r * 0.08, Math.max(0.4, r * 0.07), '#2b1a10');
  },

  shootingStar: (ctx, p) => {
    // 流れ星：動く向きの後ろに尾を引く
    const r = p.size / 2;
    ctx.rotate(headingOf(p));
    const tail = ctx.createLinearGradient(0, 0, -r * 5, 0);
    tail.addColorStop(0, p.color);
    tail.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = tail;
    ctx.lineWidth = Math.max(0.8, r * 0.45);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-r * 5, 0);
    ctx.stroke();
    starPath(ctx, r * 0.8, 4, 0.4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  },

  rainbow: (ctx, p, effect) => {
    // 虹：小さな半円を重ねる
    const r = p.size / 2;
    const colors = effect.colors;
    const band = r / (colors.length + 2);
    ctx.lineWidth = band;
    colors.forEach((color, i) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(0, r * 0.3, r - i * band, Math.PI, TAU);
      ctx.stroke();
    });
  },

  aurora: (ctx, p) => {
    // オーロラ：上から下へ薄くなる、ゆらめくカーテン
    const w = p.size * 0.6;
    const h = p.size;
    const sway = Math.sin(p.age * 1.5 + p.phase) * w * 0.25;
    const fill = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    fill.addColorStop(0, p.color);
    fill.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + sway, -h / 2);
    ctx.quadraticCurveTo(sway * 2, -h / 2 - h * 0.1, w / 2 + sway, -h / 2);
    ctx.lineTo(w / 2, h / 2);
    ctx.lineTo(-w / 2, h / 2);
    ctx.closePath();
    ctx.fill();
  },

  sparkle: (ctx, p) => {
    // きらめき：4つのとがり
    const r = p.size / 2;
    const twinkle = 0.7 + 0.3 * Math.sin(p.age * 10 + p.phase);
    ctx.rotate(p.rotation * 0.2);
    ctx.scale(twinkle, twinkle);
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.quadraticCurveTo(0, 0, 0, r);
    ctx.quadraticCurveTo(0, 0, -r, 0);
    ctx.quadraticCurveTo(0, 0, 0, -r);
    ctx.fillStyle = p.color;
    ctx.fill();
  },

  bolt: (ctx, p) => {
    // 稲妻：ぎざぎざの線（ちらつく）
    const h = p.size;
    if (Math.sin(p.age * 40 + p.phase) < -0.3) return;
    ctx.rotate(Math.sin(p.phase) * 0.4);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(h * 0.1, -h / 2);
    ctx.lineTo(-h * 0.15, -h * 0.05);
    ctx.lineTo(h * 0.12, -h * 0.02);
    ctx.lineTo(-h * 0.1, h / 2);
    ctx.stroke();
  },

  lantern: (ctx, p) => {
    // 灯籠：やわらかく光る四角い灯り
    const w = p.size * 0.6;
    const h = p.size * 0.8;
    ctx.rotate(Math.sin(p.age * 1.2 + p.phase) * 0.12);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, w * 0.25);
    ctx.fill();
    ctx.fillStyle = '#fff6dc';
    ctx.globalAlpha *= 0.7;
    ctx.fillRect(-w * 0.25, -h * 0.3, w * 0.5, h * 0.6);
    ctx.globalAlpha /= 0.7;
    ctx.fillStyle = '#8a4b1f';
    ctx.fillRect(-w * 0.55, -h / 2 - h * 0.08, w * 1.1, h * 0.12);
    ctx.fillRect(-w * 0.55, h / 2 - h * 0.04, w * 1.1, h * 0.12);
  },

  magicCircle: (ctx, p) => {
    // 光の魔法陣：二重の円と六芒星。ゆっくり回る
    const r = p.size / 2;
    ctx.scale(1, 0.55); // 足もとに寝かせて見せる
    ctx.rotate(p.age * 0.8);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 0.8;
    circlePath(ctx, 0, 0, r);
    ctx.stroke();
    circlePath(ctx, 0, 0, r * 0.8);
    ctx.stroke();
    for (const offset of [0, Math.PI]) {
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = offset + (i / 3) * TAU - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
        else ctx.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
      }
      ctx.closePath();
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      fillCircle(ctx, Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, 0.5, p.color);
    }
  },

  rice: (ctx, p) => {
    // 米粒弾：白い芯と色のふち。飛ぶ向きに細長い
    ctx.rotate(headingOf(p) + Math.PI / 2);
    ctx.beginPath();
    ctx.ellipse(0, 0, p.size * 0.28, p.size * 0.55, 0, 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = p.color;
    ctx.lineWidth = Math.max(0.8, p.size * 0.2);
    ctx.stroke();
  },

  ofuda: (ctx, p) => {
    // お札：白い紙に赤いふちと模様（文字は書かない）
    const w = p.size * 0.42;
    const h = p.size;
    ctx.rotate(p.rotation);
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = '#d0312d';
    ctx.lineWidth = 0.6;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.35);
    ctx.lineTo(0, h * 0.35);
    ctx.moveTo(-w * 0.25, -h * 0.15);
    ctx.lineTo(w * 0.25, -h * 0.15);
    ctx.moveTo(-w * 0.25, h * 0.1);
    ctx.lineTo(w * 0.25, h * 0.1);
    ctx.stroke();
  },

  yinYang: (ctx, p) => {
    // 陰陽玉：紅白の太極図
    const r = p.size / 2;
    ctx.rotate(p.age * 3);
    fillCircle(ctx, 0, 0, r, '#ffffff');
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    ctx.arc(0, r / 2, r / 2, Math.PI / 2, -Math.PI / 2, true);
    ctx.arc(0, -r / 2, r / 2, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.closePath();
    ctx.fillStyle = p.color;
    ctx.fill();
    fillCircle(ctx, 0, -r / 2, r * 0.15, '#ffffff');
    fillCircle(ctx, 0, r / 2, r * 0.15, p.color);
    circlePath(ctx, 0, 0, r);
    ctx.strokeStyle = 'rgba(90,20,20,0.6)';
    ctx.lineWidth = 0.5;
    ctx.stroke();
  },

  wisp: (ctx, p) => {
    // 人魂：丸い頭と、ゆらめく尾
    const r = p.size / 2;
    const sway = Math.sin(p.age * 5 + p.phase) * r * 0.35;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(0, -r * 0.3, r * 0.55, Math.PI * 0.95, Math.PI * 0.05, false);
    ctx.quadraticCurveTo(r * 0.4, r * 0.4, sway, r * 1.2);
    ctx.quadraticCurveTo(-r * 0.2, r * 0.4, -r * 0.55, -r * 0.2);
    ctx.closePath();
    ctx.fill();
    fillCircle(ctx, 0, -r * 0.35, r * 0.25, '#ffffff');
  },

  starBullet: (ctx, p) => {
    // 星弾：色の星に白い芯
    ctx.rotate(p.rotation + p.age * 4);
    starPath(ctx, p.size / 2, 5, 0.48);
    ctx.fillStyle = p.color;
    ctx.fill();
    starPath(ctx, p.size * 0.25, 5, 0.48);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  },

  mist: (ctx, p) => {
    // 紅い霧：ふちがぼやけた円
    const r = p.size / 2;
    const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    fill.addColorStop(0, p.color);
    fill.addColorStop(1, 'rgba(255,255,255,0)');
    circlePath(ctx, 0, 0, r);
    ctx.fillStyle = fill;
    ctx.fill();
  },

  barrier: (ctx, p) => {
    // 結界の光：重なった2つの四角と円。ゆっくり回る
    const r = p.size / 2;
    ctx.rotate(p.age * 0.9 + p.phase);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 0.9;
    for (const a of [0, Math.PI / 4]) {
      ctx.save();
      ctx.rotate(a);
      ctx.strokeRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
      ctx.restore();
    }
    circlePath(ctx, 0, 0, r);
    ctx.stroke();
  },

  // ---------------- DESIGN-UPDATE-2 で足した形 ----------------

  paperPlane: (ctx, p) => {
    // 紙ひこうき：とがった三角と、まん中の折り目。飛ぶ向きを向く
    const r = p.size / 2;
    ctx.rotate(headingOf(p) + Math.sin(p.age * 3 + p.phase) * 0.15);
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(-r, -r * 0.7);
    ctx.lineTo(-r * 0.55, 0);
    ctx.lineTo(-r, r * 0.7);
    ctx.closePath();
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,110,140,0.45)';
    ctx.lineWidth = 0.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(-r * 0.55, 0);
    ctx.stroke();
  },

  cube: (ctx, p) => {
    // 角砂糖：小さな四角と、うすい影
    const s = p.size * 0.8;
    ctx.rotate(p.rotation);
    ctx.fillStyle = p.color;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.fillStyle = 'rgba(150,130,100,0.18)';
    ctx.fillRect(s * 0.1, -s / 2, s * 0.4, s);
    ctx.strokeStyle = 'rgba(120,100,80,0.3)';
    ctx.lineWidth = 0.4;
    ctx.strokeRect(-s / 2, -s / 2, s, s);
  },

  swirl: (ctx, p) => {
    // ミルクのうず：真ん中から外へ広がる、うずまきの線
    const r = p.size / 2;
    const turns = Math.PI * 3;
    ctx.rotate(p.rotation + p.age * 0.6);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = Math.max(0.6, p.size * 0.07);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const t = (i / 40) * turns;
      const radius = (r * t) / turns;
      if (i === 0) ctx.moveTo(0, 0);
      else ctx.lineTo(Math.cos(t) * radius, Math.sin(t) * radius);
    }
    ctx.stroke();
  },

  acorn: (ctx, p) => {
    // どんぐり：丸い実と、ぼうしと、短い軸
    const r = p.size / 2;
    ctx.rotate(p.rotation * 0.3 + Math.sin(p.age * 2 + p.phase) * 0.3);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.15, r * 0.55, r * 0.75, 0, 0, TAU);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.35, r * 0.68, r * 0.38, 0, Math.PI, TAU);
    ctx.lineTo(r * 0.68, -r * 0.25);
    ctx.lineTo(-r * 0.68, -r * 0.25);
    ctx.closePath();
    ctx.fillStyle = '#5c3a1e';
    ctx.fill();
    ctx.strokeStyle = '#5c3a1e';
    ctx.lineWidth = Math.max(0.5, r * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.7);
    ctx.lineTo(r * 0.1, -r * 0.95);
    ctx.stroke();
  },

  stamp: (ctx, p) => {
    // 切手：ふちがギザギザの白い紙に、色の絵
    const half = p.size / 2;
    const bumps = 5;
    const bump = p.size / bumps / 2;
    ctx.rotate(p.rotation * 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-half, -half, p.size, p.size);
    for (let i = 0; i < bumps; i++) {
      const t = -half + bump + i * bump * 2;
      for (const [x, y] of [
        [t, -half],
        [t, half],
        [-half, t],
        [half, t],
      ] as const) {
        fillCircle(ctx, x, y, bump * 0.75, '#ffffff');
      }
    }
    ctx.fillStyle = p.color;
    ctx.fillRect(-half * 0.65, -half * 0.65, half * 1.3, half * 1.3);
    fillCircle(ctx, half * 0.15, -half * 0.1, half * 0.3, 'rgba(255,255,255,0.75)');
  },

  ticket: (ctx, p) => {
    // 半券：細長い紙と、切り取り線
    const w = p.size;
    const h = p.size * 0.45;
    ctx.rotate(p.rotation * 0.4 + Math.sin(p.age * 2 + p.phase) * 0.2);
    ctx.fillStyle = p.color;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = 'rgba(120,95,60,0.45)';
    ctx.lineWidth = 0.4;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.setLineDash([0.8, 0.8]);
    ctx.beginPath();
    ctx.moveTo(w * 0.22, -h / 2);
    ctx.lineTo(w * 0.22, h / 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(120,95,60,0.45)';
    ctx.fillRect(-w * 0.38, -h * 0.18, w * 0.42, h * 0.12);
    ctx.fillRect(-w * 0.38, h * 0.06, w * 0.3, h * 0.12);
  },

  arrow: (ctx, p) => {
    // 矢印：進む向きを向いた、2つの「＞」。前後にゆれる
    const r = p.size / 2;
    ctx.rotate(headingOf(p));
    ctx.translate(Math.sin(p.age * 4 + p.phase) * r * 0.3, 0);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = Math.max(0.9, p.size * 0.16);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const x of [-r * 0.45, r * 0.35]) {
      ctx.beginPath();
      ctx.moveTo(x - r * 0.45, -r * 0.6);
      ctx.lineTo(x + r * 0.15, 0);
      ctx.lineTo(x - r * 0.45, r * 0.6);
      ctx.stroke();
    }
  },

  leafBoat: (ctx, p) => {
    // 笹舟：両はしのとがった舟と、まん中の折り
    const r = p.size / 2;
    ctx.rotate(Math.sin(p.age * 2 + p.phase) * 0.18);
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.15);
    ctx.quadraticCurveTo(0, r * 0.75, r, -r * 0.15);
    ctx.quadraticCurveTo(0, r * 0.25, -r, -r * 0.15);
    ctx.closePath();
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, r * 0.12);
    ctx.lineTo(0, -r * 0.5);
    ctx.lineTo(r * 0.3, r * 0.12);
    ctx.closePath();
    ctx.fillStyle = '#3f7d3a';
    ctx.fill();
  },

  ladybug: (ctx, p) => {
    // てんとう虫：赤い丸に、黒い頭と点
    const r = p.size / 2;
    ctx.rotate(p.rotation * 0.4);
    fillCircle(ctx, 0, -r * 0.78, r * 0.42, '#1f1f1f');
    fillCircle(ctx, 0, 0, r * 0.85, p.color);
    ctx.strokeStyle = '#1f1f1f';
    ctx.lineWidth = Math.max(0.3, r * 0.1);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.85);
    ctx.lineTo(0, r * 0.85);
    ctx.stroke();
    for (const [x, y] of [
      [-0.4, -0.25],
      [0.4, -0.25],
      [-0.45, 0.3],
      [0.45, 0.3],
    ] as const) {
      fillCircle(ctx, x * r, y * r, r * 0.17, '#1f1f1f');
    }
  },

  morningGlory: (ctx, p) => {
    // 朝顔：丸い花と、白い星の筋
    const r = p.size / 2;
    ctx.rotate(p.rotation);
    fillCircle(ctx, 0, 0, r, p.color);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = Math.max(0.4, r * 0.12);
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
    }
    ctx.stroke();
    fillCircle(ctx, 0, 0, r * 0.28, '#ffffff');
  },

  wisteria: (ctx, p) => {
    // 藤：上が広く、下がすぼまる花の房
    const r = p.size / 2;
    ctx.rotate(Math.sin(p.age * 1.5 + p.phase) * 0.2);
    ctx.strokeStyle = '#6f9a4f';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.05);
    ctx.lineTo(0, r * 0.6);
    ctx.stroke();
    const rows = [3, 3, 2, 2, 1];
    rows.forEach((n, row) => {
      const y = -r * 0.75 + row * r * 0.4;
      const bead = r * (0.26 - row * 0.03);
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * bead * 1.6;
        ctx.globalAlpha *= row % 2 === 0 ? 1 : 0.85;
        fillCircle(ctx, x, y, bead, p.color);
        ctx.globalAlpha /= row % 2 === 0 ? 1 : 0.85;
      }
    });
  },

  hydrangea: (ctx, p) => {
    // 紫陽花：小さな4枚の花びらの花が、丸く集まる
    const r = p.size / 2;
    ctx.rotate(p.rotation * 0.3);
    const spots: ReadonlyArray<readonly [number, number]> = [
      [0, 0],
      [0.55, 0],
      [-0.55, 0],
      [0.28, 0.48],
      [-0.28, 0.48],
      [0.28, -0.48],
      [-0.28, -0.48],
    ];
    for (const [sx, sy] of spots) {
      const cx = sx * r;
      const cy = sy * r;
      const petal = r * 0.14;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + Math.PI / 4;
        fillCircle(ctx, cx + Math.cos(a) * petal, cy + Math.sin(a) * petal, petal * 1.05, p.color);
      }
      fillCircle(ctx, cx, cy, petal * 0.45, '#ffffff');
    }
  },

  camellia: (ctx, p) => {
    // 椿：丸い5枚の花びらと、黄色いしべ
    const r = p.size / 2;
    ctx.rotate(p.rotation);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      fillCircle(ctx, Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, r * 0.52, p.color);
    }
    fillCircle(ctx, 0, 0, r * 0.32, '#ffd23f');
    fillCircle(ctx, 0, 0, r * 0.14, '#f2a516');
  },

  dandelion: (ctx, p) => {
    // たんぽぽ：細い花びらがたくさん
    const r = p.size / 2;
    ctx.rotate(p.rotation);
    ctx.fillStyle = p.color;
    for (let i = 0; i < 16; i++) {
      ctx.save();
      ctx.rotate((i / 16) * TAU);
      ctx.beginPath();
      ctx.ellipse(r * 0.55, 0, r * 0.45, r * 0.11, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    fillCircle(ctx, 0, 0, r * 0.3, '#f0b400');
  },

  windChime: (ctx, p) => {
    // 風鈴：丸い鈴と、ゆれる短冊
    const r = p.size / 2;
    const sway = Math.sin(p.age * 3 + p.phase) * 0.35;
    ctx.rotate(sway * 0.4);
    ctx.beginPath();
    ctx.arc(0, -r * 0.1, r * 0.7, Math.PI, TAU);
    ctx.lineTo(r * 0.7, r * 0.2);
    ctx.lineTo(-r * 0.7, r * 0.2);
    ctx.closePath();
    ctx.fillStyle = p.color;
    ctx.globalAlpha *= 0.85;
    ctx.fill();
    ctx.globalAlpha /= 0.85;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.4;
    ctx.stroke();
    ctx.save();
    ctx.translate(0, r * 0.2);
    ctx.rotate(sway);
    ctx.strokeStyle = '#9aa7b3';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, r * 0.55);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-r * 0.18, r * 0.55, r * 0.36, r * 0.65);
    ctx.restore();
  },

  pinwheel: (ctx, p, effect) => {
    // 風車：4枚の羽が、くるくる回る
    const r = p.size / 2;
    ctx.rotate(p.rotation + p.age * 6);
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i / 4) * TAU);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r);
      ctx.lineTo(r * 0.65, -r * 0.35);
      ctx.closePath();
      ctx.fillStyle = effect.colors[i % effect.colors.length] ?? p.color;
      ctx.fill();
      ctx.restore();
    }
    fillCircle(ctx, 0, 0, r * 0.14, '#ffffff');
  },

  heart: (ctx, p) => {
    // ラテアート：ハートと、内側のうすい線
    const r = p.size / 2;
    ctx.rotate(Math.sin(p.phase) * 0.3);
    const heartPath = (s: number) => {
      ctx.beginPath();
      ctx.moveTo(0, s * 0.85);
      ctx.bezierCurveTo(-s * 1.2, s * 0.05, -s * 0.6, -s * 0.95, 0, -s * 0.35);
      ctx.bezierCurveTo(s * 0.6, -s * 0.95, s * 1.2, s * 0.05, 0, s * 0.85);
      ctx.closePath();
    };
    heartPath(r);
    ctx.fillStyle = p.color;
    ctx.fill();
    heartPath(r * 0.55);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = Math.max(0.4, r * 0.08);
    ctx.stroke();
  },

  hotAirBalloon: (ctx, p, effect) => {
    // 気球：しま模様の丸い球皮と、小さなかご
    const r = p.size / 2;
    ctx.rotate(Math.sin(p.age * 1.2 + p.phase) * 0.1);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, -r * 0.25, r * 0.72, Math.PI * 0.8, Math.PI * 2.2);
    ctx.lineTo(r * 0.22, r * 0.55);
    ctx.lineTo(-r * 0.22, r * 0.55);
    ctx.closePath();
    ctx.fillStyle = effect.colors[0] ?? p.color;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = effect.colors[1] ?? '#ffffff';
    for (const x of [-r * 0.45, r * 0.15]) ctx.fillRect(x, -r, r * 0.3, r * 1.6);
    ctx.restore();
    ctx.strokeStyle = '#6b4a2e';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, r * 0.55);
    ctx.lineTo(-r * 0.15, r * 0.75);
    ctx.moveTo(r * 0.2, r * 0.55);
    ctx.lineTo(r * 0.15, r * 0.75);
    ctx.stroke();
    ctx.fillStyle = '#8a5a36';
    ctx.fillRect(-r * 0.18, r * 0.75, r * 0.36, r * 0.25);
  },

  balloon: (ctx, p) => {
    // 風船：たまごの形と、光と、ゆれるひも
    const r = p.size / 2;
    const sway = Math.sin(p.age * 2 + p.phase) * r * 0.3;
    ctx.strokeStyle = 'rgba(120,120,120,0.7)';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.75);
    ctx.quadraticCurveTo(sway, r * 1.2, -sway * 0.5, r * 1.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.1, r * 0.62, r * 0.8, 0, 0, TAU);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, r * 0.65);
    ctx.lineTo(-r * 0.12, r * 0.8);
    ctx.lineTo(r * 0.12, r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-r * 0.22, -r * 0.4, r * 0.12, r * 0.22, -0.4, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fill();
  },

  bird: (ctx, p) => {
    // 渡り鳥：「く」の字の鳥。羽ばたく
    const r = p.size / 2;
    const flap = Math.sin(p.age * 8 + p.phase) * r * 0.35;
    ctx.rotate(headingOf(p));
    ctx.strokeStyle = p.color;
    ctx.lineWidth = Math.max(0.7, p.size * 0.13);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, -r - flap * 0.5);
    ctx.quadraticCurveTo(-r * 0.1, -r * 0.4, r * 0.35, 0);
    ctx.quadraticCurveTo(-r * 0.1, r * 0.4, -r * 0.6, r + flap * 0.5);
    ctx.stroke();
  },

  globe: (ctx, p) => {
    // 地球儀：青い丸に、緑の陸と、回る経線
    const r = p.size / 2;
    ctx.save();
    circlePath(ctx, 0, 0, r);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.clip();
    const shift = ((p.age * 0.6 + p.phase) % 2) * r - r;
    ctx.fillStyle = '#4caf6a';
    for (const [x, y, w, h] of [
      [-0.5, -0.35, 0.45, 0.35],
      [0.4, 0.2, 0.4, 0.45],
      [1.3, -0.3, 0.4, 0.3],
    ] as const) {
      ctx.beginPath();
      ctx.ellipse(x * r + shift, y * r, w * r, h * r, 0.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * Math.abs(Math.cos(p.age * 0.8 + p.phase)), r, 0, 0, TAU);
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();
    circlePath(ctx, 0, 0, r);
    ctx.strokeStyle = 'rgba(30,60,100,0.6)';
    ctx.stroke();
  },

  comet: (ctx, p) => {
    // 彗星：明るい頭と、長くて太めの、ぼやけた尾
    const r = p.size / 2;
    ctx.rotate(headingOf(p));
    const length = r * 7;
    const tail = ctx.createLinearGradient(0, 0, -length, 0);
    tail.addColorStop(0, p.color);
    tail.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.55);
    ctx.quadraticCurveTo(-length * 0.5, -r * 0.7, -length, 0);
    ctx.quadraticCurveTo(-length * 0.5, r * 0.7, 0, r * 0.55);
    ctx.closePath();
    ctx.fill();
    fillCircle(ctx, 0, 0, r * 0.5, '#ffffff');
  },

  constellation: (ctx, p) => {
    // 星座：点と、点を結ぶ線
    const r = p.size / 2;
    ctx.rotate(p.rotation);
    const stars: ReadonlyArray<readonly [number, number]> = [
      [-0.9, -0.15],
      [-0.45, -0.4],
      [0, -0.12],
      [0.38, 0.28],
      [0.88, 0.12],
      [0.55, -0.5],
    ];
    ctx.strokeStyle = p.color;
    ctx.globalAlpha *= 0.55;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    stars.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(x * r, y * r);
      else ctx.lineTo(x * r, y * r);
    });
    ctx.stroke();
    ctx.globalAlpha /= 0.55;
    stars.forEach(([x, y], i) => {
      const twinkle = 0.75 + 0.25 * Math.sin(p.age * 5 + i + p.phase);
      ctx.save();
      ctx.translate(x * r, y * r);
      starPath(ctx, Math.max(0.8, r * 0.13) * twinkle, 4, 0.4);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.restore();
    });
  },

  kaleidoscope: (ctx, p, effect) => {
    // 万華鏡：6つに分かれた、色の模様
    const r = p.size / 2;
    ctx.rotate(p.rotation + p.age * 0.5);
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i / 6) * TAU);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.45, -r * 0.3);
      ctx.lineTo(r, 0);
      ctx.lineTo(r * 0.45, r * 0.3);
      ctx.closePath();
      ctx.fillStyle = effect.colors[i % effect.colors.length] ?? p.color;
      ctx.fill();
      ctx.restore();
    }
    fillCircle(ctx, 0, 0, r * 0.2, '#ffffff');
  },

  glassShard: (ctx, p) => {
    // ステンドグラス：色ガラスのかけらと、黒い縁
    const r = p.size / 2;
    ctx.rotate(p.rotation);
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.sin(p.phase * (i + 1)) * 0.5;
      const radius = r * (0.7 + 0.3 * Math.cos(p.phase * (i + 2)));
      if (i === 0) ctx.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
      else ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
    }
    ctx.closePath();
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,40,50,0.7)';
    ctx.lineWidth = 0.5;
    ctx.stroke();
  },

  lightBird: (ctx, p) => {
    // 光の鳥：羽ばたく鳥と、長い尾。進む向き（左右）にだけ向きを変える（上下は逆さにしない）
    const r = p.size / 2;
    const flap = Math.sin(p.age * 6 + p.phase);
    if (p.vx < 0) ctx.scale(-1, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.45, r * 0.2, 0, 0, TAU);
    ctx.fill();
    fillCircle(ctx, r * 0.45, -r * 0.1, r * 0.17, p.color);
    ctx.beginPath();
    ctx.moveTo(-r * 0.35, 0);
    ctx.quadraticCurveTo(-r * 0.8, r * 0.15, -r * 1.1, r * 0.35);
    ctx.quadraticCurveTo(-r * 0.75, -r * 0.05, -r * 0.35, -r * 0.08);
    ctx.fill();
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, 0);
      ctx.quadraticCurveTo(r * 0.1, -r * (0.6 + flap * 0.35) * side, -r * 0.5, -r * (1 + flap * 0.4) * side);
      ctx.quadraticCurveTo(-r * 0.2, -r * 0.35 * side, -r * 0.3, 0);
      ctx.closePath();
      ctx.globalAlpha *= side === 1 ? 1 : 0.7;
      ctx.fill();
      ctx.globalAlpha /= side === 1 ? 1 : 0.7;
    }
  },

  plume: (ctx, p, effect) => {
    // 鳳凰の羽：長い羽根と、先の丸い模様
    const r = p.size / 2;
    ctx.rotate(headingOf(p) + Math.sin(p.age * 2 + p.phase) * 0.25);
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.quadraticCurveTo(0, -r * 0.42, r, 0);
    ctx.quadraticCurveTo(0, r * 0.42, -r, 0);
    ctx.closePath();
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(r * 0.45, 0, r * 0.22, r * 0.15, 0, 0, TAU);
    ctx.fillStyle = effect.colors[1] ?? '#ffd24a';
    ctx.fill();
    fillCircle(ctx, r * 0.47, 0, r * 0.07, effect.colors[0] ?? p.color);
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.moveTo(-r * 1.1, 0);
    ctx.lineTo(r * 0.9, 0);
    ctx.stroke();
  },

  ribbon: (ctx, p, effect) => {
    // 昇り龍：うねりながら上る、2本の光の帯（龍の形そのものは描かない）
    const h = p.size;
    const amp = h * 0.18;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, h * 0.09);
    effect.colors.slice(0, 2).forEach((color, strand) => {
      const fade = ctx.createLinearGradient(0, h / 2, 0, -h / 2);
      fade.addColorStop(0, 'rgba(255,255,255,0)');
      fade.addColorStop(0.5, color);
      fade.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = fade;
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const y = h / 2 - t * h;
        const x = Math.sin(t * TAU * 1.2 + p.age * 3 + p.phase + strand * Math.PI) * amp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });
  },

  eclipse: (ctx, p) => {
    // 金環日食：まわりの光、金の輪、暗い真ん中
    const r = p.size / 2;
    const glow = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r);
    glow.addColorStop(0, p.color);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    circlePath(ctx, 0, 0, r);
    ctx.fillStyle = glow;
    ctx.fill();
    circlePath(ctx, 0, 0, r * 0.55);
    ctx.strokeStyle = '#fff1b8';
    ctx.lineWidth = Math.max(0.8, r * 0.1);
    ctx.stroke();
    fillCircle(ctx, 0, 0, r * 0.5, 'rgba(28,26,44,0.92)');
  },

  wings: (ctx, p, effect) => {
    // 光の翼：キャラの左右に広がる、羽根の重なった翼。ゆっくり羽ばたく
    const r = p.size / 2;
    const flap = 1 + Math.sin(p.age * 2.5 + p.phase) * 0.12;
    const edge = effect.colors[1] ?? p.color;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, flap);
      for (let i = 0; i < 4; i++) {
        const tip = r * (1 - i * 0.16);
        const y = -r * 0.42 + i * r * 0.14;
        ctx.beginPath();
        ctx.moveTo(r * 0.28, -r * 0.05 + i * r * 0.05);
        ctx.quadraticCurveTo(tip * 0.75, y - r * 0.12, tip, y);
        ctx.quadraticCurveTo(tip * 0.7, y + r * 0.16, r * 0.3, r * 0.08 + i * r * 0.05);
        ctx.closePath();
        ctx.fillStyle = p.color;
        ctx.globalAlpha *= 0.8;
        ctx.fill();
        ctx.globalAlpha /= 0.8;
        ctx.strokeStyle = edge;
        ctx.lineWidth = 0.5;
        ctx.stroke();
      }
      ctx.restore();
    }
  },

  flame: (ctx, p) => {
    // 狐火：青白い小さな炎。先がゆらめく
    const r = p.size / 2;
    const flicker = Math.sin(p.age * 9 + p.phase) * r * 0.25;
    const flamePath = (s: number) => {
      ctx.beginPath();
      ctx.moveTo(flicker * (s / r), -s * 1.3);
      ctx.bezierCurveTo(s * 0.9, -s * 0.3, s * 0.8, s * 0.7, 0, s * 0.75);
      ctx.bezierCurveTo(-s * 0.8, s * 0.7, -s * 0.9, -s * 0.3, flicker * (s / r), -s * 1.3);
      ctx.closePath();
    };
    flamePath(r);
    ctx.fillStyle = p.color;
    ctx.fill();
    flamePath(r * 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  },

  moonRabbit: (ctx, p) => {
    // 月うさぎ：満月と、その前を跳ねる小さなうさぎの影
    const r = p.size / 2;
    const moon = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r * 0.75);
    moon.addColorStop(0, '#ffffff');
    moon.addColorStop(1, p.color);
    circlePath(ctx, 0, 0, r * 0.75);
    ctx.fillStyle = moon;
    ctx.fill();
    const hop = -Math.abs(Math.sin(p.age * 3 + p.phase)) * r * 0.25;
    ctx.save();
    ctx.translate(0, r * 0.2 + hop);
    ctx.fillStyle = 'rgba(70,70,100,0.75)';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.25, r * 0.17, 0, 0, TAU);
    ctx.fill();
    fillCircle(ctx, r * 0.24, -r * 0.12, r * 0.12, 'rgba(70,70,100,0.75)');
    for (const tilt of [-0.25, 0.1]) {
      ctx.beginPath();
      ctx.ellipse(r * 0.24 + tilt * r * 0.3, -r * 0.33, r * 0.045, r * 0.16, tilt, 0, TAU);
      ctx.fill();
    }
    fillCircle(ctx, -r * 0.26, -r * 0.02, r * 0.06, 'rgba(70,70,100,0.75)');
    ctx.restore();
  },

  flowerBullet: (ctx, p) => {
    // 花の弾幕：花の形の弾。白い芯
    const r = p.size / 2;
    ctx.rotate(p.rotation + p.age * 3);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      fillCircle(ctx, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.45, p.color);
    }
    fillCircle(ctx, 0, 0, r * 0.38, '#ffffff');
  },
};

/** 光らせるオーラの、粒の後ろのぼんやりした光 */
function drawGlow(ctx: Ctx, p: DrawParticle) {
  ctx.globalAlpha *= 0.3;
  fillCircle(ctx, 0, 0, p.size * 0.9, p.color);
  ctx.globalAlpha /= 0.3;
}

/**
 * 粒を1つ描く。x・y は粒の中心、alpha は濃さ（0〜1）
 */
export function drawParticle(ctx: Ctx, effect: AuraEffect, p: DrawParticle, x: number, y: number, alpha: number) {
  if (alpha <= 0 || p.size <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  if (effect.glow) drawGlow(ctx, p);
  DRAWERS[effect.shape](ctx, p, effect);
  ctx.restore();
}
