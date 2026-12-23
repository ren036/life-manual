import { ShotComparison } from './ShotComparison';
import { usePhotoPlan, useRecentPhotos } from '../hooks/usePhotoPlan';
import { exercises } from '../photoPractice';
import { useRef, useContext, useEffect, useMemo, useState } from 'react';
import { Button, FileButton } from '@mantine/core';
import {
  ArrowLeft,
  ListPlus,
  Check,
  NotebookPen,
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
import { AttachmentPreview } from './AttachmentPreview';
import { PhotoPreview } from './PhotoPreview';
import { PhotoOutline } from './PhotoOutline';
import { useGalleryDownloads } from '../galleryDownloads';
import {
  scenes,
  presets,
  referenceGuides,
  type PhotoGuide,
  photoRatios,
  type PhotoRatio,
} from '../photoGuides';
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
  sequence?: PhotoGuide[];
  practice?: boolean;
  onJournal?: (file: File) => void;
  startLive?: boolean;
  onClose: () => void;
  onSave?: (photo: File) => Promise<void>;
  onUse?: (photo: File) => void;
  onManage?: (id: string) => void;
}

export function PhotoSession({
  initial,
  searchResults,
  sequence,
  practice,
  onJournal,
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
  const [shotGuide, setShotGuide] = useState<PhotoGuide>();
  const { items, togglePlan, setDone } = usePhotoPlan();
  const { remember } = useRecentPhotos();
  const settings = useRef<CameraSettings>({
    ratio: '3:4',
    grid: '三分',
    timer: 0,
    alpha: 25,
    overlay: '叠图',
    outline: true,
  });
  const [sourceError, setSourceError] = useState('');
  useEffect(() => setSourceError(''), [id]);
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
  const guide = shotGuide ?? guides[index];
  const planItem = items.find((item) => item.id === guide.id);
  useEffect(() => {
    if (!shot) remember(guide.id);
  }, [guide.id]);
  // Keep the order of the opened search even when a favorite is removed mid-preview.
  const [initialResults] = useState(searchResults);
  const inSequence = sequence?.some((item) => item.id === guide.id);
  const inSearch = !sequence && initialResults?.some((item) => item.id === guide.id);
  const related = useMemo(() => {
    if (inSequence && sequence) return sequence.filter((photo) => available.has(photo.id));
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
  }, [guides, available, guide, inSearch, initialResults, inSequence, sequence]);
  const position = related.findIndex((item) => item.id === guide.id);
  const thumbnailCount = Math.min(5, related.length);
  const reference = usePhotoUrl(guide.attachmentId);
  const source = sourceError === guide.id ? undefined : (guide.source ?? reference);
  const exercise = practice && inSequence ? exercises[position] : undefined;
  const preview = usePhotoUrl(undefined, shot);
  function change(delta: number) {
    if (related.length < 2) return;
    setId(related[(position + delta + related.length) % related.length].id);
  }
  function resetShot() {
    setShot(undefined);
    setShotGuide(undefined);
    setSaved(false);
    setDownloaded(false);
    setError('');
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
      if (planItem) setDone(guide.id, true);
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
            <ShotComparison src={preview} reference={source} />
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
                  resetShot();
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
                    disabled={!preview}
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
            {(onJournal || planItem) && (
              <div className="shot-more">
                {inSequence &&
                  position >= 0 &&
                  position + 1 < related.length &&
                  (saved || downloaded) && (
                    <Button
                      variant="light"
                      disabled={saving}
                      onClick={() => {
                        change(1);
                        resetShot();
                        setLive(false);
                      }}
                    >
                      下一张
                    </Button>
                  )}
                {onJournal && (
                  <Button
                    disabled={saving}
                    variant="white"
                    color="dark"
                    leftSection={<NotebookPen size={16} />}
                    onClick={() => onJournal(shot)}
                  >
                    写随记
                  </Button>
                )}
                {planItem && (
                  <Button
                    disabled={saving}
                    variant="light"
                    leftSection={<Check size={17} />}
                    onClick={() => setDone(guide.id, !planItem.done)}
                  >
                    {planItem.done ? '已拍 · 撤销' : '标记已拍'}
                  </Button>
                )}
              </div>
            )}
            {!onUse && <small>「存入参考」会将照片保存到本机的「资料 · 拍照参考」。</small>}
          </div>
        ) : live ? (
          <Viewfinder
            guide={guide}
            source={source}
            onShot={(file) => {
              setShotGuide(guide);
              setShot(file);
            }}
            initialSettings={settings.current}
            onSettings={(next) => {
              settings.current = next;
            }}
            focus={exercise?.field}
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
                  onError={() => setSourceError(guide.id)}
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
                      {exercise
                        ? exercise.label
                        : inSequence
                          ? guide.label
                          : inSearch
                            ? '实拍结果'
                            : guide.label}{' '}
                      · {position + 1} / {related.length}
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
                            {photo.attachmentId ? (
                              <AttachmentPreview id={photo.attachmentId} enabled alt="" />
                            ) : (
                              <PhotoPreview photo={photo} />
                            )}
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
                <div
                  className="study-tip"
                  data-focus={(exercise && guide[exercise.field] === text) || undefined}
                  key={String(title)}
                >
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
              <Button
                variant="light"
                aria-pressed={!!planItem}
                aria-label={planItem ? '移出想拍清单' : '加入想拍清单'}
                leftSection={planItem ? <Check size={17} /> : <ListPlus size={17} />}
                onClick={() => togglePlan(guide.id)}
              >
                {planItem ? '已加入' : '想拍'}
              </Button>
              <Button leftSection={<Camera size={19} />} onClick={() => setLive(true)}>
                照着拍
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

const grids = ['三分', '中线', '对角', '无'] as const;
const overlays = ['叠图', '小窗', '隐藏'] as const;
const ratios = Object.keys(photoRatios) as PhotoRatio[];
type CameraSettings = {
  ratio: PhotoRatio;
  grid: (typeof grids)[number];
  timer: 0 | 3 | 10;
  alpha: number;
  overlay: (typeof overlays)[number];
  outline: boolean;
};

function Viewfinder({
  guide,
  source,
  onShot,
  onStudy,
  initialSettings,
  onSettings,
  focus,
}: {
  initialSettings: CameraSettings;
  onSettings: (settings: CameraSettings) => void;
  focus?: (typeof exercises)[number]['field'];
  guide: PhotoGuide;
  source?: string;
  onShot: (file: File) => void;
  onStudy: () => void;
}) {
  const resetCapture = useRef<() => void>(null);
  const camera = usePhotoCamera();
  // Opacity changes only need to redraw the viewfinder, not the whole photo library.
  const [settings, setSettings] = useState(initialSettings);
  const { grid, outline, timer, alpha, ratio, overlay } = settings;
  const update = (changes: Partial<CameraSettings>) => {
    const next = { ...settings, ...changes };
    setSettings(next);
    onSettings(next);
  };
  const [hint, setHint] = useState<(typeof exercises)[number]['field']>(focus ?? 'composition');
  const [imageFailed, setImageFailed] = useState(false);
  const hasImage = source && !imageFailed;
  const hasOutline = !!guide.source && !guide.credit && ratio === '3:4';
  const current = exercises.findIndex((item) => item.field === hint);
  const shooting = useRef(false);
  const [seconds, count] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    count(0);
    setHint(focus ?? 'composition');
    setImageFailed(false);
  }, [guide.id, focus]);
  const [error, setError] = useState('');
  const ready = camera.status === 'ready';
  async function capture() {
    if (shooting.current || !ready) return;
    shooting.current = true;
    setBusy(true);
    setError('');
    try {
      onShot(await camera.capture(ratio));
    } catch {
      shooting.current = false;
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
      <div
        className="camera-frame"
        style={
          ready
            ? ({
                aspectRatio: String(photoRatios[ratio]),
                '--camera-ratio': photoRatios[ratio],
              } as React.CSSProperties)
            : undefined
        }
      >
        <video
          ref={camera.video}
          muted
          autoPlay
          playsInline
          style={{ transform: camera.mirrored ? 'scaleX(-1)' : undefined }}
        />
        {ready ? (
          <>
            {source && !imageFailed && overlay !== '隐藏' && (
              <img
                src={source}
                onError={() => setImageFailed(true)}
                data-mini={overlay === '小窗' || undefined}
                style={{ opacity: overlay === '小窗' ? 1 : alpha / 100 }}
                alt=""
                data-personal={guide.credit || guide.attachmentId ? true : undefined}
                className="photo-ghost"
              />
            )}
            {grid !== '无' && <div className="photo-thirds" data-grid={grid} />}
            {outline && hasOutline && <PhotoOutline id={guide.id} />}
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
              (!hasImage ? '未能读取参考图，仍可使用相机。' : guide[hint])}
          </p>
          <div className="camera-switches">
            <button
              type="button"
              disabled={!!seconds || busy}
              aria-label={'切换画幅，当前 ' + ratio}
              onClick={() => update({ ratio: ratios[(ratios.indexOf(ratio) + 1) % ratios.length] })}
            >
              {ratio}
            </button>
            <button
              type="button"
              aria-label={'切换网格，当前' + grid}
              onClick={() => update({ grid: grids[(grids.indexOf(grid) + 1) % grids.length] })}
            >
              <Grid3X3 size={15} />
              {grid}
            </button>
            <button
              type="button"
              aria-label={'切换拍摄提示，当前' + exercises[current].label}
              onClick={() => setHint(exercises[(current + 1) % exercises.length].field)}
            >
              {['机位', '构图', '用光'][current]}
            </button>
            <button
              type="button"
              aria-label={'切换参考图，当前' + overlay}
              disabled={!hasImage}
              onClick={() =>
                update({ overlay: overlays[(overlays.indexOf(overlay) + 1) % overlays.length] })
              }
            >
              {overlay}
            </button>
          </div>
          <div className="overlay-settings">
            {hasOutline && (
              <button
                type="button"
                aria-pressed={outline}
                onClick={() => update({ outline: !outline })}
              >
                <Scan size={16} />
                轮廓
              </button>
            )}
            {overlay === '叠图' && hasImage ? (
              <label>
                参考图
                <input
                  type="range"
                  min="0"
                  max="100"
                  aria-label="参考图透明度"
                  value={alpha}
                  onChange={(e) => update({ alpha: +e.target.value })}
                />
                {alpha}%
              </label>
            ) : (
              <small>
                {overlay === '小窗' ? '轻点「小窗」可隐藏参考图' : '网格与提示不会出现在成片中'}
              </small>
            )}
          </div>
          <div className="camera-buttons">
            <button
              type="button"
              aria-pressed={!!timer}
              aria-label={'切换倒计时，当前' + (timer ? timer + '秒' : '关闭')}
              disabled={!!seconds || busy}
              onClick={() => update({ timer: timer === 0 ? 3 : timer === 3 ? 10 : 0 })}
            >
              <Timer size={21} />
              {timer ? timer + ' 秒' : '定时'}
            </button>
            <button
              type="button"
              className="shutter"
              disabled={busy}
              aria-label={seconds ? '取消倒计时' : '拍摄照片'}
              onClick={() => (seconds ? count(0) : timer ? count(timer) : void capture())}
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
