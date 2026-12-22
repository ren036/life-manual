import { thumbnail } from '../thumbnails';
import { Center, Image } from '@mantine/core';
import { Image as ImageIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { getAttachmentUrl } from '../storage/database';

export function AttachmentPreview({
  id,
  enabled,
  alt,
  fallback,
}: {
  id: string;
  enabled?: boolean;
  alt: string;
  fallback?: ReactNode;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!root.current || !enabled) return;
    if (!('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: '280px',
    });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [enabled]);
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    setUrl(undefined);
    if (!enabled || !visible) return;
    let disposed = false;
    let currentUrl: string | undefined;
    const controller = new AbortController();
    thumbnail(id, controller.signal)
      .then((blob) =>
        disposed ? undefined : blob ? URL.createObjectURL(blob) : getAttachmentUrl(id),
      )
      .then((value) => {
        if (disposed) {
          if (value) URL.revokeObjectURL(value);
          return;
        }
        currentUrl = value;
        setUrl(value);
      })
      .catch(() => {
        if (!disposed) setUrl(undefined);
      });
    return () => {
      disposed = true;
      controller.abort();
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [enabled, id, visible]);
  return (
    <span className="attachment-preview" ref={root}>
      {url ? (
        <Image
          decoding="async"
          src={url}
          alt={alt}
          w="100%"
          h="100%"
          fit="cover"
          onError={() => setUrl(undefined)}
        />
      ) : fallback !== undefined ? (
        fallback
      ) : (
        <Center w="100%" h="100%" c="pine">
          <ImageIcon aria-hidden="true" />
        </Center>
      )}
    </span>
  );
}
