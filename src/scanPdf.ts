import type { DraftAttachment } from './types';
import { getAttachmentFiles } from './storage/database';

type Page = { jpeg: Blob; width: number; height: number };

// PDF 1.4 with a single JPEG XObject per page. Keep binary image data as Blobs,
// counting byte offsets for the cross-reference table without copying to base64.
export function makePdf(pages: Page[]) {
  if (!pages.length) throw new Error('请至少选择一页');
  const parts: BlobPart[] = [];
  const offsets: number[] = [];
  let bytes = 0;
  function append(data: string | Blob) {
    const part = typeof data === 'string' ? new Blob([data]) : data;
    parts.push(part);
    bytes += part.size;
  }
  function object(body: string, stream?: Blob) {
    offsets.push(bytes);
    append(offsets.length + ' 0 obj\n<< ' + body);
    if (stream) {
      append(' /Length ' + stream.size + ' >>\nstream\n');
      append(stream);
      append('\nendstream');
    } else append(' >>');
    append('\nendobj\n');
  }
  append('%PDF-1.4\n%âãÏÓ\n');
  object('/Type /Catalog /Pages 2 0 R');
  object(
    '/Type /Pages /Count ' +
      pages.length +
      ' /Kids [' +
      pages.map((_, i) => 3 + i * 3 + ' 0 R').join(' ') +
      ']',
  );
  for (const { jpeg, width, height } of pages) {
    const [w, h] = width > height ? [842, 595] : [595, 842];
    const scale = Math.min(w / width, h / height);
    const dx = width * scale,
      dy = height * scale;
    const matrix = [dx, 0, 0, dy, (w - dx) / 2, (h - dy) / 2].map((v) => v.toFixed(3)).join(' ');
    const id = offsets.length + 1;
    object(
      '/Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
        w +
        ' ' +
        h +
        '] /Resources << /XObject << /Im ' +
        (id + 1) +
        ' 0 R >> >> /Contents ' +
        (id + 2) +
        ' 0 R',
    );
    object(
      '/Type /XObject /Subtype /Image /Width ' +
        width +
        ' /Height ' +
        height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',
      jpeg,
    );
    object('', new Blob(['q ' + matrix + ' cm /Im Do Q']));
  }
  const xref = bytes;
  const size = offsets.length + 1;
  append('xref\n0 ' + size + '\n0000000000 65535 f \n');
  for (const offset of offsets) append(String(offset).padStart(10, '0') + ' 00000 n \n');
  append('trailer\n<< /Size ' + size + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(parts, { type: 'application/pdf' });
}

async function renderPage(file: File): Promise<Page> {
  const image = new Image();
  const canvas = document.createElement('canvas');
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 2000 / Math.max(image.naturalWidth, image.naturalHeight));
    const width = (canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)));
    const height = (canvas.height = Math.max(1, Math.round(image.naturalHeight * scale)));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error();
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    const jpeg = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.88),
    );
    if (!jpeg || jpeg.type !== 'image/jpeg') throw new Error();
    return { jpeg, width, height };
  } finally {
    URL.revokeObjectURL(url);
    image.removeAttribute('src');
    canvas.width = canvas.height = 0;
  }
}

export async function scanPdf(
  files: DraftAttachment[],
  title: string,
  progress: (n: number) => void,
) {
  const pages: Page[] = [];
  for (const item of files) {
    progress(pages.length + 1);
    try {
      const file = item.file ?? (await getAttachmentFiles([item]))[0]?.file;
      if (!file) throw new Error();
      pages.push(await renderPage(file));
    } catch {
      throw new Error('第 ' + (pages.length + 1) + ' 页无法读取，请换一张图片或取消勾选该页。');
    }
  }
  const name =
    title
      .trim()
      .replace(/[\\/:*?"<>|]/g, '-')
      .replace(/\.pdf$/i, '') || '扫描件';
  return new File([makePdf(pages)], name + '.pdf', { type: 'application/pdf' });
}
