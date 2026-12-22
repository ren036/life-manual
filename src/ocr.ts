import type { Worker } from 'tesseract.js';
import { joinChineseWords } from './recognizedText';
import { getAttachmentBlob } from './storage/database';
import type { DraftAttachment } from './types';

export interface RecognizedPage {
  name: string;
  text: string;
  failed?: boolean;
}

export async function recognizeImages(
  images: DraftAttachment[],
  signal: AbortSignal,
  progress: (index: number, percent: number) => void,
): Promise<RecognizedPage[]> {
  const { createWorker, OEM } = await import('tesseract.js');
  if (signal.aborted) return [];
  let index = 0;
  // Language initialization failures may be reported only through errorHandler.
  const worker = await new Promise<Worker>((resolve, reject) => {
    createWorker('chi_sim', OEM.LSTM_ONLY, {
      workerPath: '/ocr/worker.min.js',
      corePath: '/ocr/core',
      langPath: '/ocr/lang',
      logger: (message) => {
        if (!signal.aborted && message.status === 'recognizing text')
          progress(index, Math.round(message.progress * 100));
      },
      errorHandler: reject,
    }).then(resolve, reject);
  });
  const pages: RecognizedPage[] = [];
  let stop!: () => void;
  const stopped = new Promise<null>((resolve) => {
    stop = () => resolve(null);
  });
  signal.addEventListener('abort', stop);
  try {
    for (const image of images) {
      if (signal.aborted) break;
      progress(index, 0);
      try {
        const blob = image.file ?? (await getAttachmentBlob(image.id));
        if (!blob) throw new Error('missing photo');
        if (signal.aborted) break;
        const result = await Promise.race([worker.recognize(blob), stopped]);
        if (!result) break;
        const text = joinChineseWords(result.data.text)
          .replace(/[ \t]+\n/g, '\n')
          .replace(/\n{2,}/g, '\n')
          .trim();
        pages.push({ name: image.name, text });
      } catch {
        pages.push({ name: image.name, text: '', failed: true });
      }
      index++;
    }
    return pages;
  } finally {
    signal.removeEventListener('abort', stop);
    await worker.terminate();
  }
}
