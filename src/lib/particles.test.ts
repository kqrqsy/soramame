import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import type { AuraEffect } from '../data/auras';
import { createParticleSystem, particleAlpha, remapParticles, stepParticles, type Emitter } from './particles';

const MAX = GAME_CONFIG.aura.maxParticles;
const STEP = GAME_CONFIG.aura.maxStepSec;

/** ばらつきなし（いつも真ん中の値）の乱数 */
const middle = () => 0.5;

/** 東（右）へ進んでいるキャラ */
const EAST: Emitter = { x: 100, y: 100, dirX: 1, dirY: 0 };

function effect(overrides: Partial<AuraEffect>): AuraEffect {
  return { shape: 'dot', colors: ['#ffffff'], motion: 'trail', rate: 10, life: 10, size: [2, 2], ...overrides };
}

/** dt 秒ずつ、times 回進める */
function run(system: ReturnType<typeof createParticleSystem>, fx: AuraEffect, emitter: Emitter, dt: number, times: number) {
  for (let i = 0; i < times; i++) stepParticles(system, fx, emitter, dt, middle);
}

describe('stepParticles（オーラの粒を動かす。SPEC §8.3）', () => {
  it('1秒あたり rate 個の粒が出る', () => {
    const system = createParticleSystem();
    run(system, effect({ rate: 10 }), EAST, STEP, 10); // 1秒
    expect(system.particles).toHaveLength(10);
  });

  it('寿命が来た粒は消える', () => {
    const system = createParticleSystem();
    run(system, effect({ rate: 10, life: 0.5 }), EAST, STEP, 1); // 1粒出る
    expect(system.particles).toHaveLength(1);
    run(system, effect({ rate: 0, life: 0.5 }), EAST, STEP, 6); // 0.6秒たつ
    expect(system.particles).toHaveLength(0);
  });

  it('粒の数は上限をこえない', () => {
    const system = createParticleSystem();
    run(system, effect({ rate: 1000 }), EAST, STEP, 20);
    expect(system.particles.length).toBeLessThanOrEqual(MAX);
    expect(system.particles.length).toBe(MAX);
  });

  it('画面を離れて長い時間がたっても、一度に進めるのは決まった時間まで（粒が一気に出ない）', () => {
    const system = createParticleSystem();
    stepParticles(system, effect({ rate: 10 }), EAST, 60, middle);
    expect(system.particles).toHaveLength(Math.floor(10 * STEP + 1e-9));
  });

  it('burst・radial は、一度に burst 個まとめて出る', () => {
    const system = createParticleSystem();
    run(system, effect({ motion: 'burst', rate: 1, burst: 6 }), EAST, STEP, 10);
    expect(system.particles).toHaveLength(6);

    const radial = createParticleSystem();
    run(radial, effect({ motion: 'radial', rate: 1, burst: 8 }), EAST, STEP, 10);
    expect(radial.particles).toHaveLength(8);
  });

  it('trail の粒は、キャラの後ろから出て、進む向きの反対へ流れる', () => {
    const system = createParticleSystem();
    run(system, effect({ rate: 10 }), EAST, STEP, 1);
    const p = system.particles[0]!;
    expect(p.x).toBeLessThan(EAST.x);
    const x0 = p.x;
    run(system, effect({ rate: 0 }), EAST, STEP, 5);
    expect(p.x).toBeLessThan(x0);
  });

  it('rise は上へ、fall は下へ動く', () => {
    const rise = createParticleSystem();
    run(rise, effect({ motion: 'rise', rate: 10 }), EAST, STEP, 1);
    const y0 = rise.particles[0]!.y;
    run(rise, effect({ motion: 'rise', rate: 0 }), EAST, STEP, 5);
    expect(rise.particles[0]!.y).toBeLessThan(y0);

    const fall = createParticleSystem();
    run(fall, effect({ motion: 'fall', rate: 10 }), EAST, STEP, 1);
    const y1 = fall.particles[0]!.y;
    run(fall, effect({ motion: 'fall', rate: 0 }), EAST, STEP, 5);
    expect(fall.particles[0]!.y).toBeGreaterThan(y1);
  });

  it('radial の粒は、キャラから四方へ飛ぶ', () => {
    const system = createParticleSystem();
    run(system, effect({ motion: 'radial', rate: 1, burst: 4 }), EAST, STEP, 10);
    run(system, effect({ motion: 'radial', rate: 0, burst: 4 }), EAST, STEP, 5);
    const dx = system.particles.map((p) => p.x - EAST.x);
    const dy = system.particles.map((p) => p.y - EAST.y);
    expect(dx.some((v) => v > 1) && dx.some((v) => v < -1)).toBe(true);
    expect(dy.some((v) => v > 1) && dy.some((v) => v < -1)).toBe(true);
  });

  it('orbit・follow の粒は、キャラが動くとついていく', () => {
    for (const motion of ['orbit', 'follow'] as const) {
      const system = createParticleSystem();
      run(system, effect({ motion, rate: 10 }), EAST, STEP, 1);
      const moved = { ...EAST, x: EAST.x + 50 };
      run(system, effect({ motion, rate: 0 }), moved, STEP, 1);
      const p = system.particles[0]!;
      expect(Math.abs(p.x - moved.x)).toBeLessThanOrEqual(GAME_CONFIG.aura.orbitRadius + 1);
    }
  });

  it('follow の粒は、キャラの進む向きを vx・vy に持つ（矢印が進む向きを向くため。DESIGN-UPDATE-2 §2）', () => {
    const system = createParticleSystem();
    run(system, effect({ motion: 'follow', rate: 10 }), EAST, STEP, 1);
    const p = system.particles[0]!;
    expect([p.vx, p.vy]).toEqual([1, 0]);
    const south = { x: 100, y: 100, dirX: 0, dirY: 1 };
    run(system, effect({ motion: 'follow', rate: 0 }), south, STEP, 1);
    expect([p.vx, p.vy]).toEqual([0, 1]);
    // 向きは持つが、位置はキャラに合わせたまま（動かない）
    expect([p.x, p.y]).toEqual([100, 100]);
  });

  it('follow の粒は、offset の分だけ、進む向き（ahead）と上（up）へずれて置かれる', () => {
    const system = createParticleSystem();
    const fx = effect({ motion: 'follow', rate: 10, offset: { ahead: 30, up: 0 } });
    run(system, fx, EAST, STEP, 1);
    const p = system.particles[0]!;
    expect([p.x, p.y]).toEqual([130, 100]);
    run(system, { ...fx, rate: 0 }, { x: 50, y: 60, dirX: 0, dirY: -1 }, STEP, 1);
    expect([p.x, p.y]).toEqual([50, 30]);
    const above = createParticleSystem();
    run(above, effect({ motion: 'follow', rate: 10, offset: { ahead: 0, up: 30 } }), EAST, STEP, 1);
    expect([above.particles[0]!.x, above.particles[0]!.y]).toEqual([100, 70]);
  });

  it('stay の粒は、出た場所にとどまり、だんだん大きくなる', () => {
    const system = createParticleSystem();
    run(system, effect({ motion: 'stay', rate: 10, size: [2, 10] }), EAST, STEP, 1);
    const p = system.particles[0]!;
    const { x, y } = p;
    const size0 = p.size;
    run(system, effect({ motion: 'stay', rate: 0, size: [2, 10] }), { ...EAST, x: EAST.x + 50 }, STEP, 5);
    expect(p.x).toBe(x);
    expect(p.y).toBe(y);
    expect(p.size).toBeGreaterThan(size0);
  });
});

