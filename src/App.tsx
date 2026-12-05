import { useEffect, useState } from 'react';
import { BottomNav, type Tab } from './components/BottomNav';
import { ResultDialog } from './components/ResultDialog';
import { WeekResultDialog } from './components/WeekResultDialog';
import { WorkingStrip } from './components/WorkingStrip';
import { requestPersistentStorage } from './db/db';
import { markWeekResultShown } from './db/recordRepo';
import { fillPendingPostcards } from './db/weatherRepo';
import { useCountdownWatcher } from './hooks/useCountdownWatcher';
import { useKeepScreenOn } from './hooks/useKeepScreenOn';
import { useApplyTextScale } from './hooks/useTextScale';
import { useWakeLock } from './hooks/useWakeLock';
import { useWeekResultToShow } from './hooks/useWeekResult';
import { scrollScreenToTop } from './lib/scrollTop';
import { playChime } from './lib/sound';
import { withViewTransition } from './lib/viewTransition';
import { GachaScreen } from './screens/GachaScreen';
import { HomeScreen } from './screens/HomeScreen';
import { RecordsScreen } from './screens/RecordsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { StartSheet } from './screens/StartScreen';
import { WorkingScreen } from './screens/WorkingScreen';
import { ZukanScreen } from './screens/ZukanScreen';
import { useTimerStore } from './store/timerStore';

export function App() {
  const loaded = useTimerStore((s) => s.loaded);
  const active = useTimerStore((s) => s.active);
  const result = useTimerStore((s) => s.result);
  const [tab, setTab] = useState<Tab>('home');
  const [showStart, setShowStart] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const keepScreenOn = useKeepScreenOn();

  // 設定「文字の大きさ」を画面全体に当てる（DESIGN.md §11.3）
  useApplyTextScale();

  // 画面を切り替えたら、新しい画面は一番上から見せる（スクロールの枠は画面どうしで共通のため）
  useEffect(() => {
    scrollScreenToTop();
  }, [tab]);

  // 起動したとき：保存したデータから、作業中のセッションを復元する
  useEffect(() => {
    useTimerStore
      .getState()
      .load()
      .catch((error: unknown) => {
        console.error(error);
        setLoadError(true);
      });
    void requestPersistentStorage();
  }, []);

  // カウントダウンが0になったら終了させる（どの画面を開いていても動く）
  useCountdownWatcher(active);

  // 作業中・休憩中は画面を消さない（設定でオフにできる。DESIGN.md §3.4）
  useWakeLock(active !== null && keepScreenOn === true);

  // 月曜朝のリザルト（SPEC §16.2）。作業中と、作業終了の結果を出している間は出さない
  const weekResult = useWeekResultToShow(loaded && active === null && result === null);

  // 起動したとき・作業を終えたとき：天気をまだ取っていないハガキの天気を取る
  // （閉じている間に着いた首都などは、処理した時点の天気を使う。SPEC §14.2）。取れなくてもアプリは止めない
  useEffect(() => {
    if (!loaded) return;
    fillPendingPostcards().catch((error: unknown) => console.error(error));
  }, [loaded, result]);

  // アプリを開いている間に0になったときだけ、音を鳴らす（SPEC §4.1）
  useEffect(() => {
    if (result?.countdownCompleted && !result.finishedWhileAway) playChime();
  }, [result]);

  /** 画面を切り替える（ふわっと切り替える。DESIGN.md §3.2） */
  function go(next: Tab) {
    if (next === tab) return;
    withViewTransition(() => setTab(next));
  }

  function toggleStart(open: boolean) {
    withViewTransition(() => setShowStart(open));
  }

  if (loadError) {
    return (
      <div className="app">
        <main className="app-main">
          <div className="card">
            <p>データを読み込めませんでした。</p>
            <p className="card-note">
              プライベートブラウズ（シークレットモード）では保存できないことがあります。通常のモードで開いてください。
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (!loaded) {
    return <div className="app loading">読み込み中…</div>;
  }

  // 作業中・休憩中の画面を出しているときは、下のタブを隠す（DESIGN.md §3.1）
  const showingWorking = active !== null && tab === 'home';
  const appClass = ['app', tab === 'zukan' ? 'theme-paper' : '', showingWorking ? 'is-working' : '', active && !showingWorking ? 'has-strip' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div className={appClass}>
      <main className="app-main">
        {tab === 'home' &&
          (active ? (
            <WorkingScreen session={active} onNavigate={go} />
          ) : (
            <HomeScreen onStart={() => toggleStart(true)} onOpenAura={() => go('aura')} />
          ))}
        {tab === 'aura' && <GachaScreen />}
        {tab === 'zukan' && <ZukanScreen />}
        {tab === 'history' && <RecordsScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </main>

      {active && !showingWorking && <WorkingStrip session={active} onBack={() => go('home')} />}
      {!showingWorking && <BottomNav current={tab} onChange={go} working={active !== null} />}

      {showStart && !active && tab === 'home' && (
        <StartSheet onClose={() => toggleStart(false)} onStarted={() => setShowStart(false)} />
      )}

      {weekResult && (
        <WeekResultDialog
          result={weekResult}
          onClose={() => {
            markWeekResultShown(weekResult, Date.now()).catch((error: unknown) => console.error(error));
          }}
        />
      )}

      {result && (
        <ResultDialog
          result={result}
          onClose={() => {
            useTimerStore.getState().dismissResult();
            setTab('home');
          }}
        />
      )}
    </div>
  );
}
