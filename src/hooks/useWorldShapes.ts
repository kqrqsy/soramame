import { useEffect, useState } from 'react';
import { loadWorldShapes, type WorldShapes } from '../lib/worldShapes';

/** 地図の陸地と国境のデータ。読み込み中・読み込めなかったときは null */
export function useWorldShapes(): WorldShapes | null {
  const [shapes, setShapes] = useState<WorldShapes | null>(null);
  useEffect(() => {
    let alive = true;
    loadWorldShapes()
      .then((loaded) => {
        if (alive) setShapes(loaded);
      })
      .catch((error: unknown) => {
        // 地図が描けなくても、作業の記録には影響しないので、知らせるだけにする
        console.warn(error);
      });
    return () => {
      alive = false;
    };
  }, []);
  return shapes;
}