describe('particleAlpha（粒の濃さ）', () => {
  const life = 2;
  it('出た直後は薄く、途中は濃く、消える前にまた薄くなる', () => {
    expect(particleAlpha({ age: 0, life }, 1)).toBe(0);
    expect(particleAlpha({ age: life * 0.5, life }, 1)).toBe(1);
    expect(particleAlpha({ age: life * 0.99, life }, 1)).toBeLessThan(0.1);
  });

  it('オーラごとの濃さ（alpha）をかける', () => {
    expect(particleAlpha({ age: life * 0.5, life }, 0.4)).toBeCloseTo(0.4);
  });
});

describe('remapParticles（地図を拡大・移動したとき、粒も地図といっしょに動かす。DESIGN.md §11.2）', () => {
  it('粒の位置を、前の変換から新しい変換に移す（大きさは変えない）', () => {
    const system = createParticleSystem();
    run(system, effect({ rate: 50 }), { x: 100, y: 60, dirX: 1, dirY: 0 }, STEP, 2);
    const before = system.particles.map((p) => ({ x: p.x, y: p.y, size: p.size }));
    expect(before.length).toBeGreaterThan(0);
    remapParticles(system, { k: 2, x: 10, y: 20 }, { k: 4, x: -30, y: 5 });
    system.particles.forEach((p, i) => {
      const base = { x: (before[i]!.x - 10) / 2, y: (before[i]!.y - 20) / 2 };
      expect(p.x).toBeCloseTo(base.x * 4 - 30, 9);
      expect(p.y).toBeCloseTo(base.y * 4 + 5, 9);
      expect(p.size).toBe(before[i]!.size);
    });
  });
});
