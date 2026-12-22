import { Modal } from './BackLayers';
import { Button, Checkbox, Group, Progress, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { useEffect, useRef, useState } from 'react';
import { recognizeImages, type RecognizedPage } from '../ocr';
import { parseRecipeText, type RecipeText } from '../recognizedText';
import type { DraftAttachment } from '../types';
import { AttachmentPreview } from './AttachmentPreview';
import { LocalPreview } from './AttachmentPicker';

interface Props {
  images: DraftAttachment[];
  recipeTitle?: string;
  onClose: () => void;
  onApply: (pages: string[], recipe?: RecipeText) => void;
}

export function ImageRecognition({ images, recipeTitle, onClose, onApply }: Props) {
  const recipe = recipeTitle !== undefined;
  const [selected, setSelected] = useState(() => images.map((file) => file.id));
  const [progress, setProgress] = useState<{ index: number; percent: number }>();
  const [pages, setPages] = useState<RecognizedPage[]>();
  const [suggestion, setSuggestion] = useState<RecipeText>();
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  function close() {
    controller.current?.abort();
    onClose();
  }
  async function run() {
    if (controller.current || !selected.length) return;
    const request = new AbortController();
    controller.current = request;
    setProgress({ index: 0, percent: 0 });
    setError('');
    try {
      const result = await recognizeImages(
        images.filter((file) => selected.includes(file.id)),
        request.signal,
        (index, percent) => setProgress({ index, percent }),
      );
      if (request.signal.aborted) return;
      if (!result.some((page) => page.text)) {
        setError(
          result.every((page) => page.failed)
            ? '图片读取失败，请更换图片后重试。'
            : '没有识别到文字，请选择更清晰的图片。',
        );
        return;
      }
      if (recipe) {
        const parsed = parseRecipeText(result.map((page) => page.text).join('\n'));
        setSuggestion({ ...parsed, title: recipeTitle.trim() || parsed.title });
      }
      setPages(result);
    } catch {
      if (!request.signal.aborted) setError('无法启动本地识别，请检查识别资源是否已加载后重试。');
    } finally {
      controller.current = null;
      if (!request.signal.aborted) setProgress(undefined);
    }
  }
  return (
    <Modal
      opened
      onClose={close}
      title={pages ? '校对识别结果' : recipe ? '识别菜谱截图' : '识别图片文字'}
      centered
      size="lg"
      zIndex={400}
      closeOnClickOutside={false}
      closeButtonProps={{ 'aria-label': '关闭识别' }}
    >
      <Stack gap="md">
        {progress ? (
          <Stack role="status">
            <Text>
              正在本机识别第 {progress.index + 1} / {selected.length} 张
            </Text>
            <Progress
              animated
              aria-label="文字识别进度"
              value={(progress.index * 100 + progress.percent) / selected.length}
            />
            <Button type="button" variant="light" onClick={close}>
              取消识别
            </Button>
          </Stack>
        ) : pages ? (
          <>
            {pages.some((page) => !page.text) && (
              <Text c="orange" size="sm" role="status">
                部分图片未识别到文字，请核对后补充。
              </Text>
            )}
            {suggestion ? (
              <>
                <Text size="sm" c="dimmed">
                  请核对菜名、用量和顺序。食材与步骤会追加到已有内容中，重复行将跳过。
                </Text>
                <TextInput
                  label="菜名"
                  value={suggestion.title}
                  onChange={(e) => setSuggestion({ ...suggestion, title: e.currentTarget.value })}
                />
                <Textarea
                  autosize
                  minRows={2}
                  maxRows={6}
                  label="食材（一行一种）"
                  value={suggestion.ingredients}
                  onChange={(e) =>
                    setSuggestion({ ...suggestion, ingredients: e.currentTarget.value })
                  }
                />
                <Textarea
                  autosize
                  minRows={3}
                  maxRows={8}
                  label="步骤（一行一步）"
                  value={suggestion.steps}
                  onChange={(e) => setSuggestion({ ...suggestion, steps: e.currentTarget.value })}
                />
                <details className="editor-options">
                  <summary>查看识别原文</summary>
                  {pages.map((page, i) => (
                    <Text
                      size="sm"
                      key={i}
                      style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                    >
                      {i + 1}. {page.name}
                      {'\n'}
                      {page.text || '未识别到文字'}
                    </Text>
                  ))}
                </details>
              </>
            ) : (
              <>
                <Text size="sm" c="dimmed">
                  文字会添加到资料中，方便搜索。清空某一页可跳过该页。
                </Text>
                {pages.map((page, i) => (
                  <Textarea
                    key={i}
                    label={i + 1 + '. ' + page.name}
                    autosize
                    minRows={2}
                    maxRows={7}
                    placeholder={page.failed ? '图片读取失败' : '未识别到文字'}
                    value={page.text}
                    onChange={(e) =>
                      setPages(
                        pages.map((p, index) =>
                          index === i ? { ...p, text: e.currentTarget.value } : p,
                        ),
                      )
                    }
                  />
                ))}
              </>
            )}
            <Group grow>
              <Button
                type="button"
                variant="default"
                onClick={() => {
                  setPages(undefined);
                  setSuggestion(undefined);
                }}
              >
                重新选图
              </Button>
              <Button
                type="button"
                disabled={
                  suggestion
                    ? !Object.values(suggestion).some((value) => value.trim())
                    : !pages.some((p) => p.text.trim())
                }
                onClick={() =>
                  onApply(
                    pages.map((page) => page.text),
                    suggestion,
                  )
                }
              >
                {recipe ? '填入菜谱' : '添加识别文字'}
              </Button>
            </Group>
          </>
        ) : (
          <>
            <Text size="sm" c="dimmed">
              按图片顺序在本机识别中文，图片不会上传。确认后才会填入。
            </Text>
            {images.map((image, index) => (
              <Group wrap="nowrap" key={image.id}>
                <div
                  style={{
                    width: 56,
                    height: 56,
                    flexShrink: 0,
                    overflow: 'hidden',
                    borderRadius: 8,
                  }}
                >
                  {image.file ? (
                    <LocalPreview file={image.file} />
                  ) : (
                    <AttachmentPreview id={image.id} enabled alt={image.name} />
                  )}
                </div>
                <Checkbox
                  style={{ overflowWrap: 'anywhere', minWidth: 0 }}
                  label={index + 1 + '. ' + image.name}
                  checked={selected.includes(image.id)}
                  onChange={(e) =>
                    setSelected(
                      e.currentTarget.checked
                        ? [...selected, image.id]
                        : selected.filter((id) => id !== image.id),
                    )
                  }
                />
              </Group>
            ))}
            {error && (
              <Text c="red" role="alert">
                {error}
              </Text>
            )}
            <Button type="button" disabled={!selected.length} onClick={() => void run()}>
              识别所选（{selected.length}）
            </Button>
          </>
        )}
      </Stack>
    </Modal>
  );
}
