/**
 * おみやげの抽選と持ち物（SPEC §10）
 * 抽選の計算そのものは src/lib/souvenir.ts。ここでは、首都から国を探し、アプリに出してよいおみやげから引く。
 */
import { souvenirFor } from '../data/souvenirData';
import { countryOfCapital } from '../data/world';
import type { Rng } from '../lib/gacha';
import { drawSouvenir, type SouvenirDraw } from '../lib/souvenir';

/** 着いた首都の国のおみやげを1つ引く（確認できていない★を引いたときは「準備中」） */
export function drawArrivalSouvenir(capitalId: string, rng: Rng = Math.random): SouvenirDraw {
  return drawSouvenir(countryOfCapital(capitalId)?.code, rng, (country, star) => souvenirFor(country, star));
}
