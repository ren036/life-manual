import { moodIcons, moods, noteDay, weatherOptions, type NoteStart } from '../journal';
import { localDateKey, daysFromDate } from '../dueDates';
import { parseTags, tagLimit } from '../categories';
import { optimizeAttachments } from '../imageCompression';
import { modals } from '@mantine/modals';
import { useNoteRecorder, durationLabel, type RecordedAudio } from '../hooks/useNoteRecorder';
import { NoteAudio } from './NoteAudio';
import { EditConflict } from '../storage/revisions';
import { AttachmentPicker } from './AttachmentPicker';
import {
  Button,
  Fieldset,
  Group,
  NativeSelect,
  Checkbox,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { Mic, MicOff, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Mood, NoteEntry, PendingAttachment, DraftAttachment } from '../types';
import { useEditorDraft } from '../hooks/useEditorDraft';
import { EditorSheet } from './EditorSheet';

interface SpeechResultEvent extends Event {
  resultIndex: number;
  results: {
    [index: number]: { [index: number]: { transcript: string }; isFinal: boolean };
    length: number;
  };
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface Props {
  start?: NoteStart;
  open: boolean;
  initialNote?: NoteEntry;
  onClose: () => void;
  onSave: (note: NoteEntry, files: PendingAttachment[]) => Promise<void>;
}
export function NoteSheet(props: Props) {
  return props.open ? <NoteEditor key={props.initialNote?.id || 'new'} {...props} /> : null;
}
function NoteEditor({ initialNote, start: quick, onClose, onSave }: Props) {
  const today = localDateKey();
  const draft = useEditorDraft(
    'note:' + (initialNote?.id || 'new'),
    {
      title: initialNote?.title || '',
      entryDate: initialNote ? noteDay(initialNote) : quick?.date || today,
      place: initialNote?.place ?? '',
      weather: initialNote?.weather ?? '',
      tags: initialNote?.tags?.join('，') ?? '',
      favorite: !!initialNote?.favorite,
      content: initialNote?.content || '',
      mood: (initialNote?.mood || '平静') as Mood,
      photos: (initialNote?.photos ?? []) as DraftAttachment[],
      // undefined keeps the saved recording, null explicitly removes it.
      audio: undefined as RecordedAudio | null | undefined,
    },
    initialNote,
    initialNote ? { store: 'notes', id: initialNote.id } : undefined,
  );
  const [photosBusy, setPhotosBusy] = useState(false);
  const {
    title,
    content,
    mood,
    audio,
    photos = [],
    entryDate = today,
    place = '',
    weather = '',
    tags = '',
    favorite = false,
  } = draft.value;
  const setTitle = (value: string) => draft.setField('title', value);
  const setContent = (value: React.SetStateAction<string>) => draft.setField('content', value);
  const setMood = (value: Mood) => draft.setField('mood', value);
  const setAudio = (value: RecordedAudio | null | undefined) => draft.setField('audio', value);
  const preview = audio === undefined ? initialNote?.audio : audio;
  const savingRef = useRef(false);

  const [dictating, setDictating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | undefined>(undefined);
  useEffect(() => () => recognitionRef.current?.stop(), []);
  const [closeAfterStop, setCloseAfterStop] = useState(false);
  const recorder = useNoteRecorder(setAudio, (message) => {
    setError(message);
    if (message) setCloseAfterStop(false);
  });
  const recording = recorder.state === 'recording';
  const changing = recorder.state === 'starting' || recorder.state === 'stopping';
  useEffect(() => {
    if (closeAfterStop && recorder.state === 'idle' && audio) {
      setCloseAfterStop(false);
      void draft.close(onClose);
    }
  }, [closeAfterStop, recorder.state, audio]);
  function start() {
    if (preview)
      modals.openConfirmModal({
        title: '重新录音？',
        centered: true,
        zIndex: 500,
        children: '新录音会替换编辑器里的录音，保存后生效。',
        labels: { cancel: '取消', confirm: '重新录音' },
        onConfirm: () => void recorder.start(),
      });
    else void recorder.start();
  }

  const speechWindow = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
  function toggleDictation() {
    if (dictating) {
      recognitionRef.current?.stop();
      return;
    }
    if (!Recognition) return;
    const recognition = new Recognition();
    recognition.lang = 'zh-CN';
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      let transcript = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        if (event.results[index].isFinal) transcript += event.results[index][0].transcript;
      }
      if (transcript) setContent((current) => `${current}${current ? '\n' : ''}${transcript}`);
    };
    recognition.onerror = () => setError('语音识别没有成功，请检查网络或麦克风权限。');
    recognition.onend = () => setDictating(false);
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setError('无法启动语音转写，请检查麦克风权限或改用录音。');
      return;
    }
    setDictating(true);
    setError('');
  }

  const [importing, setImporting] = useState(!!quick?.photos?.length);
  const launched = useRef(false);
  useEffect(() => {
    if (!draft.ready || launched.current || !quick || initialNote) return;
    launched.current = true;
    if (quick.photos?.length) {
      void optimizeAttachments(quick.photos)
        .then((files) => {
          const additions = files.map((file) => ({
            id: crypto.randomUUID(),
            type: file.type,
            name: file.name,
            file,
          }));
          draft.setField('photos', (current) => [...(current ?? []), ...additions]);
        })
        .catch(() => setError('未能添加照片，请从下方重新选择。'))
        .finally(() => setImporting(false));
    }
    if (quick.voice && !audio && !draft.conflict) void recorder.start();
  }, [draft.ready]);
  const mediaBusy = importing || photosBusy || recording || dictating || changing;
  async function save() {
    if (savingRef.current || mediaBusy || !draft.ready) return;
    if (!content.trim() && !photos.length && !preview) {
      setError('请先写点文字、添加照片或录音。');
      return;
    }
    if (daysFromDate(entryDate) === undefined || entryDate > today) {
      setError('请选择今天或更早的日期。');
      return;
    }
    const labels = parseTags(tags.replace(/#/g, ' '));
    if (labels.length > tagLimit) {
      setError('标签最多 ' + tagLimit + ' 个，请删减后保存。');
      return;
    }
    const now = Date.now();
    const cleanContent = content.trim();
    const note: NoteEntry = {
      id: initialNote?.id || crypto.randomUUID(),
      title:
        title.trim() ||
        cleanContent.split('\n')[0].slice(0, 24) ||
        (photos.length
          ? '照片随记 · ' + new Date(entryDate + 'T12:00:00').toLocaleDateString('zh-CN')
          : '一段语音随记'),
      content: cleanContent,
      mood,
      entryDate,
      place: place.trim() || undefined,
      weather: weather || undefined,
      tags: labels.length ? labels : undefined,
      favorite: favorite || undefined,
      photos: photos.map(({ id, name, type }) => ({ id, name, type })),
      audio: preview
        ? { id: preview.id, name: preview.name, type: preview.type, seconds: preview.seconds }
        : undefined,
      createdAt: initialNote?.createdAt ?? now,
      updatedAt: initialNote ? now : undefined,
    };
    savingRef.current = true;
    setSaving(true);
    try {
      const pending = photos.filter((p): p is PendingAttachment => !!p.file);
      if (audio) pending.push(audio);
      await onSave(note, pending);
      await draft.complete();
    } catch (error) {
      setError(error instanceof EditConflict ? error.message : '保存失败，请重试。');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <EditorSheet
      draft={draft}
      color="pine"
      onClose={() => {
        if (recording) {
          modals.openConfirmModal({
            title: '录音还在进行',
            centered: true,
            zIndex: 500,
            children: '结束录音后，声音和文字会一起保留在本机草稿中。',
            labels: { cancel: '继续录音', confirm: '结束并保留草稿' },
            onConfirm: () => {
              setCloseAfterStop(true);
              recorder.stop();
            },
          });
        } else if (!savingRef.current && !mediaBusy && draft.ready) void draft.close(onClose);
      }}
      onSave={() => void save()}
      saveLabel={initialNote ? '保存修改' : '保存随记'}
      canSave={!!(content.trim() || photos.length || preview) && !mediaBusy}
      busy={saving || changing || dictating || photosBusy || importing}
      suspended={photosBusy}
      preventDiscard={recording}
      error={error}
      title={initialNote ? '编辑随记' : '写随记'}
    >
      <Fieldset variant="unstyled" disabled={saving || !draft.ready || importing}>
        <Stack gap="md">
          <div className="journal-moods" role="group" aria-label="心情">
            {moods.map((value) => (
              <button
                key={value}
                type="button"
                aria-label={value}
                aria-pressed={value === mood}
                onClick={() => setMood(value)}
              >
                <span aria-hidden="true">{moodIcons[value]}</span>
                {value}
              </button>
            ))}
          </div>
          {importing && (
            <Text size="sm" role="status">
              正在添加照片…
            </Text>
          )}
          <Textarea
            label="想说的话"
            placeholder="写点什么…"
            minRows={3}
            autosize
            value={content}
            onChange={(event) => setContent(event.currentTarget.value)}
          />
          <Group grow>
            {Recognition && (
              <Button
                type="button"
                mih={44}
                color={dictating ? 'red' : 'pine'}
                variant={dictating ? 'filled' : 'light'}
                leftSection={dictating ? <MicOff size={18} /> : <Sparkles size={18} />}
                disabled={recorder.state !== 'idle'}
                onClick={toggleDictation}
              >
                {dictating ? '停止转写' : '语音转文字'}
              </Button>
            )}
            <Button
              type="button"
              mih={44}
              color={recording ? 'red' : 'pine'}
              variant={recording ? 'filled' : 'light'}
              leftSection={recording ? <MicOff size={18} /> : <Mic size={18} />}
              disabled={dictating || changing}
              onClick={recording ? recorder.stop : start}
            >
              {recording ? '结束录音' : changing ? '处理中…' : preview ? '重新录音' : '录一段语音'}
            </Button>
          </Group>
          {recording && (
            <Text role="status" c="red" size="sm" ta="center">
              正在录音 · {durationLabel(recorder.elapsed)}
            </Text>
          )}
          {preview && recorder.state === 'idle' && (
            <Stack gap="xs" className="note-recording">
              <Group justify="space-between">
                <Text size="sm" fw={600}>
                  {audio ? '试听新录音' : '原有录音'}
                </Text>
                <Button
                  type="button"
                  size="compact-sm"
                  mih={38}
                  color="red"
                  variant="subtle"
                  leftSection={<Trash2 size={14} />}
                  onClick={() => setAudio(initialNote?.audio ? null : undefined)}
                >
                  移除录音
                </Button>
              </Group>
              <NoteAudio key={preview.id} audio={preview} />
            </Stack>
          )}
          {initialNote?.audio && audio !== undefined && recorder.state === 'idle' && (
            <Group justify="space-between">
              <Text size="xs" c="dimmed">
                {audio ? '保存后替换原录音' : '保存后移除原录音'}
              </Text>
              <Button
                type="button"
                size="compact-sm"
                variant="subtle"
                onClick={() => setAudio(undefined)}
              >
                恢复原录音
              </Button>
            </Group>
          )}
          {audio === null && !content.trim() && !photos.length && (
            <Text size="xs" c="dimmed">
              请补充文字、照片或录音后再保存。
            </Text>
          )}
          <AttachmentPicker
            allowOriginal
            files={photos}
            onChange={(next) => draft.setField('photos', next)}
            imagesOnly
            enableCamera
            photoGuide="half"
            showHint={false}
            label="添加照片"
            onBusyChange={setPhotosBusy}
          />
          <div className="journal-date-fields">
            <TextInput
              type="date"
              label="随记日期"
              max={today}
              value={entryDate}
              onChange={(e) => draft.setField('entryDate', e.currentTarget.value)}
            />
            <NativeSelect
              label="天气"
              value={weather}
              data={[{ value: '', label: '不记录' }, ...weatherOptions]}
              onChange={(e) => draft.setField('weather', e.currentTarget.value)}
            />
          </div>
          <TextInput
            label="地点（选填）"
            placeholder="手动填写，例如 家附近的公园"
            value={place}
            onChange={(e) => draft.setField('place', e.currentTarget.value)}
          />
          <TextInput
            label="标签（选填）"
            placeholder="旅行、美食、家人，用逗号分隔"
            value={tags}
            onChange={(e) => draft.setField('tags', e.currentTarget.value)}
          />
          <Checkbox
            label="收藏这篇随记"
            checked={favorite}
            onChange={(e) => draft.setField('favorite', e.currentTarget.checked)}
          />
          <details className="editor-options">
            <summary>自定义标题</summary>
            <Stack gap="sm">
              <TextInput
                label="标题（选填）"
                placeholder="不填会自动取正文第一句"
                value={title}
                onChange={(event) => setTitle(event.currentTarget.value)}
              />
            </Stack>
          </details>
        </Stack>
      </Fieldset>
    </EditorSheet>
  );
}
