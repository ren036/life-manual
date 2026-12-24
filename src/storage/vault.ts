import { VaultError } from '../vault';

const resetKey = 'life-manual:vault-reset';
export function watchVaultReset(lock: () => void) {
  const handle = (event: StorageEvent) => {
    if (event.key === resetKey || event.key === null) lock();
  };
  window.addEventListener('storage', handle);
  return () => window.removeEventListener('storage', handle);
}

// The handbook backup can copy ciphertext. Clearing handbook data leaves this database intact.
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('life-manual-vault', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('vault');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function queryVault<T>(query: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = query(db.transaction('vault').objectStore('vault'));
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  } finally {
    db.close();
  }
}

export async function readVault(): Promise<string | null> {
  return (await queryVault((store) => store.get('current'))) ?? null;
}

export async function hasVault() {
  return (await queryVault((store) => store.count('current'))) > 0;
}

// Compare and write in one transaction so an old tab cannot revert a password change.
export async function writeVault(previous: string | null, next: string | null, reset = false) {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite');
      const store = tx.objectStore('vault');
      const request = store.get('current');
      tx.oncomplete = () => resolve();
      tx.onabort = () =>
        reject(tx.error ?? new VaultError('密码本已在其他页面更改，请重新上锁后再打开。'));
      request.onsuccess = () => {
        if ((request.result ?? null) !== previous) {
          tx.abort();
          return;
        }
        if (next === null) store.delete('current');
        else store.put(next, 'current');
      };
    });
    if (reset || next === null || previous === null) {
      try {
        localStorage.setItem(resetKey, crypto.randomUUID());
      } catch {
        // The write has committed. Stale sessions still have to pass the transaction check.
      }
    }
  } finally {
    db.close();
  }
}
