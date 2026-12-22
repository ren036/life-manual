import { useViewing } from './AttachmentViewer';
import { Modal } from './BackLayers';
import { ActionIcon, Button, Stack, Title, Text } from '@mantine/core';
import { ArrowLeft, ArrowRight, Check, Sun, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { recordAttachments } from '../attachments';
import type { Attachment, Recipe } from '../types';
import { DetailAttachment } from './DetailAttachment';
import './CookingMode.css';

interface Page {
  label: string;
  ingredients?: string[];
  text?: string;
  attachments?: Attachment[];
}

function readingPages(recipe: Recipe) {
  const pages: Page[] = [];
  if (recipe.ingredients.length) pages.push({ label: '准备食材', ingredients: recipe.ingredients });
  recipe.steps?.forEach((step, i) =>
    pages.push({ label: '步骤 ' + (i + 1), text: step.text, attachments: step.attachments }),
  );
  if (recipe.notes) pages.push({ label: '心得与备注', text: recipe.notes });
  const images = recordAttachments(recipe).filter((file) => file.type.startsWith('image/'));
  images.forEach((image, i) =>
    pages.push({
      label: images.length === 1 ? '菜谱图片' : '图片 ' + (i + 1),
      attachments: [image],
    }),
  );
  return pages;
}

function ScreenLight() {
  const supported = !!navigator.wakeLock;
  const [enabled, setEnabled] = useState(supported);
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let lock: WakeLockSentinel | undefined;
    async function acquire() {
      if (document.visibilityState !== 'visible' || disposed || lock) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (disposed || lock || document.visibilityState !== 'visible') {
          void next.release();
          return;
        }
        lock = next;
        setActive(true);
        next.addEventListener(
          'release',
          () => {
            if (lock !== next || disposed) return;
            if (document.visibilityState === 'visible') setEnabled(false);
            lock = undefined;
            setActive(false);
          },
          { once: true },
        );
      } catch {
        if (!disposed) setEnabled(false);
      }
    }
    void acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release();
    };
  }, [enabled]);
  return (
    <button
      className="cooking-light"
      disabled={!supported}
      aria-pressed={active}
      onClick={() => {
        setActive(false);
        setEnabled(!enabled);
      }}
    >
      <Sun size={17} />
      {!supported ? '不支持常亮' : active ? '屏幕常亮' : '开启常亮'}
    </button>
  );
}

