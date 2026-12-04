import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import { createWeatherScene, stepWeatherScene } from './weatherScene';

const CONFIG = GAME_CONFIG.weatherEffect;
const W = 360;
const H = 240;

/** いつも同じ並びの「でたらめな数」（テストの結果が毎回同じになるように） */
function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

describe('天気の演出の準備', () => {
  it('晴れは、雨粒も雲も出さない', () => {
    const scene = createWeatherScene('clear', W, H, seeded());
    expect(scene.drops).toHaveLength(0);
    expect(scene.clouds).toHaveLength(0);
  });

  it('天気ごとに、決めた数の粒と雲を出す', () => {
    expect(createWeatherScene('rain', W, H, seeded()).drops).toHaveLength(CONFIG.rain.count);
    expect(createWeatherScene('thunder', W, H, seeded()).drops).toHaveLength(CONFIG.thunder.count);
    expect(createWeatherScene('snow', W, H, seeded()).drops).toHaveLength(CONFIG.snow.count);
    expect(createWeatherScene('cloudy', W, H, seeded()).drops).toHaveLength(0);
    expect(createWeatherScene('fog', W, H, seeded()).drops).toHaveLength(0);
    for (const category of ['cloudy', 'fog', 'rain', 'snow', 'thunder'] as const) {
      expect(createWeatherScene(category, W, H, seeded()).clouds).toHaveLength(CONFIG.cloudCount[category]);
    }
  });

  it('粒は地図の中に散らばって始まる', () => {
    const scene = createWeatherScene('rain', W, H, seeded());
    for (const d of scene.drops) {
      expect(d.x).toBeGreaterThanOrEqual(0);
      expect(d.x).toBeLessThanOrEqual(W);
      expect(d.y).toBeGreaterThanOrEqual(0);
      expect(d.y).toBeLessThanOrEqual(H);
    }
  });
});

describe('天気の演出を進める', () => {
  it('雨粒は下へ落ちる', () => {
    const scene = createWeatherScene('rain', W, H, seeded());
    const before = scene.drops[0]!.y;
    stepWeatherScene(scene, 0.01, seeded(2));
    expect(scene.drops[0]!.y).toBeCloseTo(before + CONFIG.rain.speed * 0.01);
  });

  it('長く進めても、粒と雲は地図のまわりから出ていかない（下や横へ出たら反対側から入り直す）', () => {
    const scene = createWeatherScene('thunder', W, H, seeded());
    const rng = seeded(3);
    for (let i = 0; i < 2000; i++) stepWeatherScene(scene, 0.05, rng);
    for (const d of scene.drops) {
      expect(d.x).toBeGreaterThan(-W);
      expect(d.x).toBeLessThan(2 * W);
      expect(d.y).toBeGreaterThan(-H);
      expect(d.y).toBeLessThan(2 * H);
    }
    for (const c of scene.clouds) {
      expect(c.x).toBeGreaterThan(-W);
      expect(c.x).toBeLessThan(2 * W);
    }
    expect(scene.drops).toHaveLength(CONFIG.thunder.count);
  });

  it('1回に進める時間には上限がある（画面を離れて戻ったときに飛ばないように）', () => {
    const a = createWeatherScene('rain', W, H, seeded());
    const before = a.drops[0]!.y;
    stepWeatherScene(a, 60, seeded(2));
    const moved = a.drops[0]!.y - before;
    // 下へ出て入り直していなければ、上限の時間ぶんだけ進んでいる
    if (moved > 0) expect(moved).toBeCloseTo(CONFIG.rain.speed * CONFIG.maxStepSec);
  });

  it('雷は、しばらくすると光り、すぐに消える', () => {
    const scene = createWeatherScene('thunder', W, H, seeded());
    const rng = seeded(4);
    let flashed = false;
    for (let t = 0; t < CONFIG.flashIntervalSec[1] + 1; t += 0.05) {
      stepWeatherScene(scene, 0.05, rng);
      if (scene.flash > 0.9) flashed = true;
    }
    expect(flashed).toBe(true);

    // 光ってから flashSec 秒たてば消える
    scene.flash = 1;
    scene.nextFlashIn = 100;
    for (let t = 0; t < CONFIG.flashSec + 0.05; t += 0.05) stepWeatherScene(scene, 0.05, rng);
    expect(scene.flash).toBe(0);
  });

  it('雷でない天気は光らない', () => {
    const scene = createWeatherScene('rain', W, H, seeded());
    const rng = seeded(5);
    for (let i = 0; i < 400; i++) stepWeatherScene(scene, 0.1, rng);
    expect(scene.flash).toBe(0);
  });
});
