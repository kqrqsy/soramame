/**
 * アプリの使い方（設定の「使い方」から開く。SPEC §3.1）。
 * 数字（速さ・豆・確率など）は、gameConfig.ts やルートのデータから作る。ここに直接書かない
 * （設定を変えたら、使い方も自動で変わるように）。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import { ACHIEVEMENT_CONTEXT } from '../data/achievementContext';
import { RARITIES, RARITY_LABELS, SEASON_LABELS, type Rarity, type Season } from '../data/auras';
import { GACHA_ITEMS, type ItemKind } from '../data/gachaItems';
import { ITEM_SETS } from '../data/sets';
import { ROUTE, ROUTE_COUNTRIES, WORLD_SOURCES } from '../data/world';
import { ACHIEVEMENT_CATEGORIES, achievementDefs, type AchievementCategory } from './achievements';
import { unlockCost } from './character';
import { formatKm, formatPercent } from './format';
import { pickupItems } from './gacha';
import { RANKS } from './rank';
import { isSecretSet, NORMAL_SETS, setItemNames } from './sets';
import { heatmapLegendLabels } from './stats';
import { SKY_LABELS, WEATHER_LABELS } from './weather';

/** 使い方の中の、ひとかたまり（小見出し・文・番号つきの手順・箇条書き・表） */
export type GuideBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'steps'; items: string[] }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] };

/** 使い方の見出し1つ分 */
export interface GuideSection {
  id: string;
  title: string;
  blocks: GuideBlock[];
}

const heading = (t: string): GuideBlock => ({ kind: 'heading', text: t });
const text = (t: string): GuideBlock => ({ kind: 'text', text: t });
const steps = (...items: string[]): GuideBlock => ({ kind: 'steps', items });
const list = (...items: string[]): GuideBlock => ({ kind: 'list', items });
const table = (head: string[], rows: string[][]): GuideBlock => ({ kind: 'table', head, rows });

/** 数字を3けたごとに区切る（例：1,000） */
function num(n: number): string {
  return n.toLocaleString('ja-JP');
}

/** 時間の数字（小数は第1位まで） */
function hoursText(hours: number): string {
  return `${Math.round(hours * 10) / 10}時間`;
}

/** その距離を進むのにかかる作業時間の目安（例：約129時間）。時間は四捨五入 */
export function aboutHours(km: number): string {
  return `約${num(Math.round(km / GAME_CONFIG.speedKmPerMin / 60))}時間`;
}

/** 豆のもらい方の表（SPEC §7.1） */
export function beanRows(): string[][] {
  const { perKm, onArrival, onDuplicateSouvenir, onSouvenirNotReady } = GAME_CONFIG.beans;
  return [
    [`${perKm}km進むごと`, '1粒'],
    ['首都に到着', `${onArrival}粒`],
    ['おみやげがかぶった', `${onDuplicateSouvenir}粒`],
    ['おみやげが「準備中」だった', `${onSouvenirNotReady}粒`],
  ];
}

/** まだ持っていないシークレットは、名前を出さない（SPEC §8.4。オーラの画面の確率の表と同じ） */
const HIDDEN_NAME = '？？？';

/** レア度の表示名。secretOpen が false（シークレットを1つも持っていない）なら、シークレットは「？？？」 */
function rarityName(rarity: Rarity, secretOpen: boolean): string {
  return rarity === 'SECRET' && !secretOpen ? HIDDEN_NAME : RARITY_LABELS[rarity];
}

/** ガチャの出る確率の表（SPEC §7.2） */
export function gachaRateRows(secretOpen: boolean): string[][] {
  return RARITIES.map((rarity) => [rarityName(rarity, secretOpen), formatPercent(GAME_CONFIG.gacha.rates[rarity])]);
}

/** かぶったときのかけらと、交換に必要なかけらの表（SPEC §7.3） */
export function fragmentRows(secretOpen: boolean): string[][] {
  const { onDuplicate, exchangeCost } = GAME_CONFIG.fragments;
  return RARITIES.map((rarity) => [
    rarityName(rarity, secretOpen),
    String(onDuplicate[rarity]),
    String(exchangeCost[rarity]),
  ]);
}

