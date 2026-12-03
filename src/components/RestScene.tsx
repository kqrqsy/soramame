import cafeRestingUrl from '../assets/cafe-resting.svg';
import { formatClock } from '../lib/format';

interface Props {
  /** 休憩を始めてからの時間（ミリ秒） */
  restMs: number;
}

/** 休憩中の画面：キャラがカフェでひと休みしている（SPEC §4.3） */
export function RestScene({ restMs }: Props) {
  return (
    <div className="rest-scene">
      <img className="rest-image" src={cafeRestingUrl} alt="カフェでひと休みしているキャラ" />
      <div className="rest-caption">
        <span>カフェで休憩中</span>
        <span className="rest-time">休憩 {formatClock(restMs)}</span>
      </div>
    </div>
  );
}
