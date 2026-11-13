import {
  ActionIcon,
  Button,
  Checkbox,
  Chip,
  Collapse,
  Fieldset,
  Group,
  MultiSelect,
  NumberInput,
  Paper,
  Progress,
  SegmentedControl,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Plus,
  ScanText,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useRef, useState, type SetStateAction } from 'react';
import { useEditorDraft } from '../hooks/useEditorDraft';
import { EditorSheet } from './EditorSheet';
import { recordAttachments } from '../attachments';
import { categoryOptions, parseTags } from '../categories';
import { recognizeDocument } from '../ocr';
import { parseRelatedRecordKey, relatedRecordKey } from '../relatedRecords';
import { monthDayForRepeat } from '../recurrence';
import { getAttachmentFiles } from '../storage/database';
import { AttachmentPicker } from './AttachmentPicker';
import type {
  AddMode,
  Attachment,
  DocumentItem,
  DraftAttachment,
  PendingAttachment,
  Recipe,
  RelatedRecordRef,
  TaskItem,
  TaskPriority,
  TaskRepeat,
  TaskRepeatUnit,
  TaskOverduePolicy,
} from '../types';

type SavedItem = Recipe | DocumentItem | TaskItem;
interface Props {
  open: boolean;
  mode: AddMode;
  initialItem?: SavedItem;
  onClose: () => void;
  onSave: (item: SavedItem, files: PendingAttachment[]) => Promise<void>;
  relatedRecordOptions?: { value: string; label: string }[];
  defaultRelatedRecord?: RelatedRecordRef;
  defaultTask?: { title: string; dueDate?: string };
}
interface DraftStep {
  id: string;
  text: string;
  attachments: DraftAttachment[];
}
const metadata = ({ id, name, type }: DraftAttachment): Attachment => ({ id, name, type });
const labels: Record<AddMode, string> = {
  recipes: '记一道菜',
  documents: '保存资料',
  tasks: '新建待办',
};

function parseIngredients(value: string): string[] {
  return value
    .split(/\r?\n|[，,、]+/)
    .map((ingredient) => ingredient.trim())
    .filter(Boolean);
}

