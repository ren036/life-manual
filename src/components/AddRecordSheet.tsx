import { WarrantyFields } from './WarrantyFields';
import { cleanWarranty, validWarranty } from '../documentCabinet';
import { EditConflict } from '../storage/revisions';
import { screenshotTitle } from '../recipes';
import {
  ActionIcon,
  Button,
  Checkbox,
  Chip,
  Fieldset,
  Group,
  NativeSelect,
  Stack,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { ArrowDown, ArrowUp, Plus, ScanText, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState, type SetStateAction } from 'react';
import { useEditorDraft } from '../hooks/useEditorDraft';
import { EditorSheet } from './EditorSheet';
import { recordAttachments } from '../attachments';
import { categoryOptions, parseTags, tagLimit } from '../categories';
import { ImageRecognition } from './ImageRecognition';
import { appendRecognizedText, newLines, type RecipeText } from '../recognizedText';
import { AttachmentPicker } from './AttachmentPicker';
import type {
  AddMode,
  Warranty,
  Attachment,
  DocumentItem,
  DraftAttachment,
  PendingAttachment,
  Recipe,
} from '../types';

type SavedItem = Recipe | DocumentItem;
interface Props {
  open: boolean;
  mode: AddMode;
  initialItem?: SavedItem;
  initialCategory?: string;
  onClose: () => void;
  onSave: (item: SavedItem, files: PendingAttachment[]) => Promise<void>;
}
interface DraftStep {
  id: string;
  text: string;
  attachments: DraftAttachment[];
}
const metadata = ({ id, name, type }: DraftAttachment): Attachment => ({ id, name, type });
const labels: Record<AddMode, string> = {
  recipes: '记菜谱',
  documents: '存资料',
};

function parseIngredients(value: string): string[] {
  return value
    .split(/\r?\n|[，,、]+/)
    .map((ingredient) => ingredient.trim())
    .filter(Boolean);
}

export function AddRecordSheet(props: Props) {
  return props.open ? (
    <RecordEditor key={props.mode + ':' + (props.initialItem?.id || 'new')} {...props} />
  ) : null;
}

const sensitive = (category: string) => ['证件资料', '医疗健康'].includes(category);
function initialDraft(record?: SavedItem, initialCategory = '') {
  const doc = record && 'important' in record ? record : undefined;
  return {
    title: record?.title || '',
    detail: record ? ('description' in record ? record.description : record.notes) : '',
    category: record?.category || initialCategory,
    masked: record ? !!doc?.masked : sensitive(initialCategory),
    pinned: !!doc?.pinned,
    warranty: doc?.warranty ?? ({} as Warranty),
    ingredients: record && 'ingredients' in record ? record.ingredients.join('\n') : '',
    tags: (record?.tags || []).join('，'),
    expiryDate: record && 'expiryDate' in record ? record.expiryDate || '' : '',
    ocrText: record && 'ocrText' in record ? record.ocrText || '' : '',
    important: record && 'important' in record ? record.important : false,
    coverId: record && 'ingredients' in record ? record.coverId : undefined,
    favorite: record && 'ingredients' in record ? !!record.favorite : false,
    files: record ? (recordAttachments(record) as DraftAttachment[]) : ([] as DraftAttachment[]),
    steps: (record?.steps?.map((step) => ({ ...step, attachments: [...step.attachments] })) ||
      []) as DraftStep[],
  };
}
function RecordEditor({ mode, initialItem, initialCategory, onClose, onSave }: Props) {
  // 保留旧草稿键末尾的分隔符及版本对象，以便继续编辑升级前的草稿。
  const draft = useEditorDraft(
    mode + ':' + (initialItem?.id || 'new') + ':',
    initialDraft(initialItem, initialCategory),
    { initialItem },
    initialItem ? { store: mode, id: initialItem.id } : undefined,
  );
  const {
    title,
    detail,
    category,
    ingredients,
    tags,
    expiryDate,
    ocrText,
    important,
    masked = false,
    pinned = false,
    warranty = {},
    favorite,
    coverId,
    files,
    steps,
  } = draft.value;
  const isNewRecipe = mode === 'recipes' && !initialItem;
  const fallbackTitle = useMemo(() => {
    const first = files[0] ?? steps.find((step) => step.attachments.length)?.attachments[0];
    return isNewRecipe && first ? screenshotTitle(first.name) : '';
  }, [isNewRecipe, files, steps]);
  const recipeDetails = useRef<HTMLDetailsElement>(null);
  const moreOptions = useRef<HTMLDetailsElement>(null);
  const setTitle = (next: SetStateAction<typeof title>) => draft.setField('title', next);
  const setDetail = (next: SetStateAction<typeof detail>) => draft.setField('detail', next);
  const setCategory = (next: SetStateAction<typeof category>) => draft.setField('category', next);
  const setIngredients = (next: SetStateAction<typeof ingredients>) =>
    draft.setField('ingredients', next);
  const setTags = (next: SetStateAction<typeof tags>) => draft.setField('tags', next);
  const setExpiryDate = (next: SetStateAction<typeof expiryDate>) =>
    draft.setField('expiryDate', next);
  const setOcrText = (next: SetStateAction<typeof ocrText>) => draft.setField('ocrText', next);
  const setImportant = (next: SetStateAction<typeof important>) =>
    draft.setField('important', next);
  const setFavorite = (next: SetStateAction<typeof favorite>) => draft.setField('favorite', next);
  const setFiles = (next: SetStateAction<typeof files>) => draft.setField('files', next);
  const setSteps = (next: SetStateAction<typeof steps>) => draft.setField('steps', next);
  const [ocrOpen, setOcrOpen] = useState(false);
  const images = [...files, ...steps.flatMap((step) => step.attachments)].filter((file) =>
    file.type.startsWith('image/'),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [emptyStep] = useState<DraftStep>(() => ({
    id: crypto.randomUUID(),
    text: '',
    attachments: [],
  }));
  const visibleSteps = mode === 'recipes' && !steps.length ? [emptyStep] : steps;
  const [busyPickers, setBusyPickers] = useState<Set<string>>(new Set());
  const savingRef = useRef(false);
  const attachmentBusy = busyPickers.size > 0;
  function pickerBusy(key: string, busy: boolean) {
    setBusyPickers((current) => {
      if (current.has(key) === busy) return current;
      const next = new Set(current);
      if (busy) next.add(key);
      else next.delete(key);
      return next;
    });
  }
  function moveStep(index: number, direction: number) {
    setSteps((current) => {
      const next = [...current];
      [next[index], next[index + direction]] = [next[index + direction], next[index]];
      return next;
    });
  }
  function moveAttachmentToStep(attachmentId: string, stepId?: string) {
    const attachment = files.find((file) => file.id === attachmentId);
    if (!attachment || (stepId && !steps.some((step) => step.id === stepId))) return;
    if (mode === 'documents' && moreOptions.current) moreOptions.current.open = true;
    if (mode === 'recipes' && recipeDetails.current) recipeDetails.current.open = true;
    if (coverId === attachmentId) draft.setField('coverId', undefined);
    const destinationId = stepId || crypto.randomUUID();
    setSteps((current) =>
      stepId
        ? current.map((step) =>
            step.id === stepId ? { ...step, attachments: [...step.attachments, attachment] } : step,
          )
        : [...current, { id: destinationId, text: '', attachments: [attachment] }],
    );
    setFiles((current) => current.filter((file) => file.id !== attachmentId));
  }
  function returnAttachment(stepId: string, attachmentId: string) {
    const attachment = steps
      .find((step) => step.id === stepId)
      ?.attachments.find((file) => file.id === attachmentId);
    if (!attachment) return;
    setFiles((current) => [...current, attachment]);
    setSteps((current) =>
      current.map((step) =>
        step.id === stepId
          ? { ...step, attachments: step.attachments.filter((file) => file.id !== attachmentId) }
          : step,
      ),
    );
  }
  function applyRecognition(pages: string[], recipe?: RecipeText) {
    if (recipe) {
      if (recipe.title.trim()) setTitle(recipe.title.trim());
      const additions = newLines(
        parseIngredients(ingredients),
        parseIngredients(recipe.ingredients),
      );
      if (additions.length)
        setIngredients([ingredients.trim(), ...additions].filter(Boolean).join('\n'));
      const extra = newLines(
        steps.flatMap((step) => step.text.split('\n')),
        recipe.steps.split('\n'),
      );
      if (extra.length)
        setSteps([
          ...steps,
          ...extra.map((text) => ({ id: crypto.randomUUID(), text, attachments: [] })),
        ]);
      if (recipeDetails.current) recipeDetails.current.open = true;
    } else setOcrText((current) => appendRecognizedText(current, pages));
    setOcrOpen(false);
  }
  async function submit() {
    if (mode === 'documents' && !validWarranty(cleanWarranty(warranty))) {
      setError('请核对购买日期和价格，金额最多 12 位整数和 2 位小数。');
      return;
    }
    if (parseTags(tags).length > tagLimit) {
      setError('标签最多 ' + tagLimit + ' 个，请删减后保存。');
      if (moreOptions.current) moreOptions.current.open = true;
      return;
    }
    if (
      !(title.trim() || fallbackTitle) ||
      ocrOpen ||
      savingRef.current ||
      attachmentBusy ||
      !draft.ready
    )
      return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      const base = {
        id: initialItem?.id || crypto.randomUUID(),
        title: title.trim() || fallbackTitle,
        createdAt: initialItem?.createdAt ?? Date.now(),
      };
      const keptSteps = steps.filter((step) => step.text.trim() || step.attachments.length);
      const content = {
        tags: parseTags(tags),
        attachments: files.map(metadata),
        steps: keptSteps.map((step) => ({
          id: step.id,
          text: step.text.trim(),
          attachments: step.attachments.map(metadata),
        })),
        attachmentName: files[0]?.name,
        hasFile: files.length > 0,
      };
      let item: SavedItem;
      if (mode === 'recipes')
        item = {
          ...base,
          ...content,
          notes: detail.trim(),
          ingredients: parseIngredients(ingredients),
          category: category.trim() || '家常菜',
          favorite,
          coverId: files.some((file) => file.id === coverId) ? coverId : undefined,
          cookingRecords:
            initialItem && 'ingredients' in initialItem ? initialItem.cookingRecords : undefined,
          date: initialItem?.date ?? '刚刚',
        };
      else
        item = {
          ...base,
          ...content,
          description: detail.trim(),
          category: category.trim() || '其他',
          important,
          pinned: pinned || undefined,
          masked: masked || undefined,
          warranty: cleanWarranty(warranty),
          expiryDate: expiryDate || undefined,
          ocrText: ocrText.trim() || undefined,
          date: initialItem?.date ?? '刚刚',
          isImage: files[0]?.type.startsWith('image/'),
        };
      const newFiles = [...files, ...keptSteps.flatMap((step) => step.attachments)].filter(
        (attachment): attachment is PendingAttachment => !!attachment.file,
      );
      await onSave(item, newFiles);
      await draft.complete();
    } catch (error) {
      setError(
        error instanceof EditConflict
          ? error.message
          : '保存失败，内容已保留。请检查设备存储空间后重试。',
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  const close = () => {
    if (!savingRef.current && !ocrOpen && !attachmentBusy && draft.ready) void draft.close(onClose);
  };
  const stepEditor = (
    <Stack gap="sm" component="section" aria-label="步骤编辑">
      {visibleSteps.map((step, index) => (
        <Stack gap="sm" key={step.id}>
          {(steps.length > 1 ||
            (steps.length > 0 && (mode === 'documents' || step.attachments.length > 0))) && (
            <Group justify="space-between">
              <Group gap={5}>
                <ActionIcon
                  size={44}
                  type="button"
                  variant="default"
                  disabled={index === 0}
                  aria-label={`上移步骤 ${index + 1}`}
                  onClick={() => moveStep(index, -1)}
                >
                  <ArrowUp size={17} />
                </ActionIcon>
                <ActionIcon
                  size={44}
                  type="button"
                  variant="default"
                  disabled={index === steps.length - 1}
                  aria-label={`下移步骤 ${index + 1}`}
                  onClick={() => moveStep(index, 1)}
                >
                  <ArrowDown size={17} />
                </ActionIcon>
                <ActionIcon
                  size={44}
                  type="button"
                  variant="light"
                  color="red"
                  aria-label={`删除步骤 ${index + 1}`}
                  onClick={() => setSteps(steps.filter((item) => item.id !== step.id))}
                >
                  <Trash2 size={17} />
                </ActionIcon>
              </Group>
            </Group>
          )}
          <Textarea
            label={
              steps.length > 1 ? `步骤 ${index + 1}` : mode === 'recipes' ? '做法' : '操作步骤'
            }
            value={step.text}
            onChange={(e) =>
              setSteps(
                visibleSteps.map((item) =>
                  item.id === step.id ? { ...item, text: e.currentTarget.value } : item,
                ),
              )
            }
            placeholder={mode === 'recipes' ? '写下做法，可以分行记录' : '写下操作步骤'}
            autosize
            minRows={2}
            radius="md"
          />
          <AttachmentPicker
            files={step.attachments}
            onBusyChange={(busy) => pickerBusy(step.id, busy)}
            imagesOnly={mode === 'recipes'}
            enableCamera={mode === 'recipes'}
            label={mode === 'recipes' ? '添加步骤图片' : '添加步骤附件'}
            showHint={false}
            onReturn={(attachmentId) => returnAttachment(step.id, attachmentId)}
            onChange={(attachments) =>
              setSteps((current) =>
                (current.length ? current : [emptyStep]).map((item) =>
                  item.id === step.id ? { ...item, attachments } : item,
                ),
              )
            }
          />
        </Stack>
      ))}
      {(mode === 'documents' ||
        steps.some((step) => step.text.trim() || step.attachments.length)) && (
        <Button
          type="button"
          variant="subtle"
          leftSection={<Plus size={18} />}
          onClick={() =>
            setSteps([...steps, { id: crypto.randomUUID(), text: '', attachments: [] }])
          }
        >
          {mode === 'documents' && !steps.length ? '添加操作步骤' : '添加一步'}
        </Button>
      )}
    </Stack>
  );
  return (
    <EditorSheet
      draft={draft}
      onSave={() => void submit()}
      saveLabel={initialItem ? '保存修改' : mode === 'recipes' ? '保存菜谱' : '保存资料'}
      canSave={!!(title.trim() || fallbackTitle) && !attachmentBusy}
      busy={saving || attachmentBusy}
      suspended={ocrOpen || attachmentBusy}
      error={error}
      onClose={close}
      title={
        <Stack gap={0}>
          <Title order={3} id="add-title">
            {initialItem ? (mode === 'recipes' ? '编辑菜谱' : '编辑资料') : labels[mode]}
          </Title>
        </Stack>
      }
    >
      <Fieldset disabled={saving || ocrOpen || !draft.ready} variant="unstyled">
        <Stack gap="md">
          <TextInput
            required={!fallbackTitle}
            label={mode === 'recipes' ? '菜名' : '资料名称'}
            value={title}
            onChange={(e) => setTitle(e.currentTarget.value)}
            placeholder={
              fallbackTitle || (mode === 'recipes' ? '例如：番茄炒蛋' : '例如：冰箱电子发票')
            }
            description={fallbackTitle && !title.trim() ? '留空将使用默认菜名' : undefined}
            radius="md"
          />
          {mode === 'documents' && (
            <>
              <NativeSelect
                label="资料分类"
                data={categoryOptions('documents', initialItem?.category)}
                value={category || '其他'}
                onChange={(event) => {
                  const next = event.currentTarget.value;
                  setCategory(next);
                  if (!initialItem && sensitive(next)) draft.setField('masked', true);
                }}
              />
              <Group gap="md">
                <Checkbox
                  label="常用置顶"
                  checked={pinned}
                  onChange={(e) => draft.setField('pinned', e.currentTarget.checked)}
                />
                <Checkbox
                  label="重要资料"
                  checked={important}
                  onChange={(e) => setImportant(e.currentTarget.checked)}
                />
                <Checkbox
                  label="隐私遮挡"
                  checked={masked}
                  onChange={(e) => draft.setField('masked', e.currentTarget.checked)}
                />
              </Group>
              {masked && (
                <small className="mask-hint">
                  仅按标题和分类搜索，列表隐藏正文和缩略图。文件与备份未加密。
                </small>
              )}
            </>
          )}
          <AttachmentPicker
            scanTitle={mode === 'documents' ? title : undefined}
            files={files}
            onBusyChange={(busy) => pickerBusy('main', busy)}
            onChange={(next) => {
              setFiles(next);
              if (mode === 'documents' && !title.trim() && next[0]) {
                const filename = next[0].name.replace(/\.[^.]+$/, '');
                setTitle(
                  /^(IMG_|DSC|image|photo|capture)/i.test(filename)
                    ? '照片资料 · ' +
                        new Intl.DateTimeFormat('zh-CN', {
                          month: 'long',
                          day: 'numeric',
                        }).format(new Date())
                    : filename,
                );
              }
            }}
            destinations={steps.map((step, index) => ({
              id: step.id,
              label:
                '步骤 ' +
                (index + 1) +
                (step.text.trim() ? '：' + step.text.trim().slice(0, 20) : ''),
            }))}
            onMove={moveAttachmentToStep}
            imagesOnly={mode === 'recipes'}
            enableCamera
            showHint={false}
            label={mode === 'recipes' ? '照片或截图' : '图片或文件'}
            coverId={coverId}
            onCoverChange={mode === 'recipes' ? (id) => draft.setField('coverId', id) : undefined}
          />
          {images.length > 0 && (
            <Button
              type="button"
              variant="light"
              disabled={attachmentBusy}
              leftSection={<ScanText size={18} />}
              onClick={() => setOcrOpen(true)}
            >
              {mode === 'recipes' ? '识别菜谱截图' : '识别图片文字'}
            </Button>
          )}
          {ocrOpen && (
            <ImageRecognition
              images={images}
              recipeTitle={mode === 'recipes' ? title : undefined}
              onClose={() => setOcrOpen(false)}
              onApply={applyRecognition}
            />
          )}
          {mode === 'recipes' && (
            <details className="editor-options" ref={recipeDetails} open={!isNewRecipe}>
              <summary>{isNewRecipe ? '补充食材和做法' : '食材和做法'}</summary>
              <Stack gap="md">
                <Textarea
                  label="食材"
                  value={ingredients}
                  onChange={(e) => setIngredients(e.currentTarget.value)}
                  placeholder={'一行一种，例如：\n鸡蛋 2 个\n番茄 300 克'}
                  autosize
                  minRows={2}
                  radius="md"
                />
                {stepEditor}
              </Stack>
            </details>
          )}
          {mode === 'documents' && (
            <Textarea
              label="说明"
              value={detail}
              onChange={(e) => setDetail(e.currentTarget.value)}
              minRows={2}
              autosize
              radius="md"
            />
          )}
          {mode === 'documents' && (ocrText || images.length > 0) && (
            <details className="editor-options">
              <summary>{ocrText ? '查看或编辑识别文字' : '手动补充识别文字'}</summary>
              <Textarea
                label={masked ? '识别文字（遮挡时不参与搜索）' : '识别文字（可编辑，会参与搜索）'}
                value={ocrText}
                onChange={(event) => setOcrText(event.currentTarget.value)}
                minRows={4}
                autosize
              />
            </details>
          )}
          {mode === 'documents' && (
            <WarrantyFields
              category={category}
              value={warranty}
              onChange={(next) => draft.setField('warranty', next)}
              date={expiryDate}
              onDate={setExpiryDate}
            />
          )}
          <details className="editor-options" ref={moreOptions}>
            <summary>{mode === 'recipes' ? '备注、分类与收藏' : '标签与操作步骤'}</summary>
            <Stack gap="md">
              {mode === 'recipes' && (
                <Textarea
                  label="心得与备注"
                  value={detail}
                  onChange={(e) => setDetail(e.currentTarget.value)}
                  minRows={2}
                  autosize
                  radius="md"
                />
              )}
              <Stack gap="sm" component="section" aria-label="分类与标签">
                {mode === 'recipes' && (
                  <fieldset className="editor-categories">
                    <legend>分类</legend>
                    <Chip.Group
                      value={category || (mode === 'recipes' ? '家常菜' : '其他')}
                      onChange={setCategory}
                    >
                      <Group gap="xs">
                        {categoryOptions(mode, category).map((option) => (
                          <Chip key={option} value={option} size="sm">
                            {option}
                          </Chip>
                        ))}
                      </Group>
                    </Chip.Group>
                  </fieldset>
                )}
                <TextInput
                  label="标签（可选）"
                  value={tags}
                  onChange={(e) => setTags(e.currentTarget.value)}
                  placeholder="用逗号分隔，最多 12 个"
                  radius="md"
                />
                {mode === 'recipes' && (
                  <Checkbox
                    checked={favorite}
                    onChange={(e) => setFavorite(e.currentTarget.checked)}
                    label="收藏这道菜"
                    radius="sm"
                  />
                )}
              </Stack>
              {mode === 'documents' && stepEditor}
            </Stack>
          </details>
        </Stack>
      </Fieldset>
    </EditorSheet>
  );
}
