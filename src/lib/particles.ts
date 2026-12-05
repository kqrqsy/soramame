/**
 * オーラの粒（パーティクル）の動きの計算（SPEC §8.3）
 * 描くのは src/components/AuraCanvas.tsx。ここでは位置・大きさ・寿命だけを計算する。
 * 時間は、前の計算からの経過時間（秒）で進める。経過時間が長すぎるときは上限で切る
 * （画面を離れて戻ったときに、粒が一気に出ないように）。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import type { AuraEffect } from '../data/auras';
import type { Rng } from './gacha';

const CONFIG = GAME_CONFIG.aura;
const TAU = Math.PI * 2;
/** 小数の誤差で、出るはずの粒を取りこぼさないための幅 */
const EPSILON = 1e-9;

/** 粒が出る場所（キャラ）と、キャラの進む向き（長さ1） */
export interface Emitter {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 出てからの時間（秒） */
  age: number;
  /** 寿命（秒） */
  life: number;
  /** いまの大きさ */
  size: number;
  /** 出たときの大きさと、消えるときの大きさ（stay の粒だけ大きくなる） */
  sizeStart: number;
  sizeEnd: number;
  color: string;
  /** 向き（ラジアン）と、1秒に回る角度 */
  rotation: number;
  spin: number;
  /** ゆれのずれ（粒ごとにばらばらにゆれるように） */
  phase: number;
  /** orbit：キャラから見た角度（ラジアン） */
  angle: number;
}

export interface ParticleSystem {
  particles: Particle[];
  /** まだ出していない粒の端数（1になったら1つ出す） */
  carry: number;
}

export function createParticleSystem(): ParticleSystem {
  return { particles: [], carry: 0 };
}

const between = (rng: Rng, min: number, max: number) => min + (max - min) * rng();

function speedOf(effect: AuraEffect): number {
  return effect.speed ?? CONFIG.defaultSpeed[effect.motion];
}

/** 粒を1つ作る。index・count は、まとめて出すとき（burst・radial）の何番目か */
function spawn(effect: AuraEffect, emitter: Emitter, rng: Rng, index: number, count: number, volleyAngle: number): Particle {
  const speed = speedOf(effect);
  const { dirX, dirY } = emitter;
  const centered = effect.motion === 'radial' || effect.motion === 'orbit' || effect.motion === 'follow';
  // 跡に残る粒は、キャラの背中あたりから出す
  const back = centered ? 0 : CONFIG.spawnBehind;
  const jitter = centered ? 0 : CONFIG.spawnJitter;
  const x = emitter.x - dirX * back + (rng() - 0.5) * 2 * jitter;
  const y = emitter.y - dirY * back + (rng() - 0.5) * 2 * jitter;

  let vx = 0;
  let vy = 0;
  let angle = 0;
  switch (effect.motion) {
    case 'trail': {
      // 進む向きの反対へ。少しだけ横にばらける
      const side = (rng() - 0.5) * speed * 0.4;
      vx = -dirX * speed - dirY * side;
      vy = -dirY * speed + dirX * side;
      break;
    }
    case 'fall':
      vx = -dirX * speed * CONFIG.driftBack;
      vy = speed * between(rng, 0.7, 1.1);
      break;
    case 'rise':
      vx = -dirX * speed * CONFIG.driftBack;
      vy = -speed * between(rng, 0.7, 1.1);
      break;
    case 'float': {
      const a = rng() * TAU;
      vx = Math.cos(a) * speed - dirX * speed * 0.5;
      vy = Math.sin(a) * speed - dirY * speed * 0.5;
      break;
    }
    case 'burst': {
      const a = (index / count) * TAU + (rng() - 0.5);
      const s = speed * between(rng, 0.6, 1);
      vx = Math.cos(a) * s;
      vy = Math.sin(a) * s;
      break;
    }
    case 'radial': {
      // 弾幕：等しい間隔で、四方へ同じ速さで飛ぶ
      const a = volleyAngle + (index / count) * TAU;
      vx = Math.cos(a) * speed;
      vy = Math.sin(a) * speed;
      break;
    }
    case 'orbit':
      angle = rng() * TAU;
      break;
    case 'follow':
      // 位置はキャラに合わせる（速さは使わない）。進む向きだけを持たせて、矢印などが向きをそろえられるようにする
      vx = dirX;
      vy = dirY;
      break;
    case 'stay':
      break;
  }

  const grows = effect.motion === 'stay';
  const sizeStart = grows ? effect.size[0] : between(rng, effect.size[0], effect.size[1]);
  const sizeEnd = grows ? effect.size[1] : sizeStart;
  const colors = effect.colors;
  const color = colors[Math.min(colors.length - 1, Math.floor(rng() * colors.length))] ?? '#ffffff';

  const particle: Particle = {
    x,
    y,
    vx,
    vy,
    age: 0,
    life: effect.life,
    size: sizeStart,
    sizeStart,
    sizeEnd,
    color,
    rotation: rng() * TAU,
    spin: (rng() - 0.5) * 2,
    phase: rng() * TAU,
    angle,
  };
  placeAnchored(particle, effect, emitter);
  return particle;
}

