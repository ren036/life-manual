import type { LifeManualBackup, BackupFile } from './backupPlan';
export type Progress = (completed: number, total: number) => void;
export type SourceFile = Omit<BackupFile, 'data'> & { blob: Blob };

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// Multiples of three bytes prevent padding inside a concatenated base64 value.
const rawBlock = 768 * 1024;
const encodedBlock = (rawBlock / 3) * 4;

export async function encodeFile(blob: Blob, consume: (data: string) => void) {
  for (let offset = 0; offset < blob.size; offset += rawBlock) {
    consume(await blobToBase64(blob.slice(offset, offset + rawBlock)));
  }
}

// Keep the attachment array last so photos can be written in blocks without one huge JS string.
export async function backupBlob(
  header: Omit<LifeManualBackup, 'attachments'>,
  files: SourceFile[],
  progress?: Progress,
) {
  const parts: BlobPart[] = [JSON.stringify(header).slice(0, -1), ',"attachments":['];
  for (const [index, { blob, ...info }] of files.entries()) {
    if (index) parts.push(',');
    parts.push(JSON.stringify(info).slice(0, -1), ',"data":"');
    await encodeFile(blob, (data) => parts.push(new Blob([data])));
    parts.push('"}');
    progress?.(index + 1, files.length);
  }
  parts.push(']}');
  return new Blob(parts, { type: 'application/json' });
}

export async function decodeFiles(files: BackupFile[], progress?: Progress) {
  const result: Array<{ id: string; value: File }> = [];
  let last = performance.now();
  for (const [index, file] of files.entries()) {
    const parts: Blob[] = [];
    for (let offset = 0; offset < file.data.length; offset += encodedBlock) {
      const binary = atob(file.data.slice(offset, offset + encodedBlock));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      parts.push(new Blob([bytes]));
      if (performance.now() - last >= 18) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        last = performance.now();
      }
    }
    result.push({ id: file.id, value: new File(parts, file.name || '附件', { type: file.type }) });
    progress?.(index + 1, files.length);
  }
  return result;
}
