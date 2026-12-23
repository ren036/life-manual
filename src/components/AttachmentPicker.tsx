import { LocalPreview } from './LocalPreview';
import { ScanPages } from './ScanPages';
import { formatBytes } from '../storage/usage';
import {
  ActionIcon,
  Checkbox,
  AspectRatio,
  Button,
  Center,
  FileButton,
  Group,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
} from '@mantine/core';
import { lazy, Suspense } from 'react';
import { Scan, Camera, Crop, FilePlus2, FileText, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { optimizeAttachments } from '../imageCompression';
import { getAttachmentFiles } from '../storage/database';
import { AttachmentPreview } from './AttachmentPreview';
import { ImageCropDialog } from './ImageCropDialog';
import type { DraftAttachment } from '../types';
const PhotoSession = lazy(async () => ({ default: (await import('./PhotoSession')).PhotoSession }));
export function AttachmentPicker({
  files,
  scanTitle,
  onChange,
  label,
  imagesOnly = false,
  allowOriginal = false,
  destinations,
  onMove,
  coverId,
  onCoverChange,
  onReturn,
  enableCamera = false,
  photoGuide = 'top',
  showHint = true,
  onBusyChange,
}: {
  files: DraftAttachment[];
  scanTitle?: string;
  onChange: (files: DraftAttachment[]) => void;
  label: string;
  imagesOnly?: boolean;
  allowOriginal?: boolean;
  destinations?: { id: string; label: string }[];
  coverId?: string;
  onCoverChange?: (id?: string) => void;
  onMove?: (attachmentId: string, stepId?: string) => void;
  onReturn?: (attachmentId: string) => void;
  enableCamera?: boolean;
  photoGuide?: string;
  showHint?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [error, setError] = useState('');
  const resetFiles = useRef<() => void>(null);
  const resetCamera = useRef<() => void>(null);
  const [assisting, setAssisting] = useState(false);
  const [original, setOriginal] = useState(!imagesOnly);
  const uploadSize = files.reduce((sum, f) => sum + (f.file?.size ?? 0), 0);
  const [movingId, setMovingId] = useState<string>();
  const [processing, setProcessing] = useState(false);
  const [cropping, setCropping] = useState<{
    selected: File[];
    index: number;
    attachmentId?: string;
  }>();
  const filesRef = useRef(files);
  filesRef.current = files;
  const activeRef = useRef(true);
  const processingRef = useRef(false);
  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);
  const [scanning, setScanning] = useState(false);
  const images = scanTitle === undefined ? [] : files.filter((f) => f.type.startsWith('image/'));
  const busy = processing || !!cropping || scanning;
  const busyCallback = useRef(onBusyChange);
  busyCallback.current = onBusyChange;
  useEffect(() => {
    busyCallback.current?.(busy);
    return () => busyCallback.current?.(false);
  }, [busy]);

  function documentFile(file: File) {
    // Some file providers supply an empty MIME type for local photos.
    if (scanTitle === undefined || file.type) return file;
    const extension = file.name.match(/\.(jpe?g|png|webp|heic|heif|avif|gif)$/i)?.[1].toLowerCase();
    if (!extension) return file;
    return new File([file], file.name, {
      type: 'image/' + (extension === 'jpg' ? 'jpeg' : extension),
      lastModified: file.lastModified,
    });
  }
  async function append(selected: File[]) {
    processingRef.current = true;
    setProcessing(true);
    try {
      const optimized = original ? selected.map(documentFile) : await optimizeAttachments(selected);
      if (!activeRef.current) return;
      onChange([
        ...filesRef.current,
        ...optimized.map((file) => ({
          id: crypto.randomUUID(),
          name: file.name,
          type: file.type,
          file,
        })),
      ]);
    } catch {
      if (activeRef.current) setError('附件添加失败，请重新选择。');
    } finally {
      processingRef.current = false;
      if (activeRef.current) setProcessing(false);
    }
  }

  async function pick(selected: File[]) {
    if (processingRef.current || cropping || !selected.length) return;
    const accepted = selected.filter((file) => !imagesOnly || file.type.startsWith('image/'));
    setError(accepted.length !== selected.length ? '这里只能添加图片，请重新选择。' : '');
    if (!accepted.length) return;
    await append(accepted);
  }

  async function edit(attachment: DraftAttachment) {
    if (processingRef.current || cropping) return;
    processingRef.current = true;
    setProcessing(true);
    setError('');
    try {
      const file = attachment.file || (await getAttachmentFiles([attachment]))[0]?.file;
      if (!activeRef.current) return;
      if (!file) throw new Error('missing image');
      setCropping({ selected: [file], index: 0, attachmentId: attachment.id });
    } catch {
      if (activeRef.current) setError('无法读取这张照片，请重新添加后裁剪。');
    } finally {
      processingRef.current = false;
      if (activeRef.current) setProcessing(false);
    }
  }

  async function finishCrop(file?: File) {
    if (!cropping) return;
    if (cropping.attachmentId) {
      if (file) {
        const [optimized] = original ? [file] : await optimizeAttachments([file]);
        if (!activeRef.current) return;
        // A new ID keeps the saved attachment intact until the record is saved.
        const newId = crypto.randomUUID();
        if (coverId === cropping.attachmentId) onCoverChange?.(newId);
        onChange(
          filesRef.current.map((item) =>
            item.id === cropping.attachmentId
              ? {
                  id: newId,
                  name: optimized.name,
                  type: optimized.type,
                  file: optimized,
                }
              : item,
          ),
        );
      }
    }
    if (activeRef.current) setCropping(undefined);
  }
  return (
    <Stack gap="xs">
      <Group grow>
        <FileButton
          multiple
          accept={imagesOnly ? 'image/*' : 'image/*,.pdf,.doc,.docx,.xls,.xlsx'}
          resetRef={resetFiles}
          onChange={(selected) => {
            resetFiles.current?.();
            void pick(selected);
          }}
        >
          {(props) => (
            <Button
              {...props}
              type="button"
              mih={44}
              disabled={busy}
              loading={processing}
              variant="default"
              leftSection={<FilePlus2 size={18} />}
              fullWidth
            >
              {label}
            </Button>
          )}
        </FileButton>
        {enableCamera && (
          <FileButton
            accept="image/*"
            capture="environment"
            resetRef={resetCamera}
            onChange={(selected) => {
              resetCamera.current?.();
              if (selected) void pick([selected]);
            }}
          >
            {(props) => (
              <Button
                {...props}
                type="button"
                mih={44}
                disabled={busy}
                variant="default"
                leftSection={<Camera size={18} />}
              >
                {imagesOnly ? '拍照' : images.length ? '继续扫描' : '拍照扫描'}
              </Button>
            )}
          </FileButton>
        )}
      </Group>
      {images.length > 0 && (
        <Button
          type="button"
          variant="light"
          disabled={busy}
          leftSection={<Scan size={17} />}
          onClick={() => setScanning(true)}
        >
          整理扫描件 · 合成 PDF
        </Button>
      )}
      {scanning && (
        <ScanPages
          images={images}
          title={scanTitle ?? ''}
          onClose={() => setScanning(false)}
          onAdd={(file) => {
            onChange([
              ...filesRef.current,
              { id: crypto.randomUUID(), file, name: file.name, type: file.type },
            ]);
            setScanning(false);
          }}
        />
      )}
      {imagesOnly && enableCamera && (
        <Button
          variant="light"
          type="button"
          disabled={busy}
          leftSection={<Scan size={18} />}
          onClick={() => setAssisting(true)}
        >
          拍照助手
        </Button>
      )}
      {assisting && (
        <Suspense fallback={<span role="status">正在打开拍照助手…</span>}>
          <PhotoSession
            initial={photoGuide}
            onClose={() => setAssisting(false)}
            onUse={(file) => {
              setAssisting(false);
              void pick([file]);
            }}
          />
        </Suspense>
      )}
      {allowOriginal && (
        <Checkbox
          size="sm"
          label="新添加的照片保留原图"
          checked={original}
          disabled={busy}
          onChange={(e) => setOriginal(e.currentTarget.checked)}
        />
      )}
      {(!imagesOnly || allowOriginal || !!uploadSize) && (
        <Text size="xs" c="dimmed">
          {!imagesOnly
            ? '资料保留原文件，裁剪后保存裁剪版。'
            : original
              ? '原图模式仅影响接下来添加的照片。'
              : '新照片会按需压缩以节省空间。'}
          {!!uploadSize && ' 本次新增约 ' + formatBytes(uploadSize)}
        </Text>
      )}
      {showHint && (
        <Text c="dimmed" size="xs">
          支持多选，添加后可按需裁剪。照片只保存在本机。
        </Text>
      )}
      {!!files.length && (
        <SimpleGrid cols={3} spacing="xs">
          {files.map((attachment, index) => (
            <Paper withBorder radius="md" p="xs" pos="relative" key={attachment.id}>
              <Stack gap={5}>
                <AspectRatio ratio={1} bg="var(--mantine-color-default-hover)">
                  {attachment.type.startsWith('image/') ? (
                    attachment.file ? (
                      <LocalPreview file={attachment.file} />
                    ) : (
                      <AttachmentPreview id={attachment.id} enabled alt={attachment.name} />
                    )
                  ) : (
                    <Center>
                      <FileText color="var(--app-accent)" />
                    </Center>
                  )}
                </AspectRatio>
                <Text size="xs" truncate title={attachment.name}>
                  {attachment.name}
                </Text>
                {attachment.type.startsWith('image/') && (
                  <Button
                    type="button"
                    variant="light"
                    size="compact-xs"
                    mih={44}
                    leftSection={<Crop size={13} />}
                    disabled={busy}
                    aria-label={`裁剪照片 ${index + 1}：${attachment.name}`}
                    onClick={() => void edit(attachment)}
                  >
                    裁剪
                  </Button>
                )}
                {onCoverChange && (
                  <Button
                    type="button"
                    size="compact-xs"
                    mih={40}
                    disabled={busy}
                    aria-pressed={coverId === attachment.id}
                    aria-label={'固定封面 ' + (index + 1)}
                    variant={coverId === attachment.id ? 'filled' : 'subtle'}
                    onClick={() =>
                      onCoverChange(coverId === attachment.id ? undefined : attachment.id)
                    }
                  >
                    {coverId === attachment.id ? '已固定' : '设为封面'}
                  </Button>
                )}
                {onMove && (
                  <Button
                    type="button"
                    variant="subtle"
                    size="compact-xs"
                    mih={44}
                    disabled={busy}
                    onClick={() =>
                      setMovingId(movingId === attachment.id ? undefined : attachment.id)
                    }
                  >
                    用于步骤
                  </Button>
                )}
                {onMove && movingId === attachment.id && (
                  <Select
                    disabled={busy}
                    size="xs"
                    placeholder="选择步骤"
                    data={[
                      { value: '__new__', label: '新建步骤' },
                      ...(destinations || []).map((item) => ({
                        value: item.id,
                        label: item.label,
                      })),
                    ]}
                    onChange={(value) => {
                      if (!value) return;
                      onMove(attachment.id, value === '__new__' ? undefined : value);
                      setMovingId(undefined);
                    }}
                  />
                )}
                {onReturn && (
                  <Button
                    type="button"
                    variant="subtle"
                    size="compact-xs"
                    disabled={busy}
                    onClick={() => onReturn(attachment.id)}
                  >
                    移回顶部
                  </Button>
                )}
                <ActionIcon
                  type="button"
                  pos="absolute"
                  top={5}
                  right={5}
                  variant="filled"
                  color="gray"
                  size={36}
                  radius="xl"
                  aria-label={`移除图片或文件 ${index + 1}：${attachment.name}`}
                  disabled={busy}
                  onClick={() => onChange(files.filter((item) => item.id !== attachment.id))}
                >
                  <X size={15} />
                </ActionIcon>
              </Stack>
            </Paper>
          ))}
        </SimpleGrid>
      )}
      {error && (
        <Text c="red" size="sm" role="alert">
          {error}
        </Text>
      )}
      {cropping && (
        <ImageCropDialog
          key={`${cropping.attachmentId || 'new'}-${cropping.index}`}
          file={cropping.selected[cropping.index]}
          progress={
            cropping.attachmentId
              ? undefined
              : `${cropping.selected.slice(0, cropping.index + 1).filter((file) => file.type.startsWith('image/')).length} / ${cropping.selected.filter((file) => file.type.startsWith('image/')).length}`
          }
          onApply={finishCrop}
          onOriginal={() => finishCrop()}
          onClose={() => setCropping(undefined)}
        />
      )}
    </Stack>
  );
}
