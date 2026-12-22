import { useRef, useContext, useEffect, useMemo, useState } from 'react';
import { Button, FileButton } from '@mantine/core';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  FlipHorizontal2,
  Grid3X3,
  Heart,
  Maximize2,
  Minimize2,
  Scan,
  Smartphone,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import { Modal } from './BackLayers';
import { PhotoPreview } from './PhotoPreview';
import { PhotoOutline } from './PhotoOutline';
import { useGalleryDownloads } from '../galleryDownloads';
import { scenes, presets, referenceGuides, type PhotoGuide } from '../photoGuides';
import { photographs, topicsFor } from '../photoGallery';
import { usePhotoFavorites } from '../hooks/usePhotoFavorites';
import { getAttachmentUrl } from '../storage/database';
import { usePhotoCamera } from '../hooks/usePhotoCamera';
import { PhotoDocuments } from './PhotoDocuments';
export function usePhotoGuides() {
  const docs = useContext(PhotoDocuments);
  const { online, cached } = useGalleryDownloads();
  const available = online ? undefined : cached;
  return useMemo(
    () => [
      ...presets,
      ...(available ? photographs.filter((p) => available.has(p.id)) : photographs),
      ...referenceGuides(docs),
    ],
    [docs, available],
  );
}

function usePhotoUrl(attachmentId?: string, file?: File) {
  const [resource, setResource] = useState<{ key: string | File; src?: string }>();
  const key = file ?? attachmentId;
  useEffect(() => {
    if (!key) return;
    let disposed = false;
    let url: string | undefined;
    const load = async () => {
      try {
        url = typeof key === 'string' ? await getAttachmentUrl(key) : URL.createObjectURL(key);
      } catch {
        url = undefined;
      }
      if (disposed) {
        if (url) URL.revokeObjectURL(url);
      } else setResource({ key, src: url });
    };
    void load();
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [key]);
  return key && resource?.key === key ? resource.src : undefined;
}

interface Props {
  initial: string;
  searchResults?: PhotoGuide[];
  startLive?: boolean;
  onClose: () => void;
  onSave?: (photo: File) => Promise<void>;
  onUse?: (photo: File) => void;
  onManage?: (id: string) => void;
}

export function PhotoSession({
  initial,
  searchResults,
  startLive = false,
  onClose,
  onSave,
  onManage,
  onUse,
}: Props) {
  const guides = usePhotoGuides();
  const { likes, toggle, favorites: allFavorites } = usePhotoFavorites();
  const available = useMemo(() => new Set(guides.map((p) => p.id)), [guides]);
  const favorites = allFavorites.filter((p) => available.has(p.id));
  const representatives = useMemo(
    () =>
      new Map(
        guides
          .filter((p) => p.credit)
          .reverse()
          .map((p) => [p.label, p]),
      ),
    [guides],
  );
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [id, setId] = useState(initial);
  const [live, setLive] = useState(startLive);
  const [shot, setShot] = useState<File>();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [error, setError] = useState('');
  const [outline, setOutline] = useState(false);
  const [enlarged, setEnlarged] = useState(false);
  const index = Math.max(
    0,
    guides.findIndex((item) => item.id === id),
  );
  const guide = guides[index];
  // Keep the order of the opened search even when a favorite is removed mid-preview.
  const [initialResults] = useState(searchResults);
  const inSearch = initialResults?.some((item) => item.id === guide.id);
  const related = useMemo(() => {
    if (inSearch && initialResults && guide.credit)
      return initialResults.filter((p) => p.credit && available.has(p.id));
    const ids = inSearch && initialResults ? new Set(initialResults.map((p) => p.id)) : undefined;
    return guides.filter(
      (item) =>
        (!ids || ids.has(item.id)) &&
        (guide.credit
          ? item.credit && item.label === guide.label
          : !item.credit && item.subject === guide.subject),
    );
  }, [guides, available, guide, inSearch, initialResults]);
  const position = related.findIndex((item) => item.id === guide.id);
  const thumbnailCount = Math.min(5, related.length);
  const reference = usePhotoUrl(guide.attachmentId);
  const source = guide.source ?? reference;
  const preview = usePhotoUrl(undefined, shot);
  function change(delta: number) {
    setId(related[(position + delta + related.length) % related.length].id);
  }
  function close() {
    if (enlarged) {
      setEnlarged(false);
      return;
    }
    if (saving) return;
    if (shot && !saved && !downloaded && !window.confirm('这张照片还没保存，放弃它并退出吗？'))
      return;
    onClose();
  }
  async function save() {
    if (!shot || !onSave || saving) return;
    setSaving(true);
    try {
      await onSave(shot);
      setSaved(true);
    } catch {
      setError('收藏失败，请下载照片并检查本机空间。');
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal
      opened
      fullScreen
      withCloseButton={false}
      onClose={() => {
        if (live && !shot) setLive(false);
        else close();
      }}
      padding={0}
      zIndex={310}
      radius={0}
      aria-label="拍照助手"
      classNames={{ content: 'photo-modal' }}
    >
      <div className="photo-session" data-live={live || undefined}>
        <header>
          {live && !shot ? (
            <button type="button" onClick={() => setLive(false)} aria-label="返回拍摄指导">
              <ArrowLeft />
            </button>
          ) : (
            <span />
          )}
          <strong>
            {shot ? '查看成片' : live ? '实时取景' : enlarged ? '实拍大图' : '拍摄指导'}
          </strong>
          <button
            type="button"
            aria-label={enlarged ? '关闭大图' : '关闭拍照助手'}
            onClick={close}
            disabled={saving}
          >
            <X />
          </button>
        </header>
        {!shot && (
          <div className="photo-choose">
            <button
              type="button"
              disabled={related.length < 2}
              aria-label="上一个构图"
              onClick={() => change(-1)}
            >
              <ChevronLeft size={20} />
            </button>
            <select
              value={guide.id}
              onChange={(e) => {
                setEnlarged(false);
                setId(e.target.value.replace(/^favorite:/, ''));
              }}
              aria-label="选择构图"
            >
              {favorites.length > 0 && (
                <optgroup label="我的收藏">
                  {favorites.map((photo) => (
                    <option key={photo.id} value={'favorite:' + photo.id}>
                      {photo.title}
                    </option>
                  ))}
                </optgroup>
              )}
              {([...scenes, '我的参考'] as const).map((subject) => {
                const plain = guides.filter((item) => !item.credit && item.subject === subject);
                const topics = topicsFor(subject).filter((t) => representatives.has(t));
                if (!plain.length && !topics.length) return null;
                return (
                  <optgroup key={subject} label={subject}>
                    {plain.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                    {topics.map((topic) => {
                      const item =
                        guide.credit && topic === guide.label ? guide : representatives.get(topic)!;
                      return (
                        <option key={topic} value={item.id}>
                          {topic === guide.label ? guide.title : topic + ' · 实拍'}
                        </option>
                      );
                    })}
                  </optgroup>
                );
              })}
            </select>
            <button
              type="button"
              disabled={related.length < 2}
              aria-label="下一个构图"
              onClick={() => change(1)}
            >
              <ChevronRight size={20} />
            </button>
          </div>
        )}
        {shot ? (
          <div className="photo-result">
            <img src={preview} alt="拍摄结果" />
            {error && <p role="alert">{error}</p>}
            <div>
              <Button
                variant="default"
                disabled={saving}
                onClick={() => {
                  if (
                    !saved &&
                    !downloaded &&
                    !window.confirm('这张照片还没保存，确定放弃并重拍吗？')
                  )
                    return;
                  setShot(undefined);
                  setSaved(false);
                  setDownloaded(false);
                  setError('');
                }}
              >
                重拍
              </Button>
              {onUse ? (
                <Button onClick={() => onUse(shot)}>使用照片</Button>
              ) : (
                <>
                  <Button
                    component="a"
                    variant="light"
                    href={preview}
                    download={shot.name}
                    leftSection={<Download size={17} />}
                    onClick={() => setDownloaded(true)}
                  >
                    下载照片
                  </Button>
                  <Button
                    loading={saving}
                    disabled={saved}
                    onClick={save}
                    leftSection={<Bookmark size={17} />}
                  >
                    {saved ? '已保存' : '存入参考'}
                  </Button>
                </>
              )}
            </div>
            {!onUse && <small>「存入参考」会将照片保存到本机的「资料 · 拍照参考」。</small>}
          </div>
        ) : live ? (
          <Viewfinder
            guide={guide}
            source={source}
            onShot={setShot}
            onStudy={() => setLive(false)}
          />
        ) : (
          <div
            className="photo-study"
            data-gallery={!!guide.credit || undefined}
            data-enlarged={enlarged || undefined}
          >
            <div
              className="study-frame"
              onTouchStart={(event) => {
                const pt = event.touches[0];
                // Leave system edge navigation and two-finger zoom to WebKit.
                touch.current =
                  event.touches.length === 1 &&
                  pt.clientX > 28 &&
                  pt.clientX < window.innerWidth - 28
                    ? { x: pt.clientX, y: pt.clientY }
                    : null;
              }}
              onTouchCancel={() => {
                touch.current = null;
              }}
              onTouchEnd={(event) => {
                const from = touch.current;
                touch.current = null;
                if (!from || event.touches.length || !event.changedTouches.length) return;
                const pt = event.changedTouches[0];
                const dx = pt.clientX - from.x;
                if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(pt.clientY - from.y) * 1.5)
                  change(dx < 0 ? 1 : -1);
              }}
            >
              {source ? (
                <img
                  src={source}
                  data-personal={guide.credit || guide.attachmentId ? true : undefined}
                  alt={guide.title}
                />
              ) : (
                <span>暂时无法显示参考图</span>
              )}
              {guide.credit && (
                <button
                  type="button"
                  className="expand-photo"
                  aria-label={enlarged ? '缩小参考图' : '放大参考图'}
                  onClick={() => setEnlarged(!enlarged)}
                >
                  {enlarged ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
                </button>
              )}
              {outline && <PhotoOutline id={guide.id} />}
              {guide.source && !guide.credit && (
                <button type="button" aria-pressed={outline} onClick={() => setOutline(!outline)}>
                  <Scan size={17} />
                  {outline ? '隐藏轮廓' : '查看轮廓'}
                </button>
              )}
            </div>
            <div className="study-tips">
              {guide.credit && (
                <div className="study-related">
                  <div>
                    <strong>
                      {inSearch ? '实拍结果' : guide.label} · {position + 1} / {related.length}
                    </strong>
                    <button
                      type="button"
                      aria-pressed={likes.has(guide.id)}
                      onClick={() => toggle(guide.id)}
                    >
                      <Heart size={18} fill={likes.has(guide.id) ? 'currentColor' : 'none'} />
                      {likes.has(guide.id) ? '已收藏' : '收藏'}
                    </button>
                  </div>
                  {thumbnailCount > 1 && (
                    <div
                      className="similar-shots"
                      aria-label={inSearch ? '实拍搜索结果' : '更多同类实拍'}
                    >
                      {Array.from({ length: thumbnailCount }, (_, i) => {
                        const delta = thumbnailCount === related.length ? i - position : i - 2;
                        const photo = related[(position + delta + related.length) % related.length];
                        return (
                          <button
                            key={delta}
                            type="button"
                            aria-label={'同类实拍：' + photo.title}
                            aria-pressed={delta === 0}
                            onClick={() => change(delta)}
                          >
                            <PhotoPreview photo={photo} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <a
                    href={'https://www.shopify.com/stock-photos/photos/' + guide.credit.slug}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    摄影 {guide.credit.author} · Burst ↗
                  </a>
                </div>
              )}

              {(
                [
                  [Smartphone, '站位', guide.position],
                  [Scan, '构图', guide.composition],
                  [Sun, '用光', guide.light],
                ] as const
              ).map(([Icon, title, text]) => (
                <div className="study-tip" key={String(title)}>
                  <Icon size={20} />
                  <div>
                    <strong>{title}</strong>
                    <p>{text}</p>
                  </div>
                </div>
              ))}
              {guide.documentId && onManage && (
                <Button variant="subtle" onClick={() => onManage(guide.documentId!)}>
                  在资料中管理
                </Button>
              )}
            </div>
            <div className="study-action">
              <Button fullWidth leftSection={<Camera size={19} />} onClick={() => setLive(true)}>
                照着拍
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function Viewfinder({
  guide,
  source,
  onShot,
  onStudy,
}: {
  guide: PhotoGuide;
  source?: string;
  onShot: (file: File) => void;
  onStudy: () => void;
}) {
  const resetCapture = useRef<() => void>(null);
  const camera = usePhotoCamera();
  const [grid, setGrid] = useState(true);
  const [outline, setOutline] = useState(true);
  const [timer, setTimer] = useState(false);
  const [seconds, count] = useState(0);
  const [busy, setBusy] = useState(false);
  const [alpha, setAlpha] = useState(25);
  const [error, setError] = useState('');
  const ready = camera.status === 'ready';
  async function capture() {
    if (busy || !ready) return;
    setBusy(true);
    setError('');
    try {
      onShot(await camera.capture());
    } catch {
      setError('未能拍摄，请等画面稳定后重试。');
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!seconds) return;
    if (!ready) {
      count(0);
      return;
    }
    const timeout = window.setTimeout(() => {
      count(seconds - 1);
      if (seconds === 1) void capture();
    }, 1000);
    return () => clearTimeout(timeout);
  }, [seconds, ready]);
  return (
    <div className="viewfinder">
      <div className="camera-frame">
        <video
          ref={camera.video}
          muted
          autoPlay
          playsInline
          style={{ transform: camera.mirrored ? 'scaleX(-1)' : undefined }}
        />
        {ready ? (
          <>
            {source && (
              <img
                src={source}
                style={{ opacity: alpha / 100 }}
                alt=""
                data-personal={guide.credit || guide.attachmentId ? true : undefined}
                className="photo-ghost"
              />
            )}
            {grid && <div className="photo-thirds" />}
            {outline && <PhotoOutline id={guide.id} />}
            {!!seconds && (
              <strong role="status" className="countdown">
                {seconds}
              </strong>
            )}
          </>
        ) : (
          <div className="camera-status" role="status">
            {camera.status === 'error' ? (
              <>
                <Camera size={30} />
                <p>{camera.message}</p>
                <Button variant="white" color="dark" onClick={camera.restart}>
                  重新开启
                </Button>
                <FileButton
                  accept="image/*"
                  resetRef={resetCapture}
                  capture="environment"
                  onChange={(file) => {
                    resetCapture.current?.();
                    if (file) onShot(file);
                  }}
                >
                  {(props) => (
                    <Button {...props} type="button">
                      系统相机
                    </Button>
                  )}
                </FileButton>
                <button type="button" onClick={onStudy}>
                  查看拍摄指导
                </button>
              </>
            ) : (
              '正在开启相机…'
            )}
          </div>
        )}
      </div>
      {ready && (
        <div className="camera-options">
          <p role="status">
            {error ||
              camera.message ||
              (!source ? '未能读取参考图，仍可使用相机。' : guide.composition)}
          </p>
          <div className="overlay-settings">
            <button type="button" aria-pressed={grid} onClick={() => setGrid(!grid)}>
              <Grid3X3 size={16} />
              网格
            </button>
            {guide.source && !guide.credit && (
              <button type="button" aria-pressed={outline} onClick={() => setOutline(!outline)}>
                <Scan size={16} />
                轮廓
              </button>
            )}
            <label>
              参考图
              <input
                type="range"
                min="0"
                max="100"
                aria-label="参考图透明度"
                value={alpha}
                onChange={(e) => setAlpha(+e.target.value)}
              />
              {alpha}%
            </label>
          </div>
          <div className="camera-buttons">
            <button
              type="button"
              aria-pressed={timer}
              disabled={!!seconds || busy}
              onClick={() => setTimer(!timer)}
            >
              <Timer size={21} />3 秒
            </button>
            <button
              type="button"
              className="shutter"
              disabled={busy}
              aria-label={seconds ? '取消倒计时' : '拍摄照片'}
              onClick={() => (seconds ? count(0) : timer ? count(3) : void capture())}
            />
            <button
              type="button"
              disabled={!!seconds || busy}
              onClick={camera.flip}
              aria-label="切换镜头"
            >
              <FlipHorizontal2 size={22} />
              翻转
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
