import { ActionIcon, Loader } from '@mantine/core';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { usePageState } from '../hooks/usePageState';

const assets = import.meta.env.DEV ? '/node_modules/pdfjs-dist/' : '/pdf/';
export function PdfReader({ url, id }: { url: string; id: string }) {
  const [doc, setDoc] = useState<PDFDocumentProxy>();
  const [saved, setPage] = usePageState('pdf:' + id, 1);
  const page = Math.min(doc?.numPages ?? 1, Math.max(1, saved));
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let disposed = false;
    let destroy: (() => void) | undefined;
    async function open() {
      const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs');
      if (disposed) return;
      pdf.GlobalWorkerOptions.workerSrc = worker;
      const loading = pdf.getDocument({
        url,
        cMapUrl: assets + 'cmaps/',
        cMapPacked: true,
        standardFontDataUrl: assets + 'standard_fonts/',
        wasmUrl: assets + 'wasm/',
      });
      destroy = () => void loading.destroy();
      const next = await loading.promise;
      if (!disposed) setDoc(next);
    }
    void open().catch((err) => {
      if (!disposed) {
        setBusy(false);
        setError(
          err?.name === 'PasswordException'
            ? '这份 PDF 需要密码，请下载后打开。'
            : '无法预览这份 PDF，请下载原文件。',
        );
      }
    });
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(panel.current!);
    return () => {
      disposed = true;
      observer.disconnect();
      destroy?.();
    };
  }, [url]);

  useEffect(() => {
    if (!doc || !width) return;
    const root = panel.current!;
    const canvas = document.createElement('canvas');
    let canceled = false;
    let task: RenderTask | undefined;
    setBusy(true);
    setError('');
    async function draw(pdf: PDFDocumentProxy) {
      const sheet = await pdf.getPage(page);
      if (canceled) return;
      const dimensions = sheet.getViewport({ scale: 1 });
      const cssWidth = Math.min(1040, width) * zoom;
      const scale = cssWidth / dimensions.width;
      // Keep a single page in memory and cap the backing canvas on high-DPI phones.
      const renderScale = Math.min(
        scale * (window.devicePixelRatio || 1),
        Math.sqrt(8000000 / (dimensions.width * dimensions.height)),
        8192 / Math.max(dimensions.width, dimensions.height),
      );
      const viewport = sheet.getViewport({ scale: renderScale });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.style.width = cssWidth + 'px';
      canvas.setAttribute('aria-label', 'PDF 第 ' + page + ' 页');
      task = sheet.render({ canvas, viewport });
      try {
        await task.promise;
        if (!canceled) {
          root.replaceChildren(canvas);
          root.scrollTo(0, 0);
          setBusy(false);
        }
      } finally {
        sheet.cleanup();
      }
    }
    void draw(doc).catch(() => {
      if (!canceled) {
        setError('本页无法显示，可尝试翻页或下载原文件。');
        setBusy(false);
      }
    });
    return () => {
      canceled = true;
      task?.cancel();
      canvas.remove();
    };
  }, [doc, page, width, zoom]);

  useEffect(() => {
    if (!doc) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setPage(Math.max(1, page - 1));
      if (e.key === 'ArrowRight') setPage(Math.min(doc.numPages, page + 1));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [doc, page, setPage]);
  return (
    <>
      <section className="pdf-stage">
        <div ref={panel} className="pdf-paper" />
        {busy && (
          <div className="reader-message" role="status">
            <Loader size="sm" />
            正在载入 PDF…
          </div>
        )}
        {error && (
          <div className="reader-message" role="alert">
            {error}
          </div>
        )}
      </section>
      {doc && (
        <footer>
          <ActionIcon
            variant="subtle"
            aria-label="上一页"
            size={42}
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft />
          </ActionIcon>
          <span role="status">
            {page} / {doc.numPages}
          </span>
          <ActionIcon
            variant="subtle"
            aria-label="下一页"
            size={42}
            disabled={page === doc.numPages}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight />
          </ActionIcon>
          <ActionIcon
            variant="subtle"
            aria-label="缩小"
            size={42}
            disabled={zoom <= 1}
            onClick={() => setZoom(zoom - 0.5)}
          >
            <ZoomOut />
          </ActionIcon>
          <ActionIcon
            variant="subtle"
            aria-label="放大"
            size={42}
            disabled={zoom >= 3}
            onClick={() => setZoom(zoom + 0.5)}
          >
            <ZoomIn />
          </ActionIcon>
        </footer>
      )}
    </>
  );
}
