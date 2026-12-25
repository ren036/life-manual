export const categories = [
  '网站与应用',
  '银行与支付',
  'Wi-Fi 密码',
  '门锁与设备',
  '邮箱账号',
  '其他',
];
export interface Entry {
  id: string;
  category: string;
  name: string;
  account: string;
  password: string;
  url: string;
  notes: string;
  // Explicit matches and exclusions belong inside the encrypted payload.
  bookmarkLinks?: { id: string; host: string; linked: boolean }[];
}
export interface Vault {
  entries: Entry[];
  key: CryptoKey;
  salt: string;
}

const format = 'life-manual-vault-v1';
export function isVaultBackup(value: unknown) {
  return (
    typeof value === 'object' && value !== null && 'format' in value && value.format === format
  );
}

export async function readVaultBackup(file: File) {
  if (file.size > maxBackupBytes)
    throw new VaultError(
      '文件超过密码本备份大小上限。手册全量备份请到「设置与数据 → 从备份恢复」导入。',
    );
  const json = await file.text();
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new VaultError('无法读取文件，请选择密码本导出的 JSON 文件。');
  }
  if (!isVaultBackup(data)) {
    if (typeof data === 'object' && data !== null && 'recipes' in data && 'documents' in data)
      throw new VaultError('这是手册备份，请到「设置与数据 → 从备份恢复」导入。');
    throw new VaultError('请选择从密码本单独导出的加密备份。');
  }
  return json;
}
const encoder = new TextEncoder();
const additionalData = encoder.encode(format);
export const maxBackupBytes = 8 * 1024 * 1024;

export class VaultError extends Error {}

function encode(bytes: Uint8Array) {
  let result = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    result += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(result);
}
function decode(value: string) {
  const bytes = Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  if (encode(bytes) !== value) throw new Error();
  return bytes;
}

// The v1 format fixes the derivation parameters. Never take a work factor from a file.
async function derive(master: string, salt: Uint8Array) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(master), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function createVault(master: string, entries: Entry[] = []): Promise<Vault> {
  if (Array.from(master.trim()).length < 4) throw new VaultError('主密码至少需要 4 个字符。');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { key: await derive(master, salt), salt: encode(salt), entries };
}

export async function sealVault({ key, salt, entries }: Vault) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData },
    key,
    encoder.encode(JSON.stringify(entries)),
  );
  const json = JSON.stringify({
    format,
    salt,
    iv: encode(iv),
    data: encode(new Uint8Array(ciphertext)),
  });
  if (json.length > maxBackupBytes) throw new VaultError('密码本超过 8 MB，请减少记录或缩短备注。');
  return json;
}

function validEntries(entries: unknown): entries is Entry[] {
  return (
    Array.isArray(entries) &&
    entries.every(
      (e) =>
        e &&
        ['id', 'category', 'name', 'account', 'password', 'url', 'notes'].every(
          (k) => typeof e[k] === 'string',
        ) &&
        e.id &&
        categories.includes(e.category) &&
        (e.bookmarkLinks === undefined ||
          (Array.isArray(e.bookmarkLinks) &&
            e.bookmarkLinks.every(
              (link: NonNullable<Entry['bookmarkLinks']>[number]) =>
                link &&
                typeof link.id === 'string' &&
                link.id &&
                typeof link.host === 'string' &&
                link.host &&
                typeof link.linked === 'boolean',
            ))) &&
        e.name.trim() &&
        e.password,
    ) &&
    new Set(entries.map((e) => e.id)).size === entries.length
  );
}

function unpack(json: string) {
  if (typeof json !== 'string' || json.length > maxBackupBytes) throw new Error();
  const file = JSON.parse(json);
  if (file.format !== format || Object.keys(file).length !== 4) throw new Error();
  const salt = decode(file.salt);
  const iv = decode(file.iv);
  const data = decode(file.data);
  if (salt.length !== 16 || iv.length !== 12 || data.length < 16) throw new Error();
  return { salt, iv, data };
}

// Detect accidental damage without asking for the master password or opening the vault.
// Authentication still takes place with AES-GCM when the user unlocks it.
export async function vaultChecksum(json: string) {
  try {
    unpack(json);
  } catch {
    throw new VaultError('密码本密文格式无效');
  }
  if (!crypto.subtle) throw new VaultError('验证密码本备份需要 HTTPS 或本机 localhost');
  return encode(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(json))));
}

async function decryptEntries(file: ReturnType<typeof unpack>, key: CryptoKey): Promise<Vault> {
  const { salt, iv, data } = file;
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData }, key, data);
  const entries: unknown = JSON.parse(new TextDecoder().decode(plain));
  if (!validEntries(entries)) throw new Error();
  return { key, salt: encode(salt), entries };
}

export async function resumeVault(json: string, key: CryptoKey): Promise<Vault | undefined> {
  try {
    return await decryptEntries(unpack(json), key);
  } catch {
    // An outdated or unavailable key falls back to the regular password prompt.
    return undefined;
  }
}

export async function unlockVault(json: string, master: string): Promise<Vault> {
  try {
    const file = unpack(json);
    return await decryptEntries(file, await derive(master, file.salt));
  } catch {
    throw new VaultError('主密码不正确，或密码本文件无效。');
  }
}

export function generatePassword() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@';
  while (true) {
    const bytes = crypto.getRandomValues(new Uint8Array(20));
    const password = Array.from(bytes, (byte) => alphabet[byte & 63]).join('');
    if (
      /[a-z]/.test(password) &&
      /[A-Z]/.test(password) &&
      /\d/.test(password) &&
      /[!@]/.test(password)
    )
      return password;
  }
}
