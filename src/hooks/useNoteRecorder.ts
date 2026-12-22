import { useEffect, useRef, useState } from 'react';
import type { PendingAttachment } from '../types';

export type RecordedAudio = PendingAttachment & { seconds?: number };

export function durationLabel(seconds: number) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

export function useNoteRecorder(
  onRecord: (audio: RecordedAudio) => void,
  onError: (message: string) => void,
) {
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'stopping'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const current = useRef<MediaRecorder | null>(null);
  const active = useRef(false);
  const started = useRef(0);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      current.current?.stream.getTracks().forEach((track) => track.stop());
      current.current = null;
    };
  }, []);
  useEffect(() => {
    if (state !== 'recording') return;
    const timer = setInterval(
      () => setElapsed(Math.floor((performance.now() - started.current) / 1000)),
      500,
    );
    return () => clearInterval(timer);
  }, [state]);

  function stop() {
    const recorder = current.current;
    if (!recorder || recorder.state === 'inactive') return;
    setState('stopping');
    recorder.stop();
  }

  async function start() {
    if (state !== 'idle' || current.current) return;
    if (!navigator.mediaDevices?.getUserMedia || !('MediaRecorder' in window)) {
      onError('当前浏览器不支持录音，请使用最新版 Chrome、Edge 或 Safari。');
      return;
    }
    setState('starting');
    setElapsed(0);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      current.current = recorder;
      function release() {
        recorder.stream.getTracks().forEach((track) => track.stop());
        current.current = null;
        setState('idle');
      }
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onerror = () => {
        if (current.current !== recorder) return;
        release();
        onError('录音中断，请重试。原录音未更改。');
      };
      recorder.onstop = () => {
        if (current.current !== recorder) return;
        release();
        if (!chunks.length) {
          onError('没有录到声音，请再试一次。');
          return;
        }
        const type = recorder.mimeType || chunks[0].type || 'audio/webm';
        const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        const id = crypto.randomUUID();
        onRecord({
          id,
          name: '随记录音-' + new Date().toLocaleString('zh-CN') + '.' + ext,
          type,
          seconds: Math.max(1, Math.round((performance.now() - started.current) / 1000)),
          file: new File(chunks, 'note-' + id + '.' + ext, { type }),
        });
      };
      started.current = performance.now();
      recorder.start();
      setState('recording');
      onError('');
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      current.current = null;
      setState('idle');
      onError('无法开始录音，请检查麦克风权限和设备。');
    }
  }
  return { state, elapsed, start, stop };
}
