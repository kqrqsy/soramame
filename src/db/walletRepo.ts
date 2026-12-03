/**
 * 豆とかけら（財布）の読み書き（SPEC §19 wallet）
 */
import { db, WALLET_KEY } from './db';

export interface Wallet {
  beans: number;
  fragments: number;
}

/** 財布の中身。まだ保存していなければ、豆もかけらも0 */
export async function loadWallet(): Promise<Wallet> {
  const row = await db.wallet.get(WALLET_KEY);
  return { beans: row?.beans ?? 0, fragments: row?.fragments ?? 0 };
}

export async function saveWallet(wallet: Wallet): Promise<void> {
  await db.wallet.put({ key: WALLET_KEY, beans: wallet.beans, fragments: wallet.fragments });
}