export function CookingMode({
  recipe,
  pending,
  onRecord,
  onClose,
}: {
  recipe: Recipe;
  pending: boolean;
  onRecord: (extra: boolean) => void;
  onClose: () => void;
}) {
  const viewing = useViewing();
  const [finished, setFinished] = useState(false);
  const pages = readingPages(recipe);
  const storageKey = 'life-manual-view:cook:' + recipe.id;
  // Only a change fingerprint is needed. Keep the recipe text out of session storage.
  const serialized = JSON.stringify([recipe.title, pages]);
  let revision = 0;
  for (let i = 0; i < serialized.length; i++)
    revision = (Math.imul(31, revision) + serialized.charCodeAt(i)) | 0;
  const [resume, setResume] = useState<{ position: number; checked: number[] } | null>(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
      if (
        stored?.revision === revision &&
        Number.isInteger(stored.position) &&
        stored.position >= 0 &&
        stored.position < pages.length &&
        Array.isArray(stored.checked)
      )
        return stored;
    } catch {
      /* Memory-only reading is still available. */
    }
    return null;
  });
  const [position, setIndex] = useState(0);
  const index = Math.min(position, pages.length - 1);
  const [checked, setChecked] = useState<number[]>([]);
  useEffect(() => {
    if (resume) return;
    try {
      if (finished || (!position && !checked.length)) sessionStorage.removeItem(storageKey);
      else sessionStorage.setItem(storageKey, JSON.stringify({ position, checked, revision }));
    } catch {
      /* Storage may be disabled. */
    }
  }, [finished, position, checked, revision, storageKey, resume]);
  const page = pages[index];
  const last = index === pages.length - 1;
  useEffect(() => {
    if (finished || viewing || resume) return;
    function handle(event: KeyboardEvent) {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === 'ArrowLeft')
        setIndex((i) => Math.max(0, Math.min(i, pages.length - 1) - 1));
      if (event.key === 'ArrowRight') setIndex((i) => Math.min(pages.length - 1, i + 1));
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [pages.length, finished, viewing, resume]);
  return (
    <Modal
      opened
      fullScreen
      radius={0}
      onClose={onClose}
      withCloseButton={false}
      trapFocus={!viewing}
      closeOnEscape={!viewing}
      padding={0}
      zIndex={300}
      aria-label="做菜阅读模式"
      classNames={{ content: 'cooking-modal' }}
    >
      {resume ? (
        <Stack align="center" justify="center" className="cooking-finish" gap="lg">
          <Title order={2}>继续上次做菜？</Title>
          <Text ta="center">
            {recipe.title} · {pages[resume.position].label}
          </Text>
          <Text c="dimmed">已备好 {resume.checked.length} 种食材</Text>
          <Button
            size="md"
            onClick={() => {
              setIndex(resume.position);
              setChecked(resume.checked);
              setResume(null);
            }}
          >
            继续上次
          </Button>
          <Button variant="light" onClick={() => setResume(null)}>
            从头开始
          </Button>
          <Button variant="subtle" onClick={onClose}>
            返回菜谱
          </Button>
        </Stack>
      ) : finished ? (
        <Stack align="center" justify="center" gap="md" className="cooking-finish">
          <Check size={40} color="var(--app-accent)" />
          <Title order={2}>做好啦！</Title>
          <Text size="lg" ta="center">
            {recipe.title}
          </Text>
          <Text size="sm" c="dimmed">
            {pending
              ? '今天已打卡，可以补上心得和照片。'
              : '可以写点心得、加张照片，保存后才会计次。'}
          </Text>
          <Button size="md" onClick={() => onRecord(false)}>
            {pending ? '补充本次记录' : '记录本次下厨'}
          </Button>
          {pending && (
            <Button variant="light" onClick={() => onRecord(true)}>
              另记一次下厨
            </Button>
          )}
          <Button variant="subtle" color="gray" onClick={onClose}>
            {pending ? '返回菜谱' : '暂不记录'}
          </Button>
        </Stack>
      ) : (
        <div className="cooking-mode">
          <header>
            <strong>{recipe.title}</strong>
            <ScreenLight />
            <ActionIcon
              size={44}
              variant="subtle"
              color="gray"
              aria-label="退出做菜模式"
              onClick={onClose}
            >
              <X />
            </ActionIcon>
          </header>
          <progress value={index + 1} max={pages.length} aria-label="阅读进度" />
          <section key={index} className="cooking-content" aria-live="polite">
            <div>
              <span>
                {index + 1} / {pages.length}
              </span>
              <h2>{page.label}</h2>
              {page.ingredients?.map((ingredient, i) => (
                <label key={i}>
                  <input
                    type="checkbox"
                    checked={checked.includes(i)}
                    onChange={(e) =>
                      setChecked(
                        e.currentTarget.checked ? [...checked, i] : checked.filter((v) => v !== i),
                      )
                    }
                  />
                  <span>{ingredient}</span>
                </label>
              ))}
              {page.text && <p>{page.text}</p>}
              {page.attachments?.map((file) => (
                <DetailAttachment key={file.id} attachment={file} />
              ))}
            </div>
          </section>
          <footer>
            <Button
              size="lg"
              variant="light"
              disabled={index === 0}
              leftSection={<ArrowLeft size={20} />}
              onClick={() => setIndex(index - 1)}
            >
              上一步
            </Button>
            <Button
              size="lg"
              rightSection={last ? <Check size={20} /> : <ArrowRight size={20} />}
              onClick={() => (last ? setFinished(true) : setIndex(index + 1))}
            >
              {last ? '完成阅读' : '下一步'}
            </Button>
          </footer>
        </div>
      )}
    </Modal>
  );
}
