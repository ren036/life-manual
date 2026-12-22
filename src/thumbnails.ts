import { getAttachmentBlob } from './storage/database';

// Cache only derived images. Never replace a source attachment or include previews in backups.
type Job = { result: Promise<Blob | undefined>; consumers: Set<AbortSignal> };
const cache = new Map<string, Job>();
const waiting: Array<() => void> = [];
let running = 0;
const size = 480;

async function makeThumbnail(id: string, consumers: Set<AbortSignal>) {
  if (running >= 2) await new Promise<void>((resume) => waiting.push(resume));
  running++;
  try {
    if (!consumers.size) return;
    const source = await getAttachmentBlob(id);
    if (!source || !consumers.size) return;
    const bitmap = await createImageBitmap(source);
    const canvas = document.createElement('canvas');
    try {
      if (!consumers.size) return;
      if (Math.max(bitmap.width, bitmap.height) <= size) return source;
      const scale = size / Math.max(bitmap.width, bitmap.height);
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    } finally {
      bitmap.close();
    }
    return await new Promise<Blob | undefined>((resolve) =>
      canvas.toBlob((blob) => resolve(blob ?? undefined), 'image/webp', 0.82),
    );
  } finally {
    running--;
    waiting.shift()?.();
  }
}

export function thumbnail(id: string, signal: AbortSignal) {
  let job = cache.get(id);
  if (job) cache.delete(id);
  else {
    const consumers = new Set([signal]);
    const result = makeThumbnail(id, consumers).catch(() => undefined);
    job = { result, consumers };
    void result.then((blob) => {
      if (!blob && cache.get(id)?.result === result) cache.delete(id);
    });
  }
  const { consumers, result } = job;
  consumers.add(signal);
  signal.addEventListener('abort', () => consumers.delete(signal), { once: true });
  cache.set(id, job);
  if (cache.size > 96) cache.delete(cache.keys().next().value!);
  return result;
}

export function clearThumbnails() {
  cache.clear();
}