/** キャラについていく粒（orbit・follow）の位置を、キャラに合わせる */
function placeAnchored(p: Particle, effect: AuraEffect, emitter: Emitter) {
  if (effect.motion === 'orbit') {
    p.x = emitter.x + Math.cos(p.angle) * CONFIG.orbitRadius;
    p.y = emitter.y + Math.sin(p.angle) * CONFIG.orbitRadius * 0.6;
  } else if (effect.motion === 'follow') {
    const ahead = effect.offset?.ahead ?? 0;
    const up = effect.offset?.up ?? 0;
    p.x = emitter.x + emitter.dirX * ahead;
    p.y = emitter.y + emitter.dirY * ahead - up;
    p.vx = emitter.dirX;
    p.vy = emitter.dirY;
  }
}

/** 粒を1つ、dt 秒だけ動かす */
function move(p: Particle, effect: AuraEffect, emitter: Emitter, dt: number) {
  switch (effect.motion) {
    case 'trail':
    case 'radial':
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      break;
    case 'fall':
    case 'rise':
    case 'float': {
      const wobble = Math.sin(p.phase + p.age * TAU * CONFIG.wobbleHz) * CONFIG.wobbleSpeed;
      p.x += (p.vx + wobble) * dt;
      p.y += p.vy * dt;
      break;
    }
    case 'burst': {
      const keep = CONFIG.burstDrag ** dt;
      p.vx *= keep;
      p.vy *= keep;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      break;
    }
    case 'orbit':
      p.angle += CONFIG.orbitAngularSpeed * dt;
      break;
    case 'stay':
    case 'follow':
      break;
  }
  placeAnchored(p, effect, emitter);
  p.rotation += p.spin * dt;
  p.size = p.sizeStart + (p.sizeEnd - p.sizeStart) * Math.min(1, p.age / p.life);
}

/**
 * 粒を dt 秒だけ進める（system の中身を書き換える）。
 * 寿命が来た粒を消し、残りを動かしてから、新しい粒を出す。粒の数は上限をこえない。
 */
export function stepParticles(system: ParticleSystem, effect: AuraEffect, emitter: Emitter, dt: number, rng: Rng): void {
  const step = Math.min(dt, CONFIG.maxStepSec);
  if (!(step > 0)) return;

  const alive: Particle[] = [];
  for (const p of system.particles) {
    p.age += step;
    if (p.age >= p.life) continue;
    move(p, effect, emitter, step);
    alive.push(p);
  }
  system.particles = alive;

  system.carry += effect.rate * step;
  const volley = effect.motion === 'burst' || effect.motion === 'radial' ? (effect.burst ?? 1) : 1;
  while (system.carry >= 1 - EPSILON) {
    system.carry -= 1;
    if (alive.length >= CONFIG.maxParticles) {
      system.carry = 0;
      break;
    }
    const volleyAngle = rng() * TAU;
    for (let i = 0; i < volley && alive.length < CONFIG.maxParticles; i++) {
      alive.push(spawn(effect, emitter, rng, i, volley, volleyAngle));
    }
  }
}

/** 粒の濃さ（0〜1）。出た直後と消える前は薄くする */
export function particleAlpha(p: Pick<Particle, 'age' | 'life'>, maxAlpha: number): number {
  const t = p.age / p.life;
  let a = 1;
  if (t < CONFIG.fadeInRatio) a = t / CONFIG.fadeInRatio;
  else if (t > 1 - CONFIG.fadeOutRatio) a = (1 - t) / CONFIG.fadeOutRatio;
  return Math.max(0, Math.min(1, a)) * maxAlpha;
}

/** 地図の変換（画面の上の位置 = 基準の地図の位置 × k + (x, y)。lib/mapGesture.ts の ViewTransform と同じ形） */
export interface ParticleView {
  k: number;
  x: number;
  y: number;
}

/**
 * 地図を拡大・移動したとき、出ている粒を地図といっしょに動かす（DESIGN.md §11.2）。
 * 位置だけを前の変換から新しい変換に移し、粒の大きさ・速さは変えない
 */
export function remapParticles(system: ParticleSystem, from: ParticleView, to: ParticleView): void {
  const ratio = to.k / from.k;
  for (const p of system.particles) {
    p.x = (p.x - from.x) * ratio + to.x;
    p.y = (p.y - from.y) * ratio + to.y;
  }
}
