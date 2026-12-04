/**
 * キャラの絵（フェーズ8。SPEC §9）を、画面のどこからでも使えるようにする。
 * 登録したキャラの画像は端末の中（IndexedDB）にあり、CharacterProvider がアプリ全体で1回だけ読み込んで、
 * 画面に出せるURLにしておく（ハガキがたくさん並んでも、何度も読み込まないように）。
 */
import { createContext, useContext } from 'react';
import beanFlyingUrl from '../assets/bean-flying.svg';
import cafeRestingUrl from '../assets/cafe-resting.svg';
import { characterImage, type CharacterImageKind, type CharacterImages } from '../lib/character';

/** 画面に出すキャラ1人分 */
export interface CharacterArt {
  /** 登録したキャラの番号。仮キャラは null */
  id: number | null;
  name: string;
  /** 画像のURL。登録していない画像は null（characterArtUrl で飛行中の画像を代わりに使う） */
  urls: CharacterImages<string>;
  /** 登録した時刻。仮キャラは null */
  registeredAt: number | null;
  /** 解放したか（仮キャラは最初から使える） */
  unlocked: boolean;
}

/** 仮キャラ「そらまめ」（羽の生えたコーヒー豆。このアプリのオリジナルで、東方Projectとは関係ない。SPEC §9.3） */
export const ORIGINAL_CHARACTER: CharacterArt = {
  id: null,
  name: 'そらまめ',
  urls: {
    flying: beanFlyingUrl,
    resting: cafeRestingUrl,
    arrival: beanFlyingUrl,
    icon: `${import.meta.env.BASE_URL}icon.svg`,
  },
  registeredAt: null,
  unlocked: true,
};

export interface CharactersValue {
  /** 登録したキャラ（登録した順）。読み込み中は undefined */
  registered: CharacterArt[] | undefined;
  /** 使っているキャラ（仮キャラのときは ORIGINAL_CHARACTER） */
  current: CharacterArt;
  /** これまでに解放した人数（解放の費用を決める。キャラを削除しても減らない） */
  unlockCount: number | undefined;
  /** 読み込み終わったか（終わるまでは current が仮キャラになっている） */
  loaded: boolean;
}

export const CharactersContext = createContext<CharactersValue>({
  registered: undefined,
  current: ORIGINAL_CHARACTER,
  unlockCount: undefined,
  loaded: false,
});

/** 登録したキャラと、使っているキャラ */
export function useCharacters(): CharactersValue {
  return useContext(CharactersContext);
}

/** 使っているキャラ */
export function useCurrentCharacter(): CharacterArt {
  return useContext(CharactersContext).current;
}

/**
 * 番号のキャラ（ハガキに残したキャラなど）。null・見つからない（削除した）・まだ読み込み中のときは仮キャラ。
 */
export function useCharacterArt(id: number | null | undefined): CharacterArt {
  const { registered } = useContext(CharactersContext);
  if (id === null || id === undefined) return ORIGINAL_CHARACTER;
  return registered?.find((art) => art.id === id) ?? ORIGINAL_CHARACTER;
}

/** その場面で出す画像のURL。登録していなければ、飛行中の画像を代わりに使う */
export function characterArtUrl(art: CharacterArt, kind: CharacterImageKind): string {
  return characterImage(art.urls, kind);
}
