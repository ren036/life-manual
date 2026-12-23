import { useMemo, useState } from 'react';
import { Button, NativeSelect } from '@mantine/core';
import {
  BookOpen,
  Check,
  History,
  ListChecks,
  Shuffle,
  X,
  ImageOff,
  Plus,
  CloudDownload,
} from 'lucide-react';
import { usePhotoPlan, useRecentPhotos } from '../hooks/usePhotoPlan';
import { practiceTips, practiceSet, exercises } from '../photoPractice';
import { scenes, presets, type Scene, type PhotoGuide } from '../photoGuides';
import { photographs } from '../photoGallery';
import { useGalleryDownloads, transfer, pauseDownload } from '../galleryDownloads';
import { PhotoPreview } from './PhotoPreview';
import { AttachmentPreview } from './AttachmentPreview';
import { Drawer } from './BackLayers';
import { formatBytes } from '../storage/usage';

const tools = ['新手跟拍', '想拍清单', '最近看过'] as const;
type Panel = (typeof tools)[number];
const icons = [BookOpen, ListChecks, History];
const realPhotos = new Map(photographs.map((photo) => [photo.id, photo]));

export function PhotoTools({
  pool,
  guides,
  scene,
  onOpen,
  studying,
}: {
  pool: PhotoGuide[];
  guides: PhotoGuide[];
  scene: string;
  onOpen: (photo: PhotoGuide, sequence: PhotoGuide[], practice: boolean) => void;
  studying: boolean;
}) {
  const [panel, setPanel] = useState<Panel>();
  const [chosen, setChosen] = useState<Scene>('人像');
  const [topic, setTopic] = useState('');
  const [round, setRound] = useState(0);
  const { online, cached, active, message, ready } = useGalleryDownloads();
  const { items, togglePlan, setDone } = usePhotoPlan();
  const { recent, clear } = useRecentPhotos();
  const local = useMemo(
    () => new Map(guides.filter((p) => !p.credit).map((p) => [p.id, p])),
    [guides],
  );
  const resolve = (id: string) => realPhotos.get(id) ?? local.get(id);
  const planIds = new Set(items.map((item) => item.id));
  const planned = items.flatMap(({ id, done }) => {
    const photo = resolve(id);
    return photo ? [{ photo, done }] : [];
  });
  const pending = planned.filter((p) => !p.done).map((p) => p.photo);
  const past = recent.flatMap((id) => resolve(id) ?? []);
  const missing = pending.filter((p) => p.credit && !cached.has(p.id));
  const available = (p: PhotoGuide) => !p.credit || online || cached.has(p.id);
  const study = panel === '新手跟拍',
    plan = panel === '想拍清单';
  const [showDone, setShowDone] = useState(false);
  const choices = useMemo(
    () => (study ? (online ? pool : [...pool, ...presets]) : []),
    [pool, online, study],
  );
  const topics = [...new Set(choices.filter((p) => p.subject === chosen).map((p) => p.label))];
  const examples = practiceSet(choices, chosen, topics.includes(topic) ? topic : '', round);
  const rows = study
    ? examples
    : plan
      ? planned.filter((p) => p.done === showDone).map((p) => p.photo)
      : past;
  const playable = rows.filter(available);
  const [limit, setLimit] = useState(24);
  function chooseScene(next: Scene) {
    setChosen(next);
    setTopic('');
    setRound(0);
  }
  function show(tool: Panel) {
    if (tool === '新手跟拍') {
      const initial = scenes.find((name) => name === scene);
      if (initial) chooseScene(initial);
      else if (!online && !pool.some((p) => p.subject === chosen))
        chooseScene(scenes.find((s) => s === pool[0]?.subject) ?? '人像');
    }
    setPanel(tool);
    setShowDone(!pending.length && planned.length > 0);
    setLimit(24);
  }
  return (
    <>
      <div className="photo-shortcuts">
        {tools.map((name, i) => {
          const Icon = icons[i];
          return (
            <button type="button" key={name} aria-label={name} onClick={() => show(name)}>
              <Icon size={17} />
              {name}
              {i === 1 && pending.length > 0 && <small>{pending.length}</small>}
            </button>
          );
        })}
      </div>
      {panel && (
        <Drawer
          opened={!studying}
          position="bottom"
          size="min(87dvh,780px)"
          radius="xl"
          title={panel}
          trapFocus={!studying}
          closeOnEscape={!studying}
          closeButtonProps={{ 'aria-label': '关闭' + panel }}
          onClose={() => setPanel(undefined)}
        >
          <div className="photo-tools-body">
            {study && (
              <>
                <div className="practice-choices">
                  <NativeSelect
                    aria-label="练习场景"
                    data={['人像', '美食', ...scenes.filter((s) => s !== '人像' && s !== '美食')]}
                    value={chosen}
                    onChange={(e) => chooseScene(e.currentTarget.value as Scene)}
                  />
                  <NativeSelect
                    aria-label="练习主题"
                    data={[{ value: '', label: '不限主题' }, ...topics]}
                    value={topics.includes(topic) ? topic : ''}
                    onChange={(e) => {
                      setRound(0);
                      setTopic(e.currentTarget.value);
                    }}
                  />
                </div>
                <p className="practice-hint">{practiceTips[chosen]}</p>
                <div className="practice-heading">
                  <strong>跟着参考练习</strong>
                  {choices.filter(
                    (p) => p.subject === chosen && (!topics.includes(topic) || p.label === topic),
                  ).length > 3 && (
                    <Button
                      variant="subtle"
                      size="xs"
                      leftSection={<Shuffle size={15} />}
                      onClick={() => setRound((n) => n + 1)}
                    >
                      换一组
                    </Button>
                  )}
                </div>
              </>
            )}
            {plan && (
              <>
                <div className="practice-heading">
                  <div className="library-tabs">
                    <button
                      type="button"
                      aria-pressed={!showDone}
                      onClick={() => {
                        setShowDone(false);
                        setLimit(24);
                      }}
                    >
                      想拍 {pending.length}
                    </button>
                    <button
                      type="button"
                      aria-pressed={showDone}
                      onClick={() => {
                        setShowDone(true);
                        setLimit(24);
                      }}
                    >
                      已拍 {planned.length - pending.length}
                    </button>
                  </div>
                </div>
                {!showDone && pending.length > 0 && (
                  <div className="plan-offline">
                    {active === '想拍清单' ? (
                      <Button size="xs" variant="light" onClick={pauseDownload}>
                        暂停下载
                      </Button>
                    ) : missing.length ? (
                      <Button
                        size="xs"
                        variant="light"
                        leftSection={<CloudDownload size={16} />}
                        disabled={!online || !ready || !!active}
                        onClick={() => void transfer('想拍清单', missing)}
                      >
                        下载 {missing.length} 张 ·{' '}
                        {formatBytes(missing.reduce((n, p) => n + (p.bytes ?? 0), 0))}
                      </Button>
                    ) : (
                      <span>全部可离线查看</span>
                    )}
                    <small>
                      {pending.length - missing.length} / {pending.length} 已就绪
                    </small>
                    {missing.length > 0 && !online && <small>联网后可继续下载</small>}
                  </div>
                )}
                {message && <p role="status">{message}</p>}
              </>
            )}
            {panel === '最近看过' && !!past.length && (
              <div className="practice-heading">
                <small>本机最近看过的 20 张参考图</small>
                <Button variant="subtle" size="xs" onClick={clear}>
                  清空记录
                </Button>
              </div>
            )}
            {!rows.length && (
              <div className="practice-empty">
                {study
                  ? '这个场景还没有离线参考。可先练习人像、美食模板，或联网下载场景包。'
                  : plan
                    ? showDone
                      ? '还没有标记为已拍的参考。'
                      : '在拍摄指导里点「想拍」，把下次想试的构图放到这里。'
                    : '打开参考图后，可以在这里找回它。'}
              </div>
            )}
            {rows.slice(0, limit).map((photo, index) => {
              const added = planIds.has(photo.id);
              const exercise = study ? exercises[index] : undefined;
              return (
                <div key={photo.id} className="practice-row">
                  <button
                    className="practice-open"
                    type="button"
                    disabled={!available(photo)}
                    aria-label={'查看参考：' + photo.title}
                    onClick={() => onOpen(photo, playable, study)}
                  >
                    <span>
                      {!available(photo) ? (
                        <ImageOff size={22} />
                      ) : photo.attachmentId ? (
                        <AttachmentPreview id={photo.attachmentId} enabled alt="" />
                      ) : (
                        <PhotoPreview photo={photo} />
                      )}
                    </span>
                    <div>
                      <small>
                        {exercise ? index + 1 + ' · ' + exercise.label : photo.subject} ·{' '}
                        {!available(photo)
                          ? '联网后查看'
                          : photo.credit
                            ? photo.label
                            : photo.attachmentId
                              ? '本机图片'
                              : '轮廓模板'}
                      </small>
                      <strong>{photo.title}</strong>
                      {exercise && <p>{photo[exercise.field]}</p>}
                    </div>
                  </button>
                  <div>
                    {plan && (
                      <button
                        type="button"
                        className="plan-toggle"
                        onClick={() => setDone(photo.id, !showDone)}
                        aria-label={(showDone ? '重新想拍：' : '标记已拍：') + photo.title}
                      >
                        {showDone ? '再拍' : '标为已拍'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="plan-toggle"
                      aria-label={(added ? '移出想拍清单：' : '加入想拍清单：') + photo.title}
                      aria-pressed={added}
                      onClick={() => togglePlan(photo.id)}
                    >
                      {plan ? <X size={16} /> : added ? <Check size={17} /> : <Plus size={17} />}
                      {!plan && (added ? '在清单' : '想拍')}
                    </button>
                  </div>
                </div>
              );
            })}
            {rows.length > limit && (
              <Button variant="subtle" fullWidth onClick={() => setLimit(limit + 24)}>
                显示更多
              </Button>
            )}
            {plan && <p>清单只记录本机的拍摄计划。标记已拍或移出清单会保留照片和收藏。</p>}
          </div>
        </Drawer>
      )}
    </>
  );
}
