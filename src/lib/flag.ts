/**
 * 国旗（SPEC §14.1）：国コード（ISO 3166-1 の2文字）から、国旗の絵文字を作る。
 * 国旗の絵文字は、国コードの2文字を「地域指示記号」という文字に置きかえて並べたもの（Unicode の決まり）。
 * 絵は端末（iPhone・Android）の絵文字のものなので、画像のファイルも出典も要らない。
 * パソコン（Windows）など国旗の絵文字がない端末では、2文字のアルファベットで出る。
 */

/** 地域指示記号の A（U+1F1E6）と、英字の A の差 */
const REGIONAL_INDICATOR_OFFSET = 0x1f1e6 - 'A'.charCodeAt(0);

/** 国コードから国旗の絵文字を作る。2文字の英字でなければ空の文字 */
export function flagEmoji(countryCode: string): string {
  const code = countryCode.toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return '';
  return String.fromCodePoint(...[...code].map((c) => c.charCodeAt(0) + REGIONAL_INDICATOR_OFFSET));
}
