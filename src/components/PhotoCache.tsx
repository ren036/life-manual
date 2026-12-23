import { usePhotoPlan } from '../hooks/usePhotoPlan';
import { useState } from 'react';
import { CloudDownload, Trash2 } from 'lucide-react';
import { Button, Group, Stack, Text, Progress } from '@mantine/core';
import { Drawer } from './BackLayers';
import { photographs } from '../photoGallery';
import { scenes } from '../photoGuides';
import { supportsOffline } from '../offline';
import { readGallery, pauseDownload, transfer, useGalleryDownloads } from '../galleryDownloads';
import { usePhotoFavorites } from '../hooks/usePhotoFavorites';

const packs = scenes.map((name) => ({
  name,
  photos: photographs.filter((photo) => photo.subject === name),
}));

export function PhotoCache() {
  const [open, setOpen] = useState(false);
  const { favorites } = usePhotoFavorites();
  const { items } = usePhotoPlan();
  const planned = new Set(items.filter((item) => !item.done).map((item) => item.id));
  const pending = open && planned.size ? photographs.filter((photo) => planned.has(photo.id)) : [];
  const { online, ready, cached, active, removing, message } = useGalleryDownloads();
  return (
    <>
      <button
        type="button"
        className="photo-cache"
        onClick={() => {
          setOpen(true);
          void readGallery();
        }}
      >
        <CloudDownload size={16} /> {active ? active + (removing ? '移除中' : '下载中') : '离线包'}
        {ready ? ' · ' + cached.size + ' 张' : ''}
      </button>
      <Drawer
        opened={open}
        onClose={() => setOpen(false)}
        position="bottom"
        size="min(82dvh, 760px)"
        title="摄影离线包"
        closeButtonProps={{ 'aria-label': '关闭离线包' }}
      >
        <Stack maw={660} mx="auto" pb="xl" gap="md">
          <Text size="sm" c="dimmed">
            {!supportsOffline
              ? '请通过 HTTPS 或本机 localhost 打开生产版，使用支持离线缓存的浏览器。'
              : !online
                ? '当前离线，仅显示本机已有的照片。联网后可以继续下载。'
                : '同一张照片只存一次。切到后台会暂停，回到前台自动继续。重新打开应用后可点「继续」。'}
          </Text>
          {message && (
            <Text size="sm" role="status">
              {message}
            </Text>
          )}
          {[
            ...(pending.length ? [{ name: '想拍清单', photos: pending }] : []),
            ...(favorites.length ? [{ name: '我的收藏', photos: favorites }] : []),
            ...packs,
          ].map(({ name, photos }) => {
            const missing = photos.filter((p) => !cached.has(p.id));
            const count = photos.length - missing.length;
            const size = (photos.reduce((sum, p) => sum + p.bytes!, 0) / 1048576).toFixed(1);
            return (
              <div key={name}>
                <Group justify="space-between" wrap="nowrap" gap={5}>
                  <div>
                    <Text size="sm" fw={600}>
                      {name}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {count} / {photos.length} 张 · {size} MiB
                    </Text>
                  </div>
                  <Group gap={4} wrap="nowrap">
                    {!!count && name !== '我的收藏' && name !== '想拍清单' && !active && (
                      <Button
                        size="compact-sm"
                        mih={40}
                        color="gray"
                        variant="subtle"
                        aria-label={'移除' + name + '离线包'}
                        onClick={() => void transfer(name, photos, true)}
                      >
                        <Trash2 size={17} />
                      </Button>
                    )}
                    {active === name ? (
                      <Button
                        size="compact-sm"
                        mih={40}
                        variant="light"
                        disabled={removing}
                        onClick={pauseDownload}
                      >
                        {removing ? '移除中' : '暂停'}
                      </Button>
                    ) : missing.length ? (
                      <Button
                        size="compact-sm"
                        mih={40}
                        variant="light"
                        disabled={!!active || !ready || !online}
                        aria-label={(count ? '继续下载' : '下载') + name}
                        onClick={() => void transfer(name, photos)}
                      >
                        {count ? '继续' : '下载'}
                      </Button>
                    ) : (
                      <Text size="sm" c="teal">
                        已下载
                      </Text>
                    )}
                  </Group>
                </Group>
                <Progress
                  mt={6}
                  size={4}
                  value={(count / photos.length) * 100}
                  aria-label={name + '离线进度'}
                />
              </div>
            );
          })}
        </Stack>
      </Drawer>
    </>
  );
}
