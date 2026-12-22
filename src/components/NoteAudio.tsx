import { Text } from '@mantine/core';
import { useEffect, useState } from 'react';
import { getAttachmentUrl } from '../storage/database';
import { durationLabel } from '../hooks/useNoteRecorder';
import type { DraftAttachment } from '../types';

export function NoteAudio({ audio }: { audio: DraftAttachment & { seconds?: number } }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [seconds, setSeconds] = useState(audio.seconds);
  useEffect(() => {
    let active = true;
    let src: string | undefined;
    async function load() {
      try {
        src = audio.file ? URL.createObjectURL(audio.file) : await getAttachmentUrl(audio.id);
        if (!active) {
          if (src) URL.revokeObjectURL(src);
          return;
        }
        if (src) setUrl(src);
        else setFailed(true);
      } catch {
        if (active) setFailed(true);
      }
    }
    void load();
    return () => {
      active = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [audio.id, audio.file]);

  if (failed)
    return (
      <Text size="sm" c="dimmed">
        录音暂时无法播放
      </Text>
    );
  if (!url)
    return (
      <Text size="sm" c="dimmed">
        正在加载录音…
      </Text>
    );
  return (
    <>
      <audio
        aria-label="播放录音"
        controls
        src={url}
        preload="metadata"
        style={{ width: '100%', display: 'block' }}
        onError={() => setFailed(true)}
        onLoadedMetadata={(event) => {
          const duration = event.currentTarget.duration;
          if (Number.isFinite(duration) && duration > 0) setSeconds(Math.ceil(duration));
        }}
      />
      {!!seconds && (
        <Text size="xs" c="dimmed">
          录音时长 {durationLabel(seconds)}
        </Text>
      )}
    </>
  );
}
