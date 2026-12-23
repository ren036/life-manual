import { useState } from 'react';
import { ActionIcon, Button, Checkbox, Stack, Text } from '@mantine/core';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { Drawer } from './BackLayers';
import { AttachmentPreview } from './AttachmentPreview';
import { LocalPreview } from './LocalPreview';
import type { DraftAttachment } from '../types';
import { scanPdf } from '../scanPdf';

export function ScanPages({
  images,
  title,
  onAdd,
  onClose,
}: {
  images: DraftAttachment[];
  title: string;
  onAdd: (file: File) => void;
  onClose: () => void;
}) {
  const [pages, setPages] = useState(() => images.map((file) => ({ file, included: true })));
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const chosen = pages.filter((p) => p.included);
  function move(i: number, j: number) {
    const next = [...pages];
    [next[i], next[j]] = [next[j], next[i]];
    setPages(next);
  }
  async function generate() {
    if (progress || !chosen.length) return;
    setError('');
    try {
      const file = await scanPdf(
        chosen.map((p) => p.file),
        title,
        setProgress,
      );
      onAdd(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : '未能生成 PDF，请重试');
      setProgress(0);
    }
  }
  return (
    <Drawer
      opened
      position="bottom"
      size="min(82dvh, 720px)"
      radius="xl"
      zIndex={550}
      onClose={() => {
        if (!progress) onClose();
      }}
      closeButtonProps={{ disabled: !!progress, 'aria-label': '取消整理' }}
      title="整理扫描件"
    >
      <Stack maw={620} mx="auto" pb="xl" gap="sm">
        <Text c="dimmed" size="sm">
          按从上到下的顺序合成一个 PDF。原图会保留在资料中。
        </Text>
        {pages.map(({ file, included }, index) => (
          <div className="scan-page" key={file.id}>
            <Checkbox
              checked={included}
              disabled={!!progress}
              aria-label={'选入图片 ' + (index + 1)}
              onChange={() =>
                setPages(
                  pages.map((row, i) => (i === index ? { ...row, included: !included } : row)),
                )
              }
            />
            <div>
              {file.file ? (
                <LocalPreview file={file.file} />
              ) : (
                <AttachmentPreview enabled id={file.id} alt={file.name} />
              )}
            </div>
            <span>
              <strong>
                {included
                  ? '第 ' + (chosen.findIndex((p) => p.file.id === file.id) + 1) + ' 页'
                  : '不合成'}
              </strong>
              <Text size="xs" c="dimmed" truncate>
                {file.name}
              </Text>
            </span>
            <ActionIcon
              aria-label={'上移图片 ' + (index + 1)}
              size={40}
              variant="subtle"
              disabled={!!progress || index === 0}
              onClick={() => move(index, index - 1)}
            >
              <ArrowUp size={18} />
            </ActionIcon>
            <ActionIcon
              aria-label={'下移图片 ' + (index + 1)}
              size={40}
              variant="subtle"
              disabled={!!progress || index === pages.length - 1}
              onClick={() => move(index, index + 1)}
            >
              <ArrowDown size={18} />
            </ActionIcon>
          </div>
        ))}
        {error && (
          <Text c="red" role="alert">
            {error}
          </Text>
        )}
        <Button mih={46} disabled={!!progress || !chosen.length} onClick={generate}>
          {progress
            ? '正在处理 ' + progress + ' / ' + chosen.length
            : '合成 PDF · ' + chosen.length + ' 页'}
        </Button>
      </Stack>
    </Drawer>
  );
}
