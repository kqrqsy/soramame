/**
 * ゲームの数値をまとめた設定ファイル（SPEC.md §20）。
 * 調整したい数値は、ここだけを書き換える。コードの中に数値を直接書かないこと。
 */
export const GAME_CONFIG = {
  /** 分速（実働1分あたりに進むkm） */
  speedKmPerMin: 20,
  /** 1日の区切りの時刻（朝4:00） */
  dayBoundaryHour: 4,
  /** 週の始まり（月曜4:00） */
  weekStartsOn: 'monday',
  /** ログイン判定に必要な、1日の実働時間の合計（分） */
  loginMinActiveMin: 30,
  /** これより短いセッションは記録しない（秒） */
  minSessionSec: 60,

  countdown: {
    /** 初めて使うときに用意しておくプリセット（分） */
    defaultPresetsMin: [25, 50],
    /** 設定できる時間の範囲（分） */
    minMin: 1,
    maxMin: 480,
    /**
     * 0になってから、この秒数以内に気づいたら「アプリを開いていた」とみなして音を鳴らす。
     * それより遅いときは「○時○分に終了しました」と表示する（SPEC §4.5）
     */
    onTimeToleranceSec: 5,
    /** 終了音（ド・ミ・ソのような3音）。周波数（Hz） */
    chimeFrequenciesHz: [880, 1109, 1319],
    /** 終了音の1音の長さ（秒） */
    chimeNoteSec: 0.22,
    /** 終了音の大きさ（0〜1） */
    chimeVolume: 0.3,
    /** 終了音を何回くり返すか */
    chimeRepeat: 2,
  },

  /** 初めて使うときに用意しておくタグ（削除できる） */
  defaultTags: [
    { name: '勉強', color: '#4a9fd8' },
    { name: '研究', color: '#7cb85c' },
    { name: '読書', color: '#f0a83c' },
  ],
  tag: {
    /** タグ名の最大文字数 */
    nameMaxLength: 20,
    /** タグに選べる色 */
    colors: [
      '#e8735a',
      '#f0a83c',
      '#e0b92e',
      '#7cb85c',
      '#3fae9a',
      '#4a9fd8',
      '#6c7fd8',
      '#a77bd0',
      '#d773a8',
      '#8d8d8d',
    ],
  },
  /** 一言メモの最大文字数 */
  memoMaxLength: 100,
  history: {
    /** 履歴一覧で一度に読み込むセッションの数 */
    pageSize: 100,
  },
  /** 作業中の2D地図（フェーズ3） */
  map: {
    /** 地図の端から、出発地・次の首都までの余白（地図の座標で。地図の幅は360） */
    paddingPx: 36,
    /**
     * 図鑑の世界地図で、首都が国の形の外（海の上）に出ていても、この距離（km）以内の形はその国とみなす（フェーズ9）。
     * 地図の形は海岸線を省いているため、海岸の首都が少し外に出ることがある
     */
    coastSnapKm: 30,
    /** 地図の上のキャラの丸の直径（地図の座標で。SPEC §13.3）。拡大・縮小しても変わらない */
    characterDiameter: 40,
    /** 地図を指で動かす（DESIGN.md §11.2） */
    gesture: {
      /** いちばん拡大したときの、画面の横幅（km。赤道で測る） */
      maxZoomWidthKm: 40,
      /** 地図に描く緯度の範囲（南北この度数まで） */
      maxLatitude: 85,
      /** 「現在地」「区間」を押したときに、地図が動いて戻るまでの時間（ミリ秒） */
      recenterMs: 400,
      /** 「区間」で、右はしの丸いボタンに首都が隠れないよう、右に余分に空ける幅（地図の座標で） */
      controlsInsetPx: 56,
      /** 首都の点を押したとみなす距離（地図の座標で） */
      capitalHitRadius: 14,
      /** 出発地と次の首都の印がこれより近いと（地図の座標で）、名前が重なるので出さない */
      nameMinGapPx: 48,
      /** 経緯線の間隔（度）：拡大率が maxK より小さいときは deg。それより拡大したら nearDeg（キャラのまわりだけ） */
      graticule: [
        { maxK: 6, deg: 15 },
        { maxK: 24, deg: 5 },
      ],
      graticuleNearDeg: 1,
      /** パソコンのマウスのホイールで、1px 回したときの拡大の割合 */
      wheelZoomRate: 0.002,
    },
  },

  /** オーラの粒（フェーズ4。SPEC §8.3） */
  aura: {
    /** 一度に出しておける粒の数の上限（スマホの負荷を抑えるため） */
    maxParticles: 80,
    /** 1回の計算で進める時間の上限（秒）。画面を離れて戻ったときに、粒が一気に出ないようにする */
    maxStepSec: 0.1,
    /** 動きごとの速さ（地図の座標/秒）。オーラの設定に speed がなければ、これを使う */
    defaultSpeed: { trail: 28, fall: 16, rise: 16, float: 9, burst: 30, radial: 40, orbit: 0, stay: 0, follow: 0 },
    /** fall・rise：落ちる（上る）あいだに、進む向きの反対へ流れる強さ（速さに対する割合） */
    driftBack: 1,
    /** 粒が出る場所：キャラの中心から、進む向きの反対へこれだけ下がったところ（地図の座標） */
    spawnBehind: 12,
    /** 粒が出る場所のばらつき（地図の座標） */
    spawnJitter: 7,
    /** orbit：キャラのまわりを回る半径（地図の座標）と、1秒に回る角度（ラジアン） */
    orbitRadius: 24,
    orbitAngularSpeed: 2.2,
    /** fall・rise・float：左右にゆれる幅（地図の座標/秒）と、1秒にゆれる回数 */
    wobbleSpeed: 6,
    wobbleHz: 0.6,
    /** 寿命のうち、出てから濃くなるまでの割合と、消え始めてから消えるまでの割合 */
    fadeInRatio: 0.1,
    fadeOutRatio: 0.3,
    /** burst：広がる勢いが1秒でどれだけ残るか（0〜1） */
    burstDrag: 0.15,
  },

  /** 天気（フェーズ5。SPEC §12） */
  weather: {
    /** 作業中に天気を取り直す間隔（分） */
    refreshMin: 15,
    /** 天気の取得を待つ時間の上限（秒）。これをこえたらあきらめる（アプリは止めない） */
    timeoutSec: 10,
    /** 天気がこれより古いときは「○分前の天気」と添える（分） */
    staleNoteMin: 30,
  },
  /** 空の色（SPEC §12.3）：日の出・日の入りの前後この分数を、朝焼け・夕焼けにする */
  sky: { twilightMin: 30 },
  /** 地図の上の天気の演出（フェーズ5） */
  weatherEffect: {
    /** 1回の計算で進める時間の上限（秒） */
    maxStepSec: 0.1,
    /** 雨・雷雨：粒の数、落ちる速さと横に流れる速さ（地図の座標/秒）、雨の線の長さ */
    rain: { count: 70, speed: 230, wind: -45, length: 10 },
    thunder: { count: 90, speed: 270, wind: -55, length: 12 },
    /** 雪：粒の数、落ちる速さ・横に流れる速さ・左右にゆれる幅（地図の座標/秒）、粒の大きさ */
    snow: { count: 55, speed: 20, wind: -5, wobble: 8, sizeMin: 1.4, sizeMax: 3 },
    /** 天気ごとの雲の数 */
    cloudCount: { clear: 0, cloudy: 5, fog: 3, rain: 4, snow: 4, thunder: 5 },
    /** 雲の流れる速さ（地図の座標/秒） */
    cloudSpeed: 5,
    /** 雷：光る間隔（秒。この範囲でばらばら）と、光が消えるまでの時間（秒） */
    flashIntervalSec: [5, 12],
    flashSec: 0.4,
  },
  /** 到着ポストカード（フェーズ5。SPEC §14.2） */
  postcard: {
    /** 作業中に着いたとき、ハガキを出しておく時間（秒） */
    showSec: 6,
    /** 差出人の印の直径（枠の飾りを含む）。ハガキの横幅に対する割合（DESIGN-UPDATE-3 §4.1） */
    senderMarkRatio: 0.18,
  },

  // ---- ここから下は、フェーズ2以降で使う値（SPEC §20） ----
  /** 豆（SPEC §7.1）。onSouvenirNotReady は、おみやげが「準備中」の国に着いたときの豆（SPEC §18.3） */
  beans: { perKm: 50, onArrival: 5, onDuplicateSouvenir: 10, onSouvenirNotReady: 10 },
  gacha: {
    cost: 30,
    /** 一度にまとめて引ける回数の上限（DESIGN.md §11.1）。値段・確率は1回ずつと同じ */
    multiMax: 10,
    rates: { N: 0.59, R: 0.3, SR: 0.08, SSR: 0.02, SECRET: 0.01 },
    /** 季節ピックアップの対象（seasonalPickup）の出やすさ。同じレア度のほかのものの何倍か */
    seasonalPickupWeight: 3,
  },
  /**
   * 季節ピックアップの対象（DESIGN-UPDATE-2 §5）。オーラと枠の id。
   * 春＝桜・桜の輪、夏＝蛍・朝顔の輪、秋＝紅葉・紅葉の輪、冬＝雪の結晶・雪の輪
   */
  seasonalPickup: {
    spring: ['cherry-blossoms', 'frame-sakura'],
    summer: ['fireflies', 'frame-morning-glory'],
    autumn: ['autumn-leaves', 'frame-maple'],
    winter: ['snowflakes', 'frame-snow'],
  },
  /** かけら（オーラと枠で共通。SPEC §7.3） */
  fragments: {
    onDuplicate: { N: 1, R: 3, SR: 10, SSR: 30, SECRET: 30 },
    exchangeCost: { N: 5, R: 15, SR: 50, SSR: 150, SECRET: 300 },
    /** かぶったときのかけらに掛ける数（DESIGN-UPDATE-2 §8。2にすると、全部そろうまでが早くなる） */
    duplicateMultiplier: 1,
  },
  /** アイコン枠（DESIGN-UPDATE-2 §4.2）。大きさは、キャラの丸（直径40）と同じ座標で */
  frame: {
    /** 枠を描く輪の内側と外側の半径 */
    ringInner: 20,
    ringOuter: 28,
    /** 翼などの飾りが出てよい半径 */
    ornamentMax: 34,
    /** 動く枠の1周（脈打つ枠は1回）の時間の下限（秒） */
    minRotationSec: 10,
  },
  /** キャラ解放の豆（SPEC §9.4）：最初の1人は無料、2人目は baseCost、そこから step ずつ上がる */
  characterUnlock: { firstFree: true, baseCost: 300, step: 100 },
  /** 登録するキャラ（フェーズ8。SPEC §9.3）：名前の最大文字数、読み込んだ画像を縮める大きさ（長いほうの辺、px） */
  character: {
    nameMaxLength: 20,
    imageMaxPx: 512,
    /** 「休憩中」の画像は、部屋いっぱいに横長で出すので、大きめに保存する（SPEC §13.4） */
    restImageMaxPx: 1024,
    /** 「到着ポーズ」の画像は、ハガキいっぱいに横長で出すので、大きめに保存する（SPEC §14.4） */
    arrivalImageMaxPx: 1024,
  },
  souvenirRates: { 1: 0.5, 2: 0.3, 3: 0.2 },
  weeklyRankHours: { silver: 14, gold: 21, platinum: 28, diamond: 35 },
  /** 実績（フェーズ7。SPEC §17）。それぞれ、この数に届いたら達成 */
  achievements: {
    /** 赤道を通った回数 */
    equatorCrossings: [1, 10],
    /** 世界一周の周回数（全世界のルートになるフェーズ9から数える） */
    worldLaps: [1, 3],
    /** 連続ログインの日数 */
    loginStreakDays: [7, 30, 100],
    /** 1日（朝4:00〜翌朝4:00）の作業時間（時間） */
    dayHours: [3, 5, 8],
    /** 累計の作業時間（時間） */
    totalHours: [100, 500, 1000],
    /** 雨（雷雨を含む）の首都に着いた回数 */
    rainArrivals: [10],
    /** ゴールド以上の週が続いた数 */
    goldStreakWeeks: [4],
    /** おそろいの数の実績：称号をもらった通常のおそろいの組の数（すべての組の実績は、組の数をデータから数える。DESIGN-UPDATE-3 §2.4） */
    normalSets: [5],
  },
  /** 記録のカレンダー（ヒートマップ）の色の段階の境目（時間）。0分の日は色なし（SPEC §15） */
  heatmapHours: [1, 2, 3, 5],
  tropicLatitude: 23.4,

  /** 画面の操作（DESIGN.md §7） */
  ui: {
    /** 長押しで終了するまでの時間（ミリ秒。DESIGN.md §4.3） */
    longPressMs: 800,
    /** 画面の切り替えの動き（ミリ秒。DESIGN.md §3.2） */
    transitionMs: 250,
    /** 「長押しで終了します」のお知らせを出しておく時間（ミリ秒） */
    longPressHintMs: 2000,
    /** ガチャの豆が足りないときのお知らせを出しておく時間（ミリ秒。DESIGN.md §4.5） */
    noticeMs: 2500,
    /** 指がこれ以上（px）動いたら「押した」ではなく「動かした」とみなす（DESIGN.md §11.2） */
    tapMoveTolerancePx: 8,
    /** 搭乗券の半券が切れて、オーラが出てくるまでの時間（ミリ秒。DESIGN.md §5.2。動きの「大きい」400ms） */
    ticketTearMs: 400,
    /** まとめ引きの「全部めくる」で、1枚ずつめくる間隔（ミリ秒。DESIGN.md §11.1）。いちばんレア度の高い最後の1枚の前は2倍待つ */
    multiRevealStepMs: 220,
    /** 半券を右へなぞって切るときの、なぞる長さ（px。DESIGN.md §5.2） */
    ticketSwipePx: 40,
    /** ポストカード図鑑で、ハガキを傾けるいちばん大きな角度（度。-3〜3度。DESIGN.md §5.3） */
    postcardTiltDeg: 3,
    /** スタンプ帳の1ページに押すスタンプの数（見開きの左右1列ずつ。DESIGN.md §5.3） */
    stampsPerPage: 4,
  },
  /** 休憩中の画面（DESIGN.md §11.4）：ぼかした背景と、休憩のハガキ */
  rest: {
    /** 後ろに敷く休憩の画像のぼかし（px）・明るさ・あざやかさ・広げる倍率（ぼかした端が見えないように少し広げる） */
    backdrop: { blurPx: 28, brightness: 0.45, saturate: 1.1, scale: 1.2 },
    /** ハガキの傾き（度）・白いふちの太さ（px）・画面の左右の余白（px） */
    postcard: { tiltDeg: -1.5, borderPx: 8, sideMarginPx: 16 },
  },
  /** 設定「文字の大きさ」（DESIGN.md §11.3）：画面全体の文字を何倍にするか */
  textScale: { normal: 1, large: 1.15, xlarge: 1.3 },
  /** 旅だより（作業中の画面の下の帯。DESIGN.md §6） */
  ticker: {
    /** 文を切り替える間隔（秒） */
    intervalSec: 5,
    /** 新しいできごとを続けて出す回数 */
    eventRepeat: 2,
    /** 何日前までに達成した実績を出すか */
    recentAchievementDays: 7,
    /** 文の長さの目安（文字） */
    maxChars: 30,
    /** いつもの文を何文出すごとに、直近のできごと・実績を1つはさむか */
    recentEvery: 2,
  },
} as const;