export function AddRecordSheet(props: Props) {
  return props.open ? (
    <RecordEditor
      key={
        props.mode +
        ':' +
        (props.initialItem?.id || 'new') +
        ':' +
        (props.defaultRelatedRecord?.id || '')
      }
      {...props}
    />
  ) : null;
}
function initialDraft(
  initialItem?: SavedItem,
  defaultRelatedRecord?: RelatedRecordRef,
  defaultTask?: { title: string; dueDate?: string },
) {
  const task = initialItem && 'completed' in initialItem ? initialItem : undefined;
  const record = initialItem && !('completed' in initialItem) ? initialItem : undefined;
  return {
    title: initialItem?.title || defaultTask?.title || '',
    detail: initialItem
      ? 'description' in initialItem
        ? initialItem.description
        : initialItem.notes
      : '',
    category: initialItem?.category || '',
    ingredients:
      initialItem && 'ingredients' in initialItem ? initialItem.ingredients.join('\n') : '',
    tags: (initialItem?.tags || []).join('，'),
    dueDate: task?.dueDate || defaultTask?.dueDate || '',
    expiryDate: record && 'expiryDate' in record ? record.expiryDate || '' : '',
    ocrText: record && 'ocrText' in record ? record.ocrText || '' : '',
    priority: (task?.priority || '普通') as TaskPriority,
    repeat: (task?.repeat || '不重复') as TaskRepeat,
    repeatInterval: task?.repeatInterval || 1,
    repeatUnit: (task?.repeatUnit || '天') as TaskRepeatUnit,
    repeatWeekdays: (task?.repeatWeekdays || []).map(String),
    repeatMonthDay: task ? monthDayForRepeat(task.dueDate || '', task.repeatMonthDay) : 1,
    repeatEndDate: task?.repeatEndDate || '',
    overduePolicy: (task?.overduePolicy || '按原计划顺延') as TaskOverduePolicy,
    important: record && 'important' in record ? record.important : false,
    favorite: record && 'ingredients' in record ? !!record.favorite : false,
    relatedRecord: (task?.relatedRecord
      ? relatedRecordKey(task.relatedRecord)
      : defaultRelatedRecord
        ? relatedRecordKey(defaultRelatedRecord)
        : null) as string | null,
    files: record ? (recordAttachments(record) as DraftAttachment[]) : ([] as DraftAttachment[]),
    steps: (record?.steps?.map((step) => ({ ...step, attachments: [...step.attachments] })) ||
      []) as DraftStep[],
  };
}
function RecordEditor({
  mode,
  initialItem,
  onClose,
  onSave,
  relatedRecordOptions = [],
  defaultRelatedRecord,
  defaultTask,
}: Props) {
  const draft = useEditorDraft(
    mode + ':' + (initialItem?.id || 'new') + ':' + (defaultRelatedRecord?.id || ''),
    initialDraft(initialItem, defaultRelatedRecord, defaultTask),
    { initialItem, defaultRelatedRecord, defaultTask },
  );
  const {
    title,
    detail,
    category,
    ingredients,
    tags,
    dueDate,
    expiryDate,
    ocrText,
    priority,
    repeat,
    repeatInterval,
    repeatUnit,
    repeatWeekdays,
    repeatMonthDay,
    repeatEndDate,
    overduePolicy,
    important,
    favorite,
    relatedRecord,
    files,
    steps,
  } = draft.value;
  const setTitle = (next: SetStateAction<typeof title>) => draft.setField('title', next);
  const setDetail = (next: SetStateAction<typeof detail>) => draft.setField('detail', next);
  const setCategory = (next: SetStateAction<typeof category>) => draft.setField('category', next);
  const setIngredients = (next: SetStateAction<typeof ingredients>) =>
    draft.setField('ingredients', next);
  const setTags = (next: SetStateAction<typeof tags>) => draft.setField('tags', next);
  const setDueDate = (next: SetStateAction<typeof dueDate>) => draft.setField('dueDate', next);
  const setExpiryDate = (next: SetStateAction<typeof expiryDate>) =>
    draft.setField('expiryDate', next);
  const setOcrText = (next: SetStateAction<typeof ocrText>) => draft.setField('ocrText', next);
  const setPriority = (next: SetStateAction<typeof priority>) => draft.setField('priority', next);
  const setRepeat = (next: SetStateAction<typeof repeat>) => draft.setField('repeat', next);
  const setRepeatInterval = (next: SetStateAction<typeof repeatInterval>) =>
    draft.setField('repeatInterval', next);
  const setRepeatUnit = (next: SetStateAction<typeof repeatUnit>) =>
    draft.setField('repeatUnit', next);
  const setRepeatWeekdays = (next: SetStateAction<typeof repeatWeekdays>) =>
    draft.setField('repeatWeekdays', next);
  const setRepeatMonthDay = (next: SetStateAction<typeof repeatMonthDay>) =>
    draft.setField('repeatMonthDay', next);
  const setRepeatEndDate = (next: SetStateAction<typeof repeatEndDate>) =>
    draft.setField('repeatEndDate', next);
  const setOverduePolicy = (next: SetStateAction<typeof overduePolicy>) =>
    draft.setField('overduePolicy', next);
  const setImportant = (next: SetStateAction<typeof important>) =>
    draft.setField('important', next);
  const setFavorite = (next: SetStateAction<typeof favorite>) => draft.setField('favorite', next);
  const setRelatedRecord = (next: SetStateAction<typeof relatedRecord>) =>
    draft.setField('relatedRecord', next);
  const setFiles = (next: SetStateAction<typeof files>) => draft.setField('files', next);
  const setSteps = (next: SetStateAction<typeof steps>) => draft.setField('steps', next);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(false);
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
  async function runOcr() {
    const attachment = files.find((file) => file.type.startsWith('image/'));
    if (!attachment) {
      setError('请先添加或拍摄一张资料图片。');
      return;
    }
    setOcrRunning(true);
    setOcrProgress(0);
    setError('');
    try {
      const file = attachment.file || (await getAttachmentFiles([attachment]))[0]?.file;
      if (!file) throw new Error('missing image');
      const text = await recognizeDocument(file, (progress) => setOcrProgress(progress.progress));
      if (!text) {
        setError('没有识别到文字，可以换一张更清晰、光线更均匀的图片。');
        return;
      }
      setOcrText((current) => [current.trim(), text].filter(Boolean).join('\n\n'));
    } catch {
      setError('文字识别失败，请检查图片和设备存储空间后重试。');
    } finally {
      setOcrRunning(false);
    }
  }
  async function submit() {
    if (!title.trim() || savingRef.current || attachmentBusy || !draft.ready) return;
    if (mode === 'tasks' && repeat !== '不重复' && !dueDate) {
      setError('重复待办需要设置首次截止日期。');
      return;
    }
    if (repeatEndDate && dueDate && repeatEndDate < dueDate) {
      setError('重复结束日期不能早于首次截止日期。');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      const base = {
        id: initialItem?.id || crypto.randomUUID(),
        title: title.trim(),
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
          cookingRecords:
            initialItem && 'ingredients' in initialItem ? initialItem.cookingRecords : undefined,
          date: initialItem && !('completed' in initialItem) ? initialItem.date : '刚刚',
        };
      else if (mode === 'documents')
        item = {
          ...base,
          ...content,
          description: detail.trim(),
          category: category.trim() || '其他',
          important,
          expiryDate: expiryDate || undefined,
          ocrText: ocrText.trim() || undefined,
          date: initialItem && !('completed' in initialItem) ? initialItem.date : '刚刚',
          isImage: files[0]?.type.startsWith('image/'),
        };
      else
        item = {
          ...base,
          notes: detail.trim(),
          category: category.trim() || '生活',
          tags: content.tags,
          dueDate: dueDate || undefined,
          priority,
          repeat: repeat === '不重复' ? undefined : repeat,
          repeatInterval: repeat === '自定义' ? repeatInterval : undefined,
          repeatUnit: repeat === '自定义' ? repeatUnit : undefined,
          repeatWeekdays:
            repeat === '每周' || (repeat === '自定义' && repeatUnit === '周')
              ? repeatWeekdays.map(Number)
              : undefined,
          repeatMonthDay:
            repeat === '每月' || (repeat === '自定义' && repeatUnit === '月')
              ? repeatMonthDay
              : undefined,
          repeatEndDate: repeat === '不重复' ? undefined : repeatEndDate || undefined,
          repeatAnchorDate:
            repeat === '不重复'
              ? undefined
              : initialItem && 'completed' in initialItem
                ? initialItem.repeatAnchorDate || initialItem.dueDate || dueDate
                : dueDate,
          overduePolicy: repeat === '不重复' ? undefined : overduePolicy,
          relatedRecord: parseRelatedRecordKey(relatedRecord),
          completed: initialItem && 'completed' in initialItem ? initialItem.completed : false,
          completedAt:
            initialItem && 'completed' in initialItem ? initialItem.completedAt : undefined,
          generatedFromTaskId:
            initialItem && 'completed' in initialItem ? initialItem.generatedFromTaskId : undefined,
        };
      const newFiles = [...files, ...keptSteps.flatMap((step) => step.attachments)].filter(
        (attachment): attachment is PendingAttachment => !!attachment.file,
      );
      await onSave(item, mode === 'tasks' ? [] : newFiles);
      await draft.complete();
    } catch {
      setError('保存失败，内容已保留。请检查设备存储空间后重试。');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  const close = () => {
    if (!savingRef.current && !ocrRunning && !attachmentBusy && draft.ready)
      void draft.close(onClose);
  };
  return (
    <EditorSheet
      draft={draft}
      onSave={() => void submit()}
      saveLabel={initialItem ? '保存修改' : '保存'}
      canSave={!!title.trim() && !attachmentBusy}
      busy={saving || ocrRunning || attachmentBusy}
      error={error}
      onClose={close}
      title={
        <Stack gap={0}>
          <Title order={3} id="add-title">
            {initialItem
              ? mode === 'recipes'
                ? '编辑菜谱'
                : mode === 'documents'
                  ? '编辑资料'
                  : '编辑待办'
              : labels[mode]}
          </Title>
        </Stack>
      }
    >
      <Fieldset disabled={saving || ocrRunning || !draft.ready} variant="unstyled">
        <Stack gap="md">
          <TextInput
            data-autofocus={mode === 'tasks' ? true : undefined}
            required
            label={mode === 'recipes' ? '菜名' : mode === 'documents' ? '资料名称' : '要做什么'}
            value={title}
            onChange={(e) => setTitle(e.currentTarget.value)}
            placeholder={
              mode === 'recipes'
                ? '例如：番茄炒蛋'
                : mode === 'documents'
                  ? '例如：冰箱电子发票'
                  : '例如：预约洗牙'
            }
            radius="md"
          />
          {mode !== 'tasks' && (
            <AttachmentPicker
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
              onMove={initialItem ? moveAttachmentToStep : undefined}
              imagesOnly={mode === 'recipes'}
              enableCamera
              showHint={false}
              label={mode === 'recipes' ? '添加照片' : '图片或文件'}
            />
          )}

          {mode === 'tasks' && (
            <TextInput
              type="date"
              label="截止日期（可选）"
              value={dueDate}
              onInput={(e) => {
                const value = e.currentTarget.value;
                setDueDate(value);
                if (value) setRepeatMonthDay(monthDayForRepeat(value));
              }}
              onChange={(e) => {
                const value = e.currentTarget.value;
                setDueDate(value);
                if (value) setRepeatMonthDay(monthDayForRepeat(value));
              }}
              radius="md"
            />
          )}
          {mode === 'tasks' && (
            <>
              <Textarea
                label="备注"
                value={detail}
                onChange={(e) => setDetail(e.currentTarget.value)}
                minRows={2}
                autosize
                radius="md"
              />
              <Button
                type="button"
                variant="light"
                color="gray"
                leftSection={<SlidersHorizontal size={17} />}
                rightSection={
                  <ChevronDown
                    size={17}
                    style={{ transform: advancedOpen ? 'rotate(180deg)' : undefined }}
                  />
                }
                justify="space-between"
                onClick={() => setAdvancedOpen((value) => !value)}
                aria-expanded={advancedOpen}
              >
                更多设置
              </Button>
              <Collapse expanded={advancedOpen}>
                <Stack gap="md">
                  <Select
                    label="分类"
                    value={category}
                    onChange={(value) => setCategory(value || '')}
                    data={categoryOptions(mode, category)}
                    allowDeselect={false}
                  />
                  <TextInput
                    label="标签"
                    value={tags}
                    onChange={(e) => setTags(e.currentTarget.value)}
                  />
                  <>
                    <Select
                      label="关联菜谱或资料（可选）"
                      placeholder="选择关联内容"
                      value={relatedRecord}
                      onChange={setRelatedRecord}
                      data={relatedRecordOptions}
                      searchable
                      clearable
                    />
                    <Fieldset legend="优先级" variant="unstyled">
                      <SegmentedControl
                        fullWidth
                        color="blue"
                        value={priority}
                        onChange={(value) => setPriority(value as TaskPriority)}
                        data={['普通', '重要', '紧急']}
                      />
                    </Fieldset>
                    <Select
                      label="重复方式"
                      value={repeat}
                      onChange={(value) => {
                        const nextRepeat = (value || '不重复') as TaskRepeat;
                        setRepeat(nextRepeat);
                        if (nextRepeat === '每月' && dueDate)
                          setRepeatMonthDay(monthDayForRepeat(dueDate));
                      }}
                      data={['不重复', '每天', '每周', '每月', '自定义']}
                      allowDeselect={false}
                      radius="md"
                    />
                    {repeat === '自定义' && (
                      <Group grow align="flex-start">
                        <NumberInput
                          label="间隔"
                          value={repeatInterval}
                          onChange={(value) => setRepeatInterval(Math.max(1, Number(value) || 1))}
                          min={1}
                          max={365}
                          allowDecimal={false}
                        />
                        <Select
                          label="周期单位"
                          value={repeatUnit}
                          onChange={(value) => setRepeatUnit((value || '天') as TaskRepeatUnit)}
                          data={['天', '周', '月']}
                          allowDeselect={false}
                        />
                      </Group>
                    )}
                    {(repeat === '每周' || (repeat === '自定义' && repeatUnit === '周')) && (
                      <MultiSelect
                        label="在星期几重复"
                        description="不选择时沿用首次截止日期的星期"
                        value={repeatWeekdays}
                        onChange={setRepeatWeekdays}
                        data={[
                          { value: '1', label: '周一' },
                          { value: '2', label: '周二' },
                          { value: '3', label: '周三' },
                          { value: '4', label: '周四' },
                          { value: '5', label: '周五' },
                          { value: '6', label: '周六' },
                          { value: '0', label: '周日' },
                        ]}
                      />
                    )}
                    {(repeat === '每月' || (repeat === '自定义' && repeatUnit === '月')) && (
                      <NumberInput
                        label="每月日期"
                        description="月份天数不足时使用当月最后一天"
                        value={repeatMonthDay}
                        onChange={(value) =>
                          setRepeatMonthDay(Math.min(31, Math.max(1, Number(value) || 1)))
                        }
                        min={1}
                        max={31}
                        allowDecimal={false}
                      />
                    )}
                    {repeat !== '不重复' && (
                      <>
                        <TextInput
                          type="date"
                          label="重复结束日期（可选）"
                          value={repeatEndDate}
                          onInput={(event) => setRepeatEndDate(event.currentTarget.value)}
                          onChange={(event) => setRepeatEndDate(event.currentTarget.value)}
                          min={dueDate || undefined}
                        />
                        <Select
                          label="逾期后的下一次"
                          value={overduePolicy}
                          onChange={(value) =>
                            setOverduePolicy((value || '按原计划顺延') as TaskOverduePolicy)
                          }
                          data={['按原计划顺延', '从完成日期顺延']}
                          allowDeselect={false}
                        />
                      </>
                    )}
                  </>
                </Stack>
              </Collapse>
            </>
          )}
          {mode !== 'tasks' && (
            <>
              {mode === 'recipes' && (
                <Textarea
                  label="食材"
                  value={ingredients}
                  onChange={(e) => setIngredients(e.currentTarget.value)}
                  placeholder={'一行一种，例如：\n鸡蛋 2 个\n番茄 300 克'}
                  autosize
                  minRows={2}
                  radius="md"
                />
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
              <Stack gap="sm" component="section" aria-label="步骤编辑">
                {visibleSteps.map((step, index) => (
                  <Stack gap="sm" key={step.id}>
                    {(steps.length > 1 ||
                      (steps.length > 0 &&
                        (mode === 'documents' || step.attachments.length > 0))) && (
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
                        steps.length > 1
                          ? `步骤 ${index + 1}`
                          : mode === 'recipes'
                            ? '做法'
                            : '操作步骤'
                      }
                      value={step.text}
                      onChange={(e) =>
                        setSteps(
                          visibleSteps.map((item) =>
                            item.id === step.id ? { ...item, text: e.currentTarget.value } : item,
                          ),
                        )
                      }
                      placeholder="写下做法，可以分行记录"
                      autosize
                      minRows={2}
                      radius="md"
                    />
                    {steps.length > 0 &&
                      (mode === 'documents' ||
                        !!initialItem ||
                        step.attachments.length > 0 ||
                        steps.length > 1) && (
                        <AttachmentPicker
                          files={step.attachments}
                          onBusyChange={(busy) => pickerBusy(step.id, busy)}
                          imagesOnly={mode === 'recipes'}
                          label={mode === 'recipes' ? '添加步骤图片' : '添加步骤附件'}
                          showHint={false}
                          onReturn={(attachmentId) => returnAttachment(step.id, attachmentId)}
                          onChange={(attachments) =>
                            setSteps(
                              steps.map((item) =>
                                item.id === step.id ? { ...item, attachments } : item,
                              ),
                            )
                          }
                        />
                      )}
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
                {mode === 'documents' && (
                  <TextInput
                    type="date"
                    label="到期日期或保修期（可选）"
                    value={expiryDate}
                    onInput={(e) => setExpiryDate(e.currentTarget.value)}
                    onChange={(e) => setExpiryDate(e.currentTarget.value)}
                    radius="md"
                  />
                )}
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
                <TextInput
                  label="标签（可选）"
                  value={tags}
                  onChange={(e) => setTags(e.currentTarget.value)}
                  placeholder="用逗号分隔"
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
                {mode === 'documents' && (
                  <Checkbox
                    checked={important}
                    onChange={(e) => setImportant(e.currentTarget.checked)}
                    label="标记为重要资料"
                    radius="sm"
                  />
                )}
              </Stack>
              {mode === 'documents' &&
                (ocrText || files.some((file) => file.type.startsWith('image/'))) && (
                  <Paper withBorder radius="lg" p="md">
                    <Stack gap="sm">
                      <Button
                        type="button"
                        variant="light"
                        leftSection={<ScanText size={18} />}
                        loading={ocrRunning}
                        disabled={!files.some((file) => file.type.startsWith('image/'))}
                        onClick={() => void runOcr()}
                      >
                        识别首张图片文字
                      </Button>
                      {ocrRunning && (
                        <Progress
                          value={Math.round(ocrProgress * 100)}
                          animated
                          aria-label={`文字识别进度 ${Math.round(ocrProgress * 100)}%`}
                        />
                      )}
                      {(ocrText || ocrRunning) && (
                        <Textarea
                          label="识别文字（可编辑，会参与搜索）"
                          value={ocrText}
                          onChange={(event) => setOcrText(event.currentTarget.value)}
                          minRows={5}
                          autosize
                        />
                      )}
                    </Stack>
                  </Paper>
                )}
            </>
          )}
        </Stack>
      </Fieldset>
    </EditorSheet>
  );
}