/** キャラの解放に必要な豆の表（SPEC §9.4）。people 人目まで */
export function unlockCostRows(people: number): string[][] {
  return Array.from({ length: people }, (_, i) => {
    const cost = unlockCost(i);
    return [`${i + 1}人目`, cost === 0 ? '無料' : `${num(cost)}粒`];
  });
}

/** おみやげの★の確率の表（SPEC §10） */
export function souvenirRateRows(): string[][] {
  return ([1, 2, 3] as const).map((star) => [`★${star}`, formatPercent(GAME_CONFIG.souvenirRates[star])]);
}

/** 週間段位の表（SPEC §16.1）：段位・週の作業時間・1日あたりの平均 */
export function rankRows(): string[][] {
  return RANKS.map((rank, i) => {
    const next = RANKS[i + 1];
    if (!next) return [rank.label, `${rank.minHours}時間以上`, `${hoursText(rank.minHours / 7)}以上`];
    if (i === 0) return [rank.label, `${next.minHours}時間未満`, `${hoursText(next.minHours / 7)}未満`];
    return [
      rank.label,
      `${rank.minHours}〜${next.minHours}時間`,
      `${Math.round((rank.minHours / 7) * 10) / 10}〜${hoursText(next.minHours / 7)}`,
    ];
  });
}

/** その種類（オーラ・枠）の、そのレア度のものの数 */
function countOf(kind: ItemKind, rarity: Rarity): number {
  return GACHA_ITEMS.filter((item) => item.kind === kind && item.rarity === rarity).length;
}

/** その種類の、通常（シークレットでない）ものの数 */
function normalCountOf(kind: ItemKind): number {
  return GACHA_ITEMS.filter((item) => item.kind === kind && item.rarity !== 'SECRET').length;
}

/** レア度ごとの数（例：N 30種・R 24種） */
function itemCountText(kind: ItemKind, rarities: ReadonlyArray<Rarity>): string {
  return rarities.map((r) => `${RARITY_LABELS[r]} ${countOf(kind, r)}種`).join('・');
}

/** おそろいの組の例（例：春そろい＝桜 × 桜の輪） */
function setExamples(count: number): string {
  return NORMAL_SETS.slice(0, count)
    .map((set) => {
      const names = setItemNames(set);
      return `${set.name}＝${names.aura} × ${names.frame}`;
    })
    .join('、');
}

/** 分類の実績の「名前（称号）」の並び。secretOpen が false なら、シークレットの実績は出さない */
function achievementTitles(category: AchievementCategory, secretOpen: boolean, filter: (id: string) => boolean = () => true): string {
  return achievementDefs(ACHIEVEMENT_CONTEXT)
    .filter((def) => def.category === category && filter(def.id) && (secretOpen || !def.secret))
    .map((def) => (def.name === def.title ? def.name : `${def.name}（${def.title}）`))
    .join('、');
}

/** 季節ピックアップのオーラと枠（例：春＝桜・桜の輪） */
function pickupText(): string {
  const seasons: Season[] = ['spring', 'summer', 'autumn', 'winter'];
  return seasons.map((s) => `${SEASON_LABELS[s]}＝${pickupItems(s).map((item) => item.name).join('・') || 'なし'}`).join('、');
}

/** 実績の分類の表示名（例：旅） */
function categoryLabel(id: AchievementCategory): string {
  return ACHIEVEMENT_CATEGORIES.find((cat) => cat.id === id)?.label ?? '';
}

/** 「1・10」のように、数の並びを書く */
function joinNumbers(values: ReadonlyArray<number>): string {
  return values.map(num).join('・');
}

/**
 * 使い方の中身（上から順に出す）。
 * secretOpen：シークレット（オーラか枠）を1つでも持っているか。持っていない間は、シークレットの名前を出さない（SPEC §8.4）
 */
