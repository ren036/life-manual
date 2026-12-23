import { PhotoTools } from '../components/PhotoTools';
import { PhotoGrid } from '../components/PhotoGrid';
import { PhotoPreview } from '../components/PhotoPreview';
import { useMediaQuery } from '@mantine/hooks';
import { Drawer } from '../components/BackLayers';
import { useGalleryDownloads } from '../galleryDownloads';
import { RecentSearches, useRecentSearches } from '../components/RecentSearches';
import { ActionIcon, Button, FileButton, TextInput } from '@mantine/core';
import {
  SlidersHorizontal,
  Camera,
  ArrowUp,
  ArrowUpRight,
  ImagePlus,
  Images,
  Heart,
  Shuffle,
  Search,
  X,
  ChevronDown,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PageHeading } from '../components/PageHeading';
import { AttachmentPreview } from '../components/AttachmentPreview';
import { PhotoSession, usePhotoGuides } from '../components/PhotoSession';
import {
  compositionPractice,
  inspiration,
  rotate,
  galleryTopics,
  photographs,
  searchPhotos,
  topicsFor,
} from '../photoGallery';
import { usePhotoFavorites } from '../hooks/usePhotoFavorites';
import { PhotoCache } from '../components/PhotoCache';
import { usePageState } from '../hooks/usePageState';
import { referenceCategory, scenes, type PhotoGuide, type Subject } from '../photoGuides';
import { insertDocument } from '../storage/database';
import { localDateKey } from '../dueDates';
import type { DocumentItem } from '../types';
import { optimizeAttachments } from '../imageCompression';
import { errorToast, toast } from '../toast';

const views = ['灵感库', '我的参考', '轮廓模板'] as const;
const emptyFilters = {
  scene: '',
  topic: '',
  practice: '',
  style: '',
  lighting: '',
  format: '',
  offline: false,
};
type Filters = typeof emptyFilters;
const formats = ['横幅', '竖幅', '方形'];
const pageSize = 32;
function frame(guide: PhotoGuide) {
  const { width, height } = guide.credit!;
  return width === height ? '方形' : width > height ? '横幅' : '竖幅';
}
function filterLibrary(photos: PhotoGuide[], filter: Filters, cached: Set<string>) {
  const { scene, topic, practice, style, lighting, format, offline } = filter;
  return photos.filter(
    (p) =>
      (!scene || scene === p.subject) &&
      (!topic || topic === p.label) &&
      (!practice || compositionPractice[practice]?.includes(p.label)) &&
      (!style || p.style === style) &&
      (!lighting || p.lighting === lighting) &&
      (!format || (p.credit && format === frame(p))) &&
      (!offline || cached.has(p.id)),
  );
}

