import { useEffect, useState } from 'react';
import { BottomNav, type Tab } from './components/BottomNav';
import { ResultDialog } from './components/ResultDialog';
import { WeekResultDialog } from './components/WeekResultDialog';
import { requestPersistentStorage } from './db/db';
import { markWeekResultShown } from './db/recordRepo';
import { fillPendingPostcards } from './db/weatherRepo';
import { useCountdownWatcher } from './hooks/useCountdownWatcher';
import { useWeekResultToShow } from './hooks/useWeekResult';
import { playChime } from './lib/sound';
import { AuraScreen } from './screens/AuraScreen';
import { HomeScreen } from './screens/HomeScreen';
import { RecordsScreen } from './screens/RecordsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { StartScreen } from './screens/StartScreen';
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

  let homeContent;
  if (active) {
    homeContent = <WorkingScreen session={active} />;
  } else if (showStart) {
    homeContent = <StartScreen onCancel={() => setShowStart(false)} onStarted={() => setShowStart(false)} />;
  } else {
    homeContent = <HomeScreen onStart={() => setShowStart(true)} onOpenAura={() => setTab('aura')} />;
  }

  return (
    <div className="app">
      <main className="app-main">
        {tab === 'home' && homeContent}
        {tab === 'aura' && <AuraScreen />}
        {tab === 'zukan' && <ZukanScreen />}
        {tab === 'history' && <RecordsScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </main>

      <BottomNav current={tab} onChange={setTab} working={active !== null} />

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
