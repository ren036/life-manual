import { ActionIcon, Button, Loader } from '@mantine/core';
import { ChevronLeft, ChevronRight, Download, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  createContext,
  useContext,
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
} from 'react';
import { Modal } from './BackLayers';
import { isPdf } from '../attachments';
import type { Attachment } from '../types';
import { getAttachmentBlob } from '../storage/database';
import { errorToast, toast } from '../toast';
import { PdfReader } from './PdfReader';
import './AttachmentViewer.css';

const Viewing = createContext(false);
export function useViewing() {
  return useContext(Viewing);
}
const OpenAttachment = createContext<(file: Attachment) => void>(() => {});
export function useOpenAttachment() {
  return useContext(OpenAttachment);
}

export function AttachmentGallery({
  photos,
  children,
}: {
  photos: Attachment[];
  children: ReactNode;
}) {
  const [file, setFile] = useState<Attachment>();
  const index = photos.findIndex((photo) => photo.id === file?.id);
  const slide =
    index >= 0 && photos.length > 1
      ? (offset: number) => setFile(photos[(index + offset + photos.length) % photos.length])
      : undefined;
  async function open(item: Attachment) {
    if (isPdf(item) || item.type.startsWith('image/')) {
      setFile(item);
      return;
    }
    try {
      const blob = await getAttachmentBlob(item.id);
      if (!blob) throw new Error();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = item.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      toast('已发起下载');
    } catch {
      errorToast('附件无法读取，请检查本机记录或备份。');
    }
  }
  return (
    <OpenAttachment.Provider value={open}>
      <Viewing.Provider value={!!file}>{children}</Viewing.Provider>
      {file && (
        <Modal
          opened
          fullScreen
          withCloseButton={false}
          onClose={() => setFile(undefined)}
          padding={0}
          radius={0}
          zIndex={450}
          aria-label={isPdf(file) ? 'PDF 阅读器' : '照片预览'}
        >
          <Viewer
            key={file.id}
            file={file}
            counter={slide ? index + 1 + ' / ' + photos.length : ''}
            slide={slide}
            close={() => setFile(undefined)}
          />
        </Modal>
      )}
    </OpenAttachment.Provider>
  );
}

type Slide = (offset: number) => void;
function Viewer({
  file,
  slide,
  counter,
  close,
}: {
  file: Attachment;
  slide?: Slide;
  counter: string;
  close: () => void;
}) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const pdf = isPdf(file);
  useLayoutEffect(() => {
    if (pdf) return;
    const handle = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.stopImmediatePropagation();
        slide?.(e.key === 'ArrowLeft' ? -1 : 1);
      }
    };
    window.addEventListener('keydown', handle, true);
    return () => window.removeEventListener('keydown', handle, true);
  }, [slide, pdf]);

  useEffect(() => {
    let active = true;
    let current = '';
    void getAttachmentBlob(file.id)
      .then((blob) => {
        if (!active) return;
        if (!blob) throw new Error();
        current = URL.createObjectURL(pdf ? blob.slice(0, blob.size, 'application/pdf') : blob);
        setUrl(current);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (current) URL.revokeObjectURL(current);
    };
  }, [file.id, pdf]);
  return (
    <div className="attachment-reader" data-photo={!pdf || undefined}>
      <header>
        <ActionIcon
          aria-label="关闭预览"
          variant="transparent"
          size={44}
          color="pine"
          onClick={close}
        >
          <X />
        </ActionIcon>
        <span title={file.name}>{file.name}</span>
        {counter && <small role="status">{counter}</small>}
        {url && (
          <a href={url} download={file.name} aria-label={pdf ? '下载原文件' : '下载已保存版本'}>
            <Download size={20} />
          </a>
        )}
      </header>
      {failed ? (
        <div className="reader-message" role="alert">
          本机找不到这份附件，请检查备份。
        </div>
      ) : !url ? (
        <div className="reader-message">
          <Loader aria-label="正在读取" />
        </div>
      ) : pdf ? (
        <PdfReader url={url} id={file.id} />
      ) : (
        <Picture url={url} name={file.name} slide={slide} />
      )}
    </div>
  );
}

