/**
 * 実績の計算に使う、アプリのデータの情報（SPEC §17）。
 * ルートの中で赤道・180度経線を通る地点と、地域（外務省の地域区分）ごとの首都をまとめる。
 */
import type { AchievementContext, PastRoute } from '../lib/achievements';
import { routeCrossingPoints } from '../lib/crossings';
import { capitalById, COUNTRIES, LEGACY_ROUTE_ID, PAST_ROUTES, ROUTE, ROUTE_COVERS_WORLD } from './world';

/** 地域ごとの首都ID。ルートに入っている首都だけを数える（地域が決まっていない日本は入らない） */
function regionCapitals(): Map<string, Set<string>> {
  const onRoute = new Set(ROUTE.stops);
  const regions = new Map<string, Set<string>>();
  for (const country of COUNTRIES) {
    if (!country.region) continue;
    for (const capital of country.capitals) {
      if (!onRoute.has(capital.id)) continue;
      const set = regions.get(country.region) ?? new Set<string>();
      set.add(capital.id);
      regions.set(country.region, set);
    }
  }
  return regions;
}

export const ACHIEVEMENT_CONTEXT: AchievementContext = {
  route: ROUTE,
  crossingPoints: routeCrossingPoints(ROUTE, capitalById),
  regionCapitals: regionCapitals(),
  worldTourReady: ROUTE_COVERS_WORLD,
  pastRoutes: new Map(
    PAST_ROUTES.map((route): [string, PastRoute] => [route.id, { route, crossingPoints: routeCrossingPoints(route, capitalById) }]),
  ),
  legacyRouteId: LEGACY_ROUTE_ID,
};
