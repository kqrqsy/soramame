import { GAME_CONFIG } from '../../config/gameConfig';
import { fitWithin } from '../../lib/character';

/** 画像を読み取る（createImageBitmap が使えないブラウザでは、img 要素で読む） */
async function decodeImage(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

/**
 * 端末から読み込んだ画像を、長いほうの辺が上限（gameConfig の character.imageMaxPx）以下のPNGにする（SPEC §9.3）。
 * 透明な部分はそのまま残る。大きな写真をそのまま保存して、端末の容量を使いすぎないようにするため。
 * 画像として読めないファイルなら失敗する（呼ぶ側でお知らせを出す）。
 */
export async function shrinkImage(file: Blob, maxPx: number = GAME_CONFIG.character.imageMaxPx): Promise<Blob> {
  const image = await decodeImage(file);
  try {
    const { width, height } = fitWithin(image.width, image.height, maxPx);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('画像を描けませんでした');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image.source, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('画像を作れませんでした'))), 'image/png');
    });
  } finally {
    image.release();
  }
}
