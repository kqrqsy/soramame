import { useLiveQuery } from 'dexie-react-hooks';
import { loadWallet, type Wallet } from '../db/walletRepo';

/** 持っている豆とかけら（保存が変わると自動で読み直す）。読み込み中は undefined */
export function useWallet(): Wallet | undefined {
  return useLiveQuery(() => loadWallet(), []);
}
