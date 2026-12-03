import { GAME_CONFIG } from '../config/gameConfig';
import type { LoginStreaks } from '../lib/login';

interface Props {
  streaks: LoginStreaks | undefined;
}

/** ホームの「連続ログイン」（SPEC §6） */
export function LoginCard({ streaks }: Props) {
  return (
    <div className="card login-card">
      <div className="card-label">連続ログイン</div>
      <div className="login-value">{streaks ? `${streaks.current}日` : '…'}</div>
      {streaks && (
        <>
          <div className="card-note">最長 {streaks.longest}日</div>
          <div className={streaks.todayDone ? 'login-today done' : 'login-today'}>
            {streaks.todayDone ? '今日はログイン済み' : '今日はまだ'}
          </div>
        </>
      )}
      <div className="card-note login-rule">
        {GAME_CONFIG.loginMinActiveMin}分作業するか、首都に着くとログイン
      </div>
    </div>
  );
}