export function guideSections({ secretOpen }: { secretOpen: boolean }): GuideSection[] {
  const c = GAME_CONFIG;
  const kmPerHour = c.speedKmPerMin * 60;
  const minSessionMin = c.minSessionSec / 60;
  const normalRarities = RARITIES.filter((r) => r !== 'SECRET');
  const normalAuras = normalCountOf('aura');
  const secretAuras = countOf('aura', 'SECRET');
  const normalFrames = normalCountOf('frame');
  const secretFrames = countOf('frame', 'SECRET');
  const secretSets = ITEM_SETS.filter(isSecretSet).length;
  const a = c.achievements;
  const regions = WORLD_SOURCES.regionLists.map((r) => r.region).join('・');

  return [
    {
      id: 'start',
      title: 'はじめに（基本の流れ）',
      blocks: [
        text('そらまめは、作業した時間だけキャラが空を飛んで、世界の首都をめぐるアプリです。'),
        steps(
          'ホームの「作業開始」を押します。2回目からは「前回と同じで開始」が出て、押すと前回と同じモード・時間・タグで、すぐに始まります（一言メモは空）。',
          '設定を変えたいときは「設定を変えて開始」を押します。下から出るシートで、モード（計時／カウントダウン）・タグ・一言メモを選んで「開始」を押します。シートは、下へなぞる・✕・後ろの暗いところを押すと閉じます。',
          '作業中は、地図の上をキャラが飛びます。休むときは「休憩」、続けるときは「再開」を押します。',
          `終わったら「長押しで終了」を${c.ui.longPressMs / 1000}秒押し続けます。押している間、ボタンの中が金色で満ちていきます。途中で指を離すと取り消しになります。進んだ距離・着いた首都・もらった豆などが出ます。`,
          '豆を使って、「ガチャ」の画面でガチャを引いたり、キャラを解放したりできます。',
        ),
        text('下の切り替えボタンで「ホーム・ガチャ・図鑑・記録・設定」の画面を切り替えます。'),
        text('作業中・休憩中の画面では、下の切り替えボタンが消えます。左上の「メニュー」から、ガチャ・図鑑・記録・設定の画面へ行けます。ほかの画面にいる間は、下に「作業中 ・ 戻る」の帯が出て、押すと作業中の画面に戻ります。'),
        text('画面の「？」を押すと、短い説明が出ます。'),
      ],
    },
    {
      id: 'timer',
      title: '作業の記録（タイマー）',
      blocks: [
        list(
          '計時モード：時間の制限はありません。好きなときに終了できます。',
          `カウントダウンモード：${c.countdown.minMin}〜${c.countdown.maxMin}分の好きな時間を決めて始めます。0になると自動で終了し、音でお知らせします（音が鳴るのは、アプリを開いているときだけ）。`,
          'アプリを閉じている間に0になったときは、次に開いたときに「○時○分に終了しました」と出て、その時刻までが記録されます。',
          'よく使う時間は「プリセット」として保存できます。並べ替え・削除は設定の画面でできます。',
          '「休憩」を押している間は、作業時間に数えず、キャラも進みません（カフェで休みます）。カウントダウンも止まります。',
          'タグは1回の作業に1つ選べます（なしでもよい）。タグは設定の画面で作ります。',
          `一言メモは${c.memoMaxLength}文字まで。旅日記に出ます。`,
        ),
        heading('記録の決まり'),
        list(
          `${minSessionMin}分未満の作業は記録されません（豆・おみやげ・ハガキももらえません）。`,
          `1日は朝${c.dayBoundaryHour}:00で区切ります。朝${c.dayBoundaryHour}:00をまたいだ作業は、${c.dayBoundaryHour}:00で分けて、それぞれの日に数えます。`,
          '時間は「始めた時刻」から計算するので、アプリを閉じたり、スマホの画面を消したりしても、正しく数えます。',
          '記録をあとから消したり、直したりはできません。',
        ),
      ],
    },
    {
      id: 'travel',
      title: '旅のしくみ',
      blocks: [
        list(
          `作業1分で${c.speedKmPerMin}km進みます（1時間で${num(kmPerHour)}km）。休憩中は進みません。`,
          `東京から出発して、${ROUTE_COUNTRIES.length}か国・${ROUTE.stops.length}か所の首都を決まった順番でめぐります。1周は${formatKm(ROUTE.totalKm)}で、作業時間にすると${aboutHours(ROUTE.totalKm)}です。`,
          '1周したら、同じ順番で次の周に進みます。',
          '飛ぶ道は、地球の上のいちばん短い道（大圏航路）です。平らな地図では曲がった線になります。',
          '旅の進み具合を保存するのは、作業を終えたときです。',
        ),
        heading('首都に着いたとき'),
        steps(
          '国旗と「○○に到着！」が出ます。',
          'ハガキが届きます（登録したキャラは到着ポーズの絵、仮キャラ「そらまめ」はその瞬間の空と天気の絵）。',
          'おみやげを1つもらいます。',
          'スタンプ帳にスタンプが押されます。',
        ),
        list(
          `作業中に着いたときは、地図の上にハガキが出ます。その首都の天気を取り終えてから約${c.postcard.showSec}秒で閉じます（「閉じる」で先に閉じられます）。`,
          'アプリを閉じている間に首都を通りすぎていたときは、次に開いたときに、着いた順に1枚ずつ出ます。',
        ),
        text('作業中の画面は、地図が画面いっぱいに広がります。右上に現地の天気・気温・時刻、下のパネルに経過時間（カウントダウンなら残り時間）とタグ、「○○まで あと○分」と到着予想時刻、進み具合（例：62% ・ 残り430km）、持っている豆（この作業でたまっている豆は「＋○」）、今日と累計の移動距離が出ます。'),
        heading('旅だより'),
        list(
          `作業中・休憩中の画面のいちばん下の帯に、旅の知らせが1行ずつ、約${c.ticker.intervalSec}秒ごとに切り替わって出ます（次の首都まで・現地の様子・今日の作業・今週の段位・ガチャ・連続ログイン・季節ピックアップ・おそろい・この周の何か所目か）。`,
          `首都に着いた・おみやげを手に入れた・赤道や日付変更線を越えた・天気が変わった・おそろいになった、といったできごとがあると、すぐにその知らせになり、頭に「NEW」が付いて${c.ticker.eventRepeat}回続けて出ます。`,
          `この${c.ticker.recentAchievementDays}日の間に達成した実績も、ときどき出ます。`,
          'アプリを閉じている間は切り替わりません。開き直すと、その間に起きたできごとから順に出ます。',
        ),
        heading('作業中は画面を消さない'),
        list(
          '作業中・休憩中は、スマホの画面が自動で消えないようにします（できない機種もあります）。',
          '設定の「作業中は画面を消さない」をオフにすると、いつもどおり画面が消えます。',
        ),
        heading('作業中の地図（指で動かす）'),
        list(
          `2本の指で広げる・狭める（ピンチ）と、地図を拡大・縮小できます。いちばん縮小すると地球全体、いちばん拡大すると画面の横幅が約${num(c.map.gesture.maxZoomWidthKm)}kmです。`,
          '1本の指でなぞると、地図を動かせます。2回続けて押しても、地図は何もしません。',
          'はじめは、キャラがいつも地図の真ん中にいるように追いかけます。ピンチで拡大・縮小しても、キャラを真ん中にしたままです。地図をなぞると、追いかけるのをやめて、その場所にとどまります。',
          '地図の右はしの丸いボタン：「現在地」を押すと、キャラのところへ戻って、また追いかけます（追いかけている間は金色）。「区間」を押すと、出発した首都と次の首都が両方入る大きさにして、キャラを追いかけます。',
          '最後の拡大の大きさと、追いかけているかどうかは、次に作業するときも同じです。',
          '点を押すと、その首都の名前が出ます。何もないところを押すと消えます。',
          '地図の上のキャラは、飛行中の画像を丸く切り抜いて出します（アイコンのような丸）。',
          'アイコン枠を付けていれば、キャラの丸のまわりに枠が付きます。地図を拡大・縮小しても、キャラの丸と枠の大きさは変わりません。',
        ),
      ],
    },
    {
      id: 'weather',
      title: '天気と空の色',
      blocks: [
        list(
          `キャラがいる場所（ゲームの中の現在地）の天気を、インターネットから取ります。取るのは、作業を始めたとき・作業中の${c.weather.refreshMin}分ごと（休憩中は取らない）・首都に着いたときだけです。`,
          `天気は${Object.values(WEATHER_LABELS).join('・')}の6種類。地図の上に雲・雨・雪などが出ます。`,
          `空の色は${Object.values(SKY_LABELS).join('・')}の4つ。日の出・日の入りの前後${c.sky.twilightMin}分が朝焼け・夕焼けです。現地の時刻で決まります。`,
          '通信できないときは、最後に取った天気を使います。一度も取れていなければ「天気不明」と出ます。',
          'スマホの位置情報は使いません。',
        ),
      ],
    },
    {
      id: 'login',
      title: '1日・週・ログイン',
      blocks: [
        list(
          `1日は朝${c.dayBoundaryHour}:00〜翌朝${c.dayBoundaryHour}:00、1週間は月曜${c.dayBoundaryHour}:00からです。`,
          `その日に「首都に1回以上着いた」か「作業時間の合計が${c.loginMinActiveMin}分以上」なら、ログインした日になります。`,
          'ログインした日が続くと「連続ログイン」が増えます。いちばん長く続いた日数も残ります。',
          `今日がまだログインしていなくても、翌朝${c.dayBoundaryHour}:00までは連続が途切れません。`,
        ),
      ],
    },
    {
      id: 'beans',
      title: '豆のもらい方',
      blocks: [
        table(['こんなとき', 'もらえる豆'], beanRows()),
        list(
          '豆は、作業を終えたときにまとめてもらえます。作業中の画面に「＋○」と出ている豆は、終えるまで使えません。',
          `「${c.beans.perKm}kmごと」は、これまでに進んだ距離の合計で数えます。半端な距離は、次の作業に持ち越します。`,
          `進むだけで、1時間に${num(kmPerHour / c.beans.perKm)}粒たまります（首都に着くと、さらに${c.beans.onArrival}粒）。`,
          '豆の使い道は、ガチャとキャラの解放の2つです。',
        ),
      ],
    },
    {
      id: 'gacha',
      title: 'ガチャ・オーラ・アイコン枠',
      blocks: [
        text(
          `下の「ガチャ」の画面で、豆${c.gacha.cost}粒で1回ガチャを引けます。上の切り替え「ガチャ／オーラ／枠／キャラ」で、ガチャ・持っているオーラ・持っているアイコン枠・キャラの画面を切り替えます。`,
        ),
        text(
          'ガチャからは、オーラとアイコン枠が出ます。オーラは、作業中にキャラの通った跡に出る、桜や紅葉などの飾りです。アイコン枠は、作業中の地図のキャラの丸と、ホームのアイコンのまわりに付く飾りです。',
        ),
        text(
          `豆が${c.gacha.cost * 2}粒以上あれば、まとめて最大${c.gacha.multiMax}回引けます（${c.gacha.multiMax}回分の${(c.gacha.cost * c.gacha.multiMax).toLocaleString()}粒に足りないときは、いまの豆で引ける回数分）。値段と確率は、1回ずつ引くのと同じです（おまけや割引はありません）。`,
        ),
        table(['レア度', '出る確率'], gachaRateRows(secretOpen)),
        list(
          ...(secretOpen
            ? [
                `オーラは通常${normalAuras}種（${itemCountText('aura', normalRarities)}）と、シークレット「幻想郷シリーズ」${secretAuras}種です。`,
                `アイコン枠は通常${normalFrames}種（${itemCountText('frame', normalRarities)}）と、シークレット${secretFrames}種です。`,
                'シークレットのうち、まだ持っていないものは、図鑑や交換の一覧で「？？？」と出ます。',
              ]
            : [
                `オーラは${normalAuras}種（${itemCountText('aura', normalRarities)}）、アイコン枠は${normalFrames}種（${itemCountText('frame', normalRarities)}）です。`,
                `確率の表の「${HIDDEN_NAME}」は、まだひみつのものです。1つ手に入れると、名前がわかります。`,
              ]),
          'まずレア度が決まり、そのレア度のオーラとアイコン枠を合わせた中から1つが出ます。同じレア度の中では、どれも同じ確率です。',
          '初めて手に入れたオーラ・枠は、その種類のものを何も装備していなければ、自動で装備します。上の「オーラ」「枠」の切り替えで、付け替えたり外したりできます。',
          'アイコン枠は、どのキャラにも同じ枠が1つ付きます。仮キャラのそらまめには付きません（そらまめを使っている間は、枠を装備していても出ません）。',
          '動く枠は、ゆっくり回ります。スマホの「視差効果を減らす」（動きを減らす設定）をオンにしていると止まります。西へ飛ぶときも、枠の左右は反対にしません。',
          '図鑑では、まだ持っていないオーラ・枠は影だけを出します。',
          `豆が${c.gacha.cost}粒に足りないときは、ガチャのボタンの下に、いまの豆とあと何粒かが出ます。`,
        ),
        heading('まとめて引いたとき'),
        list(
          '引いた分の搭乗券が、裏向きで並びます。券を押すと1枚ずつめくれます。めくった券には「オーラ」「アイコン枠」の札が付きます。',
          '「全部めくる」を押すと、レア度の低い順にめくり、いちばんレア度の高い券が最後になります。上のほうを押すと、すぐに全部めくります。',
          '同じまとめ引きの中で、同じものが2回出たら、2回目はかぶり（かけら）になります。',
          'オーラ・枠それぞれ、何も装備していなければ、そのまとめ引きで初めて手に入れた中で、いちばんレア度の高いものを装備します。',
        ),
        heading('季節ピックアップ'),
        list(
          `いまいる場所の季節に合ったオーラと枠が、同じレア度のほかのものの${c.gacha.seasonalPickupWeight}倍出やすくなります（${pickupText()}）。`,
          '北半球では3〜5月が春・6〜8月が夏・9〜11月が秋・12〜2月が冬。南半球では季節が逆になります。月はスマホの日付で決まります。',
          `熱帯（緯度が±${c.tropicLatitude}°の内側）にいるときは、ピックアップはありません。`,
        ),
        heading('おそろい'),
        list(
          secretOpen
            ? `同じモチーフのオーラと枠の組が${NORMAL_SETS.length}組と、シークレットの組が${secretSets}組あります（例：${setExamples(2)}）。`
            : `同じモチーフのオーラと枠の組が${NORMAL_SETS.length}組あります（例：${setExamples(2)}）。`,
          '組のオーラと枠を両方とも装備すると「おそろい中」になり、旅だよりに「春そろい中：桜 × 桜の輪」、ホームの称号の下に「春そろい中」と出ます。作業中におそろいになったときは、旅だよりにすぐ「春そろい！」と出ます。',
          'そらまめを使っているときは、おそろいになりません（そらまめには枠が付かないため）。',
          `おそろい中のまま作業を終えると（${minSessionMin}分以上の記録が残ったとき）、組の名前が称号になります。`,
          '「オーラ」「枠」の切り替えでは、装備中のものと組になる相手に「おそろい」の札が付きます。札を押すと、組の名前が出ます。',
          'ガチャやかけらの交換で、ある組のオーラと枠が両方そろうと、結果に「おそろいがそろいました」と出ます。',
          '図鑑の「装備」の「おそろい」で、組ごとに、持っているかどうかと、称号をもらった日を見られます。',
        ),
      ],
    },
    {
      id: 'fragments',
      title: 'かけらと交換',
      blocks: [
        text('もう持っているオーラ・枠が出たら、かけらになります。かけらを集めると、まだ持っていないオーラ・枠を選んで交換できます。'),
        table(['レア度', 'かぶったときのかけら', '交換に必要なかけら'], fragmentRows(secretOpen)),
        list(
          'かけらは、オーラと枠のどちらの交換にも使えます。どのレア度の交換にも使えます。',
          '交換は、「オーラ」「枠」の切り替えの下の「かけらで交換」から選びます。',
          secretOpen
            ? `シークレットのうち、まだ持っていないものは「${HIDDEN_NAME}」と出て、交換すると名前がわかります。オーラ・枠それぞれ、その種類のシークレットを1つ持ってから、交換の一覧に出ます。`
            : `「${HIDDEN_NAME}」のものは、ガチャで同じ種類（オーラか枠）のものを1つ手に入れてから、交換の一覧に出ます。`,
        ),
      ],
    },
    {
      id: 'character',
      title: 'キャラ',
      blocks: [
        list(
          'はじめは、仮キャラ「そらまめ」（羽の生えたコーヒー豆）が飛びます。',
          '「ガチャ」の画面の上の「キャラ」から、好きなキャラを登録できます。画像は自分のスマホから読み込みます。',
          '画像は「飛行中」（必ず登録）・「休憩中」・「到着ポーズ」・「アイコン」の4枚まで。登録していない画像のところには、飛行中の画像が出ます（休憩と到着のハガキはのぞく）。',
          `読み込んだ画像は、長いほうの辺が${c.character.imageMaxPx}px（休憩中の画像は${c.character.restImageMaxPx}px、到着ポーズの画像は${c.character.arrivalImageMaxPx}px）になるように縮めて、このスマホの中だけに保存します。背景が透明な正方形の画像がおすすめです。`,
          '休憩中の画像は、休憩の画面に横長の「休憩のハガキ」として出し、後ろにも同じ画像を大きく広げてぼかして敷きます。横長（3:2）の画像がおすすめです。正方形の画像は、上と下が切れます。',
          '休憩中の画像を登録していないキャラと、仮キャラ「そらまめ」は、カフェの絵の休憩のハガキになります。ハガキには、休憩を始めた時刻の「CAFE」の消印が押されます。',
          '到着ポーズの画像は、首都に着いたときのハガキいっぱいに横長で出すので、横長（3:2）の画像がおすすめです。正方形の画像は、上と下が切れます。',
          '到着ポーズを登録していないキャラと、仮キャラ「そらまめ」のハガキは、その瞬間の空と天気の風景に、飛行中の画像を小さく出した絵になります。どちらのハガキにも「そらまめ便」の消印が押されます。',
          '西へ飛ぶときは、絵の左右を反対にして出します。飛行中の画像は右向きがおすすめです。',
          '公式のゲームから抜き出した画像や、ほかの人が描いた絵を、その人に無断で使わないでください。',
        ),
        heading('キャラの解放に必要な豆'),
        table(['何人目', '必要な豆'], unlockCostRows(5)),
        list(
          `最初に登録した1人は無料です。2人目は${num(c.characterUnlock.baseCost)}粒で、そこから1人ごとに${num(c.characterUnlock.step)}粒ずつ上がります。どのキャラから解放してもかまいません。`,
          'キャラを削除しても、人数は減りません（安くならず、使った豆も戻りません）。',
          'ハガキには、着いたときに飛んでいたキャラが残ります。',
        ),
      ],
    },
    {
      id: 'souvenir',
      title: 'おみやげ・スタンプ・図鑑',
      blocks: [
        text('首都に着くたびに、その国のおみやげを1つもらえます。おみやげは1か国に3種類（★1〜★3）です。'),
        table(['★', '出る確率'], souvenirRateRows()),
        list(
          `もう持っているおみやげだったら、豆${c.beans.onDuplicateSouvenir}粒になります。`,
          '首都が2つある国は、どちらに着いても同じ3種類から出ます。',
          'おみやげを持ち物に入れるのは、作業を終えたときです。',
          'スタンプ帳には、首都ごとに、初めて着いた日と着いた回数が残ります。',
        ),
        heading('ハガキの差出人の印'),
        list(
          'ハガキの右下には、キャラの丸いアイコンと、着いたときに付けていたアイコン枠を描いた「差出人の印」が出ます（アイコンの画像がなければ、飛行中の画像）。',
          '着いたときに枠を付けていなかったとき・そらまめだったときは、差出人の印は出ません。',
          'あとで枠を付け替えても、前のハガキの印は変わりません。この印ができる前のハガキには出ません。',
          '作業中に着いたときのハガキでは、差出人の印があると、消印をハガキの右上に押します。',
        ),
        heading('図鑑（下の「図鑑」）'),
        list(
          '装備（オーラ／アイコン枠／おそろい）・おみやげ：持っていないものは、シルエットで出ます。おみやげを押すと、説明・手に入れた日・首都・出典が出ます。',
          '地図：着いたことのある首都の国が塗られます。',
          'スタンプ：首都をルートの順に並べ、まだの首都は点線の枠で出ます。',
          'ハガキ：集めたハガキを新しい順に見られます。旅日記のハガキにも、差出人の印が出ます。',
        ),
      ],
    },
    {
      id: 'records',
      title: '記録・段位・実績',
      blocks: [
        text('下の「記録」では、上の切り替えで「旅日記・統計・カレンダー・実績」を見られます。'),
        list(
          '旅日記：日ごとに、作業・着いた首都・ハガキをまとめて出します。',
          '統計：日・週・月・累計の作業時間、タグ別の時間、自己ベスト、連続ログイン、訪れた国の数が出ます。',
          `カレンダー：日ごとの作業時間で色の濃さが変わります（${heatmapLegendLabels().join('／')}）。`,
        ),
        heading('週間段位（1週間の作業時間で決まる）'),
        table(['段位', '週の作業時間', '1日あたりの平均'], rankRows()),
        list(
          `月曜${c.dayBoundaryHour}:00をすぎて初めてアプリを開いたとき、先週の段位と、前の週・自己ベストとの比べが出ます。`,
          '自己ベストは「1回の作業のいちばん長い時間」「いちばん作業した日」「いちばん作業した週」の3つです。',
        ),
        heading('実績と称号'),
        list(
          `${categoryLabel('travel')}：赤道を${joinNumbers(a.equatorCrossings)}回通過、日付変更線越え、地域制覇（${regions}）、世界一周${joinNumbers(a.worldLaps)}周`,
          `${categoryLabel('streak')}：連続ログイン${joinNumbers(a.loginStreakDays)}日`,
          `${categoryLabel('work')}：1日${joinNumbers(a.dayHours)}時間、累計${joinNumbers(a.totalHours)}時間`,
          `${categoryLabel('weather')}：雪の首都に到着、夜に到着（夜間飛行）、雨の日の到着${joinNumbers(a.rainArrivals)}回`,
          `${categoryLabel('rank')}：初めてダイヤ、${joinNumbers(a.goldStreakWeeks)}週連続でゴールド以上`,
          `${categoryLabel('set')}：おそろいの組ごと（組の名前が称号。例：春そろい）、${achievementTitles('set', secretOpen, (id) => id.startsWith('sets-'))}`,
          `${categoryLabel('collection')}：${achievementTitles('collection', secretOpen)}${secretOpen ? '' : `、ほかに「${HIDDEN_NAME}」の実績`}`,
        ),
        list(
          '実績を達成すると、称号を1つ選べます。選んだ称号は、ホームのキャラ名の下に出ます。',
          '天気の実績は、天気が取れたハガキだけで数えます。',
          'おそろいの実績は、おそろい中のまま作業を終えた記録で数えます。この実績ができる前の記録は数えません。',
          'コレクションの実績は、ガチャで出たものも、かけらで交換したものも数えます。達成した日は、条件のうち最後の1つを手に入れた日です。ガチャ・交換で達成したときは、その結果に「実績達成！」と出ます。',
          secretOpen
            ? 'シークレットに関わる実績も、名前と条件が出ています。'
            : `「${HIDDEN_NAME}」の実績は、ひみつのものを1つ手に入れると、名前と条件がわかります。`,
        ),
      ],
    },
    {
      id: 'data',
      title: 'データとバックアップ',
      blocks: [
        list(
          '記録はこのスマホの中だけに保存されます。ブラウザのデータを消すと、記録も消えます。',
          '機種変更のときや念のために、設定の「データについて」からバックアップを書き出しておけます。読み込むと、いまのデータはすべてファイルの中身に置きかわります。作業中は書き出し・読み込みができません。',
          '天気のほかは、電波がないところでも使えます（天気は、つながっているときに取ります）。',
          'ブラウザのメニューから「ホーム画面に追加」すると、アプリのように開けます。',
        ),
      ],
    },
  ];
}
