import { resumeVault, VaultError } from '../vault';

const resetKey = 'life-manual:vault-reset';
const updateKey = 'life-manual:vault-update';
const deviceKey = 'device-key';
// Session access lives only in this running document, never in browser storage.
let sessionKey: CryptoKey | undefined;
export function rememberVaultKey(key?: CryptoKey) {
  sessionKey = key;
}

export function installVaultSession() {
  const clear = () => rememberVaultKey();
  window.addEventListener('pagehide', clear);
  watchVaultReset(clear);
}

export function watchVaultReset(lock: () => void) {
  const handle = (event: StorageEvent) => {
    if (event.key === resetKey || event.key === null) lock();
  };
  window.addEventListener('storage', handle);
  return () => window.removeEventListener('storage', handle);
}

// Notify other tabs without sharing keys, account metadata or plaintext.
export function watchVaultEdits(refresh: () => void) {
  const handle = (event: StorageEvent) => {
    if (event.key === updateKey) refresh();
  };
  const resume = () => {
    if (!document.hidden) refresh();
  };
  window.addEventListener('storage', handle);
  window.addEventListener('focus', resume);
  document.addEventListener('visibilitychange', resume);
  return () => {
    window.removeEventListener('storage', handle);
    window.removeEventListener('focus', resume);
    document.removeEventListener('visibilitychange', resume);
  };
}

export function watchVaultPresence(listener: (present: boolean) => void) {
  let version = 0;
  const check = () => {
    const request = ++version;
    void queryVault((store) => store.count('current'))
      .then((count) => {
        if (request === version) listener(count > 0);
      })
      .catch(() => {});
  };
  check();
  const stop = watchVaultReset(check);
  window.addEventListener(resetKey, check);
  return () => {
    version++;
    stop();
    window.removeEventListener(resetKey, check);
  };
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

export async function vaultStatus() {
  if (!(await queryVault((store) => store.count('current')))) return '创建密码本';
  if (await queryVault((store) => store.count(deviceKey))) return '本机免解锁';
  return sessionKey ? '已解锁' : '已锁定';
}

export async function readVaultSession(restoring: boolean) {
  const saved = await readVault();
  if (!saved || restoring) return { saved, automatic: false, vault: undefined };
  const local = await queryVault<CryptoKey | undefined>((store) => store.get(deviceKey));
  const key = local ?? sessionKey;
  const vault = key ? await resumeVault(saved, key) : undefined;
  if (vault && (await readVault()) !== saved) {
    throw new VaultError('密码本已在其他页面更改，请重试。');
  }
  return { saved, automatic: !!local, vault };
}

// Compare and write in one transaction so an old tab cannot revert a password change.
async function updateVault(
  previous: string | null,
  reset: boolean,
  update: (store: IDBObjectStore) => void,
) {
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
        try {
          update(store);
        } catch (error) {
          tx.abort();
          reject(error);
        }
      };
    });
    if (reset) {
      rememberVaultKey();
      window.dispatchEvent(new Event(resetKey));
    }
    try {
      localStorage.setItem(reset ? resetKey : updateKey, crypto.randomUUID());
    } catch {
      // The write has committed. Stale sessions still have to pass the transaction check.
    }
  } finally {
    db.close();
  }
}

export function writeVault(previous: string | null, next: string | null, reset = false) {
  const replacing = reset || next === null || previous === null;
  return updateVault(previous, replacing, (store) => {
    if (replacing) store.delete(deviceKey);
    if (next === null) store.delete('current');
    else store.put(next, 'current');
  });
}

// Only explicit opt-in stores the non-extractable CryptoKey. Backups read 'current' alone.
export async function setDeviceKey(saved: string, key: CryptoKey | null) {
  await updateVault(saved, true, (store) => {
    if (key) {
      if (key.extractable) throw new VaultError('无法在本机保存解锁密钥。');
      store.put(key, deviceKey);
    } else store.delete(deviceKey);
  });
}
