import { GAME_CONFIG } from '../config/gameConfig';
import { formatLocalTime } from '../lib/format';
import {
  SKY_LABELS,
  skyPhaseAt,
  WEATHER_LABELS,
  weatherCategory,
  type SkyPhase,
  type WeatherCategory,
  type WeatherSnapshot,
} from '../lib/weather';
import { Icon, type IconName } from './Icon';

/** 天気のアイコン（晴れの夜は月） */
export function weatherIconName(category: WeatherCategory | null, sky: SkyPhase): IconName | null {
  switch (category) {
    case 'clear':
      return sky === 'night' ? 'moon' : 'sun';
    case 'cloudy':
      return 'cloud';
    case 'fog':
      return 'fog';
    case 'rain':
      return 'rain';
    case 'snow':
      return 'snow';
    case 'thunder':
      return 'thunder';
    default:
      return null;
  }
}

/** 取ってからの時間の表示（例：40分前、3時間前） */
function ageLabel(minutes: number): string {
  return minutes < 60 ? `${minutes}分前` : `${Math.floor(minutes / 60)}時間前`;
}

/**
 * 作業中の画面の右上の天気の札（SPEC §13・§12.1・DESIGN.md §4.3）：天気のアイコン・気温・天気、その下に「現地 18:01」。
 * 通信できないときは最後に取った天気を出し、古ければ「○分前」と添える。一度も取れていなければ「天気不明」。
 */
export function WeatherChip({ weather, now }: { weather: WeatherSnapshot | null | undefined; now: number }) {
  if (weather === undefined) return <div className="weather-chip">…</div>;
  if (weather === null) {
    return (
      <div className="weather-chip">
        <span className="weather-chip-main">天気不明</span>
      </div>
    );
  }

  const category = weatherCategory(weather.weatherCode);
  const sky = skyPhaseAt(now, weather);
  const icon = weatherIconName(category, sky);
  const ageMin = Math.floor((now - weather.fetchedAt) / 60000);
  return (
    <div className="weather-chip">
      <span className="weather-chip-main">
        {icon && <Icon name={icon} size={18} />}
        <span className="weather-chip-temp">{Math.round(weather.temperatureC)}℃</span>
        <span>{category ? WEATHER_LABELS[category] : '天気不明'}</span>
      </span>
      <span className="weather-chip-sub">
        現地 {formatLocalTime(now, weather.utcOffsetSec)}（{SKY_LABELS[sky]}）
        {ageMin >= GAME_CONFIG.weather.staleNoteMin && <span className="weather-stale"> ・ {ageLabel(ageMin)}</span>}
      </span>
    </div>
  );
}
