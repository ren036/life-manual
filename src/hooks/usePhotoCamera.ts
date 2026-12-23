import { useEffect, useRef, useState } from 'react';
import { frameCrop, type PhotoRatio } from '../photoGuides';

type Facing = 'user' | 'environment';
type Status = 'starting' | 'ready' | 'error';

export function usePhotoCamera() {
  const video = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<Facing>('environment');
  const [mirrored, setMirrored] = useState(false);
  const [status, setStatus] = useState<Status>('starting');
  const [message, setMessage] = useState('');
  const [attempt, retry] = useState(0);

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    let cancelled = false;
    let stream: MediaStream | undefined;
    const stop = () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
      player.srcObject = null;
    };
    const fail = (reason: string) => {
      if (cancelled) return;
      stop();
      setMessage(reason);
      setStatus('error');
    };
    const pause = () => fail('相机已暂停，重新开启后继续拍摄。');
    const hidden = () => {
      if (document.hidden) pause();
    };
    async function start() {
      if (!player || cancelled) return;
      if (!window.isSecureContext)
        return fail('实时取景需要 HTTPS 或本机 localhost。仍可看示例或用系统相机拍摄。');
      if (!navigator.mediaDevices?.getUserMedia)
        return fail('当前浏览器不支持实时取景，请使用系统相机。');
      if (document.hidden) return hidden();
      setStatus('starting');
      setMessage('');
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const track = stream.getVideoTracks()[0];
        track.onended = () => fail('相机已断开，请重新开启。');
        const actual = track.getSettings().facingMode;
        setMirrored(actual === 'user');
        if (actual && actual !== facing) setMessage('当前设备没有可切换的镜头');
        player.srcObject = stream;
        await player.play();
        if (!cancelled) setStatus('ready');
      } catch (error) {
        const code = error instanceof DOMException ? error.name : '';
        fail(
          code === 'NotAllowedError'
            ? '相机权限未开启。可在浏览器的网站设置里允许使用相机。'
            : code === 'NotFoundError'
              ? '没有找到可用的相机，请检查设备连接。'
              : '相机暂时无法使用，请关闭其他占用相机的应用后重试。',
        );
      }
    }
    // Cancel before requesting a device if this effect is immediately unmounted.
    queueMicrotask(start);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', pause);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', pause);
      stop();
    };
  }, [facing, attempt]);

  async function capture(ratio: PhotoRatio) {
    const player = video.current;
    if (status !== 'ready' || !player?.videoWidth || !player.videoHeight || player.readyState < 2)
      throw new Error('Camera not ready');
    const { x, y, w, h } = frameCrop(player.videoWidth, player.videoHeight, ratio);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w);
    canvas.height = Math.round(h);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No canvas');
    if (mirrored) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(player, x, y, w, h, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.94),
    );
    canvas.width = canvas.height = 0;
    if (!blob) throw new Error('Encoding failed');
    const now = new Date();
    const time = [now.getHours(), now.getMinutes(), now.getSeconds()]
      .map((n) => String(n).padStart(2, '0'))
      .join('-');
    return new File([blob], `随手拍 · ${now.getMonth() + 1}月${now.getDate()}日 ${time}.jpg`, {
      type: blob.type,
    });
  }
  return {
    video,
    status,
    mirrored,
    message,
    capture,
    restart: () => retry((n) => n + 1),
    flip: () => setFacing((current) => (current === 'user' ? 'environment' : 'user')),
  };
}
