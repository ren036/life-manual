import { useOpenAttachment } from './AttachmentViewer';
import { isPdf } from '../attachments';
import { FileMatch, useFileMatch } from './SearchMatches';
import { Group, Image, Paper, Stack, Text, ThemeIcon } from '@mantine/core';
import { useState, useEffect, useRef } from 'react';
import { Expand, FileText } from 'lucide-react';
import { getAttachmentUrl } from '../storage/database';
import type { Attachment } from '../types';
export function DetailAttachment({
  attachment,
  cover = false,
}: {
  attachment: Attachment;
  cover?: boolean;
}) {
  const hit = useFileMatch(attachment.name);
  const content = <AttachmentContent attachment={attachment} cover={cover} />;
  if (!hit) return content;
  return (
    <div className="matched-attachment">
      <FileMatch {...attachment} />
      {content}
    </div>
  );
}
function AttachmentContent({ attachment, cover }: { attachment: Attachment; cover: boolean }) {
  const open = useOpenAttachment();
  const image = attachment.type.startsWith('image/') && !isPdf(attachment);
  const root = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(cover);
  useEffect(() => {
    if (!image || cover || !root.current) return;
    if (!('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '500px' },
    );
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [image, cover]);
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!visible || !image) return;
    let disposed = false;
    let objectUrl: string | undefined;
    getAttachmentUrl(attachment.id)
      .then((value) => {
        if (disposed) {
          if (value) URL.revokeObjectURL(value);
          return;
        }
        objectUrl = value;
        setUrl(value);
        setFailed(!value);
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });
    return () => {
      disposed = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.id, visible, image]);
  if (image)
    return (
      <button
        ref={root}
        type="button"
        className="detail-photo"
        onClick={() => open(attachment)}
        aria-label={'查看原图：' + attachment.name}
      >
        {url && !failed ? (
          <Image
            loading={cover ? 'eager' : 'lazy'}
            decoding="async"
            src={url}
            alt={attachment.name}
            radius="md"
            mah={cover ? undefined : 520}
            fit={cover ? 'cover' : 'contain'}
            onError={() => setFailed(true)}
          />
        ) : (
          <span className="photo-loading">
            {failed ? '预览失败，点击查看原文件' : visible ? '正在加载…' : ''}
          </span>
        )}
        {cover && (
          <span aria-hidden="true" className="recipe-expand">
            <Expand size={16} />
            查看原图
          </span>
        )}
      </button>
    );
  return (
    <Paper
      component="button"
      type="button"
      className="document-file"
      onClick={() => open(attachment)}
      withBorder
      radius="md"
      p="md"
    >
      <Group wrap="nowrap">
        <ThemeIcon variant="light" radius="xl">
          <FileText />
        </ThemeIcon>
        <Stack gap={0}>
          <Text fw={650}>{attachment.name}</Text>
          <Text c="dimmed" size="xs">
            {isPdf(attachment) ? '预览 PDF' : '下载文件'}
          </Text>
        </Stack>
      </Group>
    </Paper>
  );
}
