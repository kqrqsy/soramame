import { capitalById } from '../data/world';
import { formatDayDate } from '../lib/format';

/** 1行の文字数の目安（これより長い名前は、空白のところで2行に分ける） */
const ONE_LINE_CHARS = 11;

/** 首都名（ローマ字）を、消印の丸に収まるよう1〜2行に分ける */
export function postmarkLines(name: string): string[] {
  if (name.length <= ONE_LINE_CHARS || !name.includes(' ')) return [name];
  // 長いほうの行がいちばん短くなる空白で、2つに分ける
  let best = -1;
  let bestLongest = Infinity;
  for (let i = 0; i < name.length; i++) {
    if (name[i] !== ' ') continue;
    const longest = Math.max(i, name.length - i - 1);
    if (longest < bestLongest) {
      best = i;
      bestLongest = longest;
    }
  }
  return [name.slice(0, best), name.slice(best + 1)];
}

/**
 * 到着の入国カードの消印（DESIGN.md §5.1。B案）：赤い破線の丸に、首都名（ローマ字）と日付。
 * ローマ字の名前は、首都の座標の出典（GeoNames）の地名をそのまま使う（推測で作らない）。
 * 出るときに、1.4倍から1倍に縮みながら傾いて「ポン」と押される（CSS の postmark-in）
 */
export function Postmark({ capitalId, at }: { capitalId: string; at: number }) {
  const name = capitalById(capitalId)?.coordSource.placeName ?? '';
  const lines = postmarkLines(name);
  const longest = Math.max(1, ...lines.map((l) => l.length));
  // 丸の内側（幅およそ60px）に収まる大きさ（ローマ字1文字の幅を、文字の大きさの0.62倍とみる）
  const fontSize = Math.min(11, 60 / (longest * 0.62));
  return (
    <div className="postmark" aria-hidden="true">
      <span className="postmark-name" style={{ fontSize }}>
        {lines.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </span>
      <span className="postmark-date">{formatDayDate(at)}</span>
    </div>
  );
}