type Point = { x: number; y: number };
type View = Point & { scale: number };
const origin: View = { x: 0, y: 0, scale: 1 };
function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function middle(a: Point, b: Point) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function Picture({ url, name, slide }: { url: string; name: string; slide?: Slide }) {
  const [view, setView] = useState(origin);
  const [failed, setFailed] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const points = useRef(new Map<number, Point>()).current;
  const gesture = useRef({ start: { x: 0, y: 0 }, view: origin, distance: 0 });
  const lastTap = useRef({ time: 0, at: { x: 0, y: 0 } });
  function change(scale: number, center: Point = { x: 0, y: 0 }, base = view, from = center) {
    scale = Math.min(5, Math.max(1, scale));
    const { clientWidth: w, clientHeight: h } = frame.current!;
    const image = frame.current!.querySelector('img');
    const iw = image?.naturalWidth || w;
    const ih = image?.naturalHeight || h;
    const fit = Math.min(w / iw, h / ih);
    const limit = (x: number, range: number) => Math.max(-range, Math.min(range, x));
    setView({
      scale,
      x: limit(
        center.x + ((base.x - from.x) * scale) / base.scale,
        Math.max(0, (iw * fit * scale - w) / 2),
      ),
      y: limit(
        center.y + ((base.y - from.y) * scale) / base.scale,
        Math.max(0, (ih * fit * scale - h) / 2),
      ),
    });
  }
  function coordinates(event: PointerEvent) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: event.clientX - rect.left - rect.width / 2,
      y: event.clientY - rect.top - rect.height / 2,
    };
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (points.size >= 2 || e.button !== 0) return;
    if (
      !points.size &&
      view.scale === 1 &&
      e.pointerType === 'touch' &&
      (e.clientX < 28 || e.clientX > window.innerWidth - 28)
    )
      return;
    e.currentTarget.setPointerCapture(e.pointerId);
    points.set(e.pointerId, coordinates(e));
    const [a, b] = points.values();
    gesture.current = {
      view,
      start: b ? middle(a, b) : a,
      distance: b ? Math.max(1, distance(a, b)) : 0,
    };
  }
  function move(e: PointerEvent) {
    if (!points.has(e.pointerId)) return;
    points.set(e.pointerId, coordinates(e));
    const [a, b] = points.values();
    const base = gesture.current;
    if (b)
      change(
        (base.view.scale * distance(a, b)) / base.distance,
        middle(a, b),
        base.view,
        base.start,
      );
    else if (!base.distance && base.view.scale > 1)
      change(base.view.scale, a, base.view, base.start);
  }
  function end(e: PointerEvent) {
    if (!points.delete(e.pointerId)) return;
    const { start, view: base, distance: pinch } = gesture.current;
    if (pinch || points.size) return;
    const p = coordinates(e);
    const dx = p.x - start.x;
    if (base.scale === 1 && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(p.y - start.y) * 1.4)
      slide?.(dx < 0 ? 1 : -1);
    else if (distance(start, p) < 10) {
      const now = Date.now();
      if (now - lastTap.current.time < 350 && distance(lastTap.current.at, p) < 36) {
        change(view.scale === 1 ? 2.5 : 1, p);
        lastTap.current.time = 0;
      } else lastTap.current = { time: now, at: p };
    }
  }
  return (
    <>
      <div
        className="reader-picture"
        ref={frame}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={() => points.clear()}
      >
        {failed ? (
          <p role="alert">这张图片无法预览，请下载已保存版本。</p>
        ) : (
          <img
            alt={name}
            src={url}
            onError={() => setFailed(true)}
            draggable={false}
            style={{
              transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.scale + ')',
            }}
          />
        )}
      </div>
      <footer>
        {slide && (
          <ActionIcon
            size={44}
            variant="transparent"
            color="inherit"
            aria-label="上一张"
            onClick={() => slide(-1)}
          >
            <ChevronLeft />
          </ActionIcon>
        )}
        <ActionIcon
          size={44}
          variant="transparent"
          color="inherit"
          disabled={view.scale <= 1}
          aria-label="缩小"
          onClick={() => change(view.scale / 1.5)}
        >
          <ZoomOut />
        </ActionIcon>
        <Button
          variant="subtle"
          color="gray.2"
          aria-label="重置缩放"
          onClick={() => setView(origin)}
        >
          {Math.round(view.scale * 100)}%
        </Button>
        <ActionIcon
          size={44}
          variant="transparent"
          color="inherit"
          disabled={view.scale >= 5}
          aria-label="放大"
          onClick={() => change(view.scale * 1.5)}
        >
          <ZoomIn />
        </ActionIcon>
        {slide && (
          <ActionIcon
            size={44}
            variant="transparent"
            color="inherit"
            aria-label="下一张"
            onClick={() => slide(1)}
          >
            <ChevronRight />
          </ActionIcon>
        )}
      </footer>
    </>
  );
}
