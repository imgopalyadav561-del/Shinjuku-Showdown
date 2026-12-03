/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SlicedFrame } from './spriteDetector';

const DB_NAME = 'Shinjuku1v3DB';
const STORE_NAME = 'assets';
const VERSION = 7;

export interface StoredAssets {
  parallaxLayers: { name: string; dataUrl: string }[];
  strips: {
    intro: string | null;
    stand: string | null;
    walk: string | null;
    jump: string | null;
    dash: string | null;
    guard: string | null;
    combo1: string | null;
    combo2: string | null;
    combo3: string | null;
  };
  slicedFrames: {
    intro: SlicedFrame[];
    stand: SlicedFrame[];
    walk: SlicedFrame[];
    jump: SlicedFrame[];
    dash: SlicedFrame[];
    guard: SlicedFrame[];
    combo1: SlicedFrame[];
    combo2: SlicedFrame[];
    combo3: SlicedFrame[];
  };
  sukunaStrip: string | null;
  sukunaFrames: SlicedFrame[];
  sukunaIntroStrip: string | null;
  sukunaIntroFrames: SlicedFrame[];
  sukunaVoice: string | null;
  voices: {
    dash5th: string | null;
    infinityFirst: string | null;
    kick3rd: string | null;
  };
}

export function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (db.objectStoreNames.contains(STORE_NAME)) {
        db.deleteObjectStore(STORE_NAME);
      }
      db.createObjectStore(STORE_NAME);
    };
  });
}

export async function saveAssetsToDB(assets: StoredAssets): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.put(assets, 'currentAssets');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function loadAssetsFromDB(): Promise<StoredAssets | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get('currentAssets');
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}

export async function clearAssetsDB(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.delete('currentAssets');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