export function PhotoPage({
  epoch,
  onSaved,
  onManage,
  onJournal,
}: {
  epoch: string | null;
  onSaved: (item: DocumentItem) => void;
  onManage: (id: string) => void;
  onJournal: (file: File) => void;
}) {
  const resetFile = useRef<() => void>(null);
  const history = useRecentSearches('photos');
  const guides = usePhotoGuides();
  const [view, setView] = usePageState<(typeof views)[number]>('photo:view', '灵感库');
  const [session, start] = useState<{
    id: string;
    live: boolean;
    sequence?: PhotoGuide[];
    practice?: boolean;
  }>();
  const [toolVersion, resetTools] = useState(0);
  const [saving, setSaving] = useState(false);
  const { likes, toggle, favorites } = usePhotoFavorites();
  const { online, cached } = useGalleryDownloads();
  const [filter, setFilter] = usePageState('photo:filters', emptyFilters);
  const [draft, setDraft] = useState<Filters>();
  const [offset, setOffset] = usePageState('photo:batch', 0);
  const [limit, setLimit] = usePageState('photo:limit', pageSize);
  const [query, setQuery] = usePageState('photo:text', '');
  const searching = !!query.trim();
  const personal = view === '我的参考';
  const templates = view === '轮廓模板';
  const library = view === '灵感库';
  const [expanded, setExpanded] = useState(false);
  const visibleCache = online ? undefined : cached;
  const pool = useMemo(
    () => (visibleCache ? inspiration.filter((p) => visibleCache.has(p.id)) : inspiration),
    [visibleCache],
  );
  const results = useMemo(() => searchPhotos(pool, query), [pool, query]);
  const others = useMemo(() => guides.filter((p) => !p.credit), [guides]);
  const imports = others.filter((p) => p.attachmentId);
  const personalList = [...imports, ...favorites.filter((p) => online || cached.has(p.id))];
  const filters = [
    filter.topic,
    filter.practice,
    filter.style,
    filter.lighting,
    filter.format,
    filter.offline ? '已下载' : '',
  ].filter(Boolean);
  const filtered = useMemo(() => filterLibrary(results, filter, cached), [results, filter, cached]);
  const extra = searching && !filter.scene && !filters.length ? searchPhotos(others, query) : [];
  const list = library
    ? [...rotate(filtered, offset), ...extra]
    : searchPhotos(personal ? personalList : others.filter((p) => !p.attachmentId), query);
  function reset() {
    setLimit(pageSize);
    setOffset(0);
  }
  function updateQuery(value: string) {
    setQuery(value);
    reset();
  }
  function chooseSubject(next: (typeof views)[number]) {
    setView(next);
    setExpanded(false);
    reset();
  }
  function apply(next: Filters) {
    setFilter(next);
    setDraft(undefined);
    reset();
  }
  const mobile = useMediaQuery('(max-width:760px)', undefined, { getInitialValueInEffect: false });
  const narrow = useMediaQuery('(max-width:1000px)', undefined, { getInitialValueInEffect: false });
  const columns = Array.from({ length: mobile ? 2 : narrow ? 3 : 4 }, () => ({
    height: 0,
    items: [] as PhotoGuide[],
  }));
  for (const item of list.slice(0, limit)) {
    const shortest = columns.reduce((a, b) => (a.height <= b.height ? a : b));
    shortest.items.push(item);
    shortest.height += (item.credit ? item.credit.height / item.credit.width : 4 / 3) + 0.42;
  }
  async function save(file: File) {
    if (!/^image\/(jpeg|png|webp|avif|heic|heif|gif)$/i.test(file.type))
      throw Error('图片格式不支持');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
    } finally {
      URL.revokeObjectURL(url);
    }
    const [photo] = await optimizeAttachments([file]);
    const attachment = { id: crypto.randomUUID(), name: photo.name, type: photo.type };
    const item: DocumentItem = {
      id: crypto.randomUUID(),
      title: file.name.replace(/\.[^.]+$/, '').slice(0, 80) || '参考照片',
      date: localDateKey(),
      category: referenceCategory,
      createdAt: Date.now(),
      description: '',
      important: false,
      attachments: [attachment],
    };
    await insertDocument(item, [{ ...attachment, file: photo }], epoch);
    onSaved(item);
    toast('已收藏到「资料 · 拍照参考」');
  }
  async function importImage(file: File | null) {
    if (!file || saving) return;
    setSaving(true);
    try {
      await save(file);
      updateQuery('');
      chooseSubject('我的参考');
    } catch {
      errorToast('无法收藏，请选择可显示的照片并检查本机空间。');
    } finally {
      setSaving(false);
    }
  }
  return (
    <div data-collection="camera" className="photo-page">
      <div className="book-cover" data-illustrated>
        <PageHeading
          title="摄影灵感库"
          description={scenes.length + ' 个场景 · ' + photographs.length + ' 张实拍'}
          action={
            <div className="library-heading-actions">
              <Button
                className="library-add"
                leftSection={<Camera size={18} />}
                onClick={() => start({ id: (list[0] ?? guides[0]).id, live: true })}
              >
                打开相机
              </Button>
            </div>
          }
        />
        <img className="book-art" alt="" src="/studio/camera.webp" />
      </div>
      <PhotoTools
        key={toolVersion}
        pool={pool}
        guides={guides}
        scene={library ? filter.scene : ''}
        studying={!!session}
        onOpen={(photo, sequence, practice) =>
          start({ id: photo.id, live: false, sequence, practice })
        }
      />
      <div className="library-controls">
        <TextInput
          className="library-search"
          aria-label="搜索拍照参考"
          placeholder={
            personal
              ? '搜索收藏和导入的参考图'
              : templates
                ? '搜索轮廓模板'
                : '搜索海边日落、雨天街道、咖啡馆…'
          }
          aria-description="用空格组合多个关键词，搜索照片名称、构图主题或摄影师"
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(event) => updateQuery(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Enter') {
              history.remember(query);
              event.currentTarget.blur();
            }
            if (event.key === 'Escape') updateQuery('');
          }}
          leftSection={<Search size={18} aria-hidden="true" />}
          rightSection={
            query ? (
              <ActionIcon
                variant="subtle"
                color="gray"
                aria-label="清除搜索"
                onClick={() => updateQuery('')}
              >
                <X size={17} />
              </ActionIcon>
            ) : null
          }
        />
      </div>
      {!searching && <RecentSearches history={history} onPick={updateQuery} />}
      <div className="photo-toolbar">
        <div className="library-tabs" role="group" aria-label="拍摄主题">
          {views.map((name) => (
            <button
              type="button"
              key={name}
              aria-pressed={name === view}
              onClick={() => chooseSubject(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="photo-buttons">
          {library && filtered.length > 1 && (
            <button
              type="button"
              className="photo-import"
              onClick={() => {
                const jump = Math.min(pageSize, Math.floor(filtered.length / 2));
                const delta = jump + Math.floor(Math.random() * (filtered.length - 2 * jump + 1));
                setOffset((offset + delta) % filtered.length);
                setLimit(pageSize);
              }}
            >
              <Shuffle size={16} />
              换一批
            </button>
          )}
          <FileButton
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif,image/gif"
            resetRef={resetFile}
            onChange={(file) => {
              resetFile.current?.();
              void importImage(file);
            }}
          >
            {(props) => (
              <button
                type="button"
                {...props}
                disabled={saving}
                className="photo-import"
                title="图片会存入资料中的拍照参考分类"
              >
                <ImagePlus size={18} />
                {saving ? '导入中…' : '导入'}
              </button>
            )}
          </FileButton>
        </div>
      </div>
      {library && (
        <>
          <div className="photo-topics" data-expanded={expanded || undefined}>
            <div className="topic-scroll" role="group" aria-label="拍摄场景">
              {['', ...scenes].map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={name === filter.scene}
                  onClick={(e) => {
                    apply({ ...filter, scene: name, topic: '', practice: '' });
                    if (!expanded)
                      e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' });
                  }}
                >
                  {name || '全部场景'}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="expand-topics"
              aria-label={expanded ? '收起场景' : '展开全部场景'}
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              <ChevronDown size={19} />
            </button>
          </div>
          {(filters.length > 0 || filter.scene) && (
            <div className="active-filters">
              {[filter.scene, ...filters].filter(Boolean).join(' · ')}{' '}
              <button type="button" onClick={() => apply(emptyFilters)}>
                清空筛选
              </button>
            </div>
          )}
        </>
      )}
      <div className="gallery-info">
        {library && (
          <button
            type="button"
            className="photo-cache"
            aria-label="筛选灵感"
            onClick={() => setDraft(filter)}
          >
            <SlidersHorizontal size={16} />
            筛选
          </button>
        )}
        <span role="status">
          {!online ? '离线 · ' : ''}
          {searching ? '找到 ' : templates ? 'AI 示例 · ' : personal ? '我的参考 · ' : ''}
          {list.length} 张
        </span>
        <PhotoCache />
      </div>
      {draft && (
        <FilterDrawer
          value={draft}
          change={setDraft}
          apply={apply}
          results={results}
          cached={cached}
        />
      )}
      {personal && (
        <p className="photo-explain">
          收藏 {favorites.length} 张 · 导入 {imports.length}{' '}
          张。收藏的实拍可通过「离线包」保存，导入照片随资料备份。
        </p>
      )}
      {list.length ? (
        <>
          <PhotoGrid columns={columns}>
            {(guide) => (
              <div className="gallery-tile" key={guide.id}>
                <button
                  type="button"
                  className="idea-card"
                  onClick={() => {
                    history.remember(query);
                    start({ id: guide.id, live: false });
                  }}
                  aria-label={'查看构图：' + guide.title}
                >
                  <span
                    className="dish-cover"
                    style={
                      guide.credit
                        ? { aspectRatio: guide.credit.width + '/' + guide.credit.height }
                        : { aspectRatio: '3 / 4' }
                    }
                  >
                    {guide.attachmentId ? (
                      <AttachmentPreview id={guide.attachmentId} enabled alt="" />
                    ) : (
                      <PhotoPreview photo={guide} />
                    )}
                  </span>
                  <span className="dish-name">
                    <span>{guide.title}</span>
                    <ArrowUpRight size={18} />
                  </span>
                  <span className="dish-meta">
                    {guide.credit ? guide.subject + ' · ' : !guide.attachmentId ? 'AI · ' : ''}
                    {guide.label}
                  </span>
                </button>
                {guide.credit && (
                  <button
                    type="button"
                    className="photo-heart"
                    aria-pressed={likes.has(guide.id)}
                    aria-label={(likes.has(guide.id) ? '取消收藏：' : '收藏：') + guide.title}
                    onClick={() => toggle(guide.id)}
                  >
                    <Heart size={19} fill={likes.has(guide.id) ? 'currentColor' : 'none'} />
                  </button>
                )}
              </div>
            )}
          </PhotoGrid>
          {list.length > limit && (
            <Button
              variant="light"
              className="more-scenes"
              onClick={() => setLimit(limit + pageSize)}
            >
              再看 {Math.min(pageSize, list.length - limit)} 张
            </Button>
          )}
        </>
      ) : personal && !searching && !favorites.length ? (
        <div className="empty-library collection-empty">
          <Images size={40} />
          <h2>收藏喜欢的构图</h2>
          <p>点实拍照片上的爱心，或点「导入」添加自己的照片。</p>
        </div>
      ) : (
        <div className="empty-library collection-empty">
          <Search size={36} />
          <h2>
            {!online || (library && filter.offline) ? '没有符合条件的离线照片' : '没有匹配的参考图'}
          </h2>
          <p>
            {!online
              ? '联网时下载场景包，断网后也可以查看。现在可以使用轮廓模板。'
              : library && filter.offline
                ? '打开「离线包」下载喜欢的场景，或清空筛选。'
                : '试试「海边日落」「咖啡馆」，或用空格组合「蛋糕 特写」。'}
          </p>
          <Button
            variant="light"
            onClick={() => {
              apply(emptyFilters);
              updateQuery('');
              chooseSubject(!online && !cached.size ? '轮廓模板' : '灵感库');
            }}
          >
            {!online && !cached.size ? '查看轮廓模板' : '查看全部灵感'}
          </Button>
        </div>
      )}
      <BackToTopics />
      {session && (
        <PhotoSession
          initial={session.id}
          searchResults={
            searching || personal || (filters.length > 0 && library) ? list : undefined
          }
          sequence={session.sequence}
          practice={session.practice}
          onJournal={(file) => {
            start(undefined);
            resetTools((n) => n + 1);
            onJournal(file);
          }}
          startLive={session.live}
          onClose={() => start(undefined)}
          onSave={save}
          onManage={onManage}
        />
      )}
    </div>
  );
}

function BackToTopics() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const update = () => setVisible(window.scrollY > window.innerHeight);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  if (!visible) return null;
  return (
    <button
      type="button"
      className="gallery-top"
      aria-label="回到图库顶部"
      onClick={() => window.scrollTo(0, 0)}
    >
      <ArrowUp size={20} />
    </button>
  );
}
const styles = [...new Set(photographs.map((p) => p.style!))];
const lighting = [...new Set(photographs.map((p) => p.lighting!))];
function FilterDrawer({
  value,
  change,
  apply,
  results,
  cached,
}: {
  value: Filters;
  change: (value?: Filters) => void;
  apply: (value: Filters) => void;
  results: PhotoGuide[];
  cached: Set<string>;
}) {
  const count = filterLibrary(results, value, cached).length;
  function options(
    key: 'practice' | 'style' | 'lighting' | 'format' | 'topic',
    name: string,
    items: string[],
  ) {
    return (
      <div>
        <strong>{name}</strong>
        <div className="topic-scroll" role="group" aria-label={name}>
          {['', ...items].map((item) => (
            <button
              type="button"
              key={item}
              aria-pressed={value[key] === item}
              onClick={() =>
                change({ ...value, ...(key === 'practice' ? { topic: '' } : {}), [key]: item })
              }
            >
              {item || '不限'}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <Drawer
      opened
      position="bottom"
      size="min(82dvh, 750px)"
      title="筛选灵感"
      onClose={() => change()}
      closeButtonProps={{ 'aria-label': '关闭筛选' }}
    >
      <div className="scene-filters">
        <select
          aria-label="选择场景"
          value={value.scene}
          onChange={(e) => change({ ...value, scene: e.target.value, topic: '', practice: '' })}
        >
          <option value="">全部场景</option>
          {scenes.map((scene) => (
            <option key={scene}>{scene}</option>
          ))}
        </select>
        {options('style', '色彩风格', styles)}
        {options('lighting', '光影', lighting)}
        {options('format', '画幅', formats)}
        {options(
          'practice',
          '构图练习',
          Object.keys(compositionPractice).filter(
            (key) =>
              !value.scene ||
              compositionPractice[key].some((label) =>
                topicsFor(value.scene as Subject).includes(label),
              ),
          ),
        )}
        <label>
          <input
            type="checkbox"
            checked={value.offline}
            onChange={(e) => change({ ...value, offline: e.target.checked })}
          />{' '}
          仅看已下载
        </label>
        {options(
          'topic',
          '拍摄主题',
          (value.scene ? topicsFor(value.scene as Subject) : galleryTopics).filter(
            (t) => !value.practice || compositionPractice[value.practice]?.includes(t),
          ),
        )}
        <div className="scene-apply">
          <Button variant="light" onClick={() => change(emptyFilters)}>
            重置
          </Button>
          <Button disabled={!count} onClick={() => apply(value)}>
            查看 {count} 张实拍
          </Button>
        </div>
      </div>
    </Drawer>
  );
}
