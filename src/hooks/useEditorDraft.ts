import { watchChanges } from '../storage/changes';
import { useEffect, useRef, useState, type SetStateAction } from 'react';
import { type DraftGuard, loadEditorDraft, saveEditorDraft } from '../storage/database';

import { EditConflict, restoreDraft, type StoredDraft } from '../storage/revisions';

export function useEditorDraft<T extends object>(
  key: string,
  initialValue: T,
  source?: unknown,
  owner?: DraftGuard['owner'],
) {
  const initial = useRef(initialValue).current;
  const revision = useRef(JSON.stringify(source ?? null)).current;
  const [value, setValue] = useState(initial);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [contested, setContested] = useState(false);
  const [restored, setRestored] = useState(false);
  const finished = useRef(false);
  const [invalidated, setInvalidated] = useState(false);
  useEffect(
    () =>
      watchChanges((kind) => {
        if (kind === 'reset') {
          window.clearTimeout(saveTimer.current);
          finished.current = true;
          setInvalidated(true);
        }
      }),
    [],
  );
  const guard = useRef<DraftGuard>({ owner });
  const pending = useRef<T | null>(null);
  const [conflict, setConflict] = useState(false);
  const changed = useRef(false);
  const saveTimer = useRef<number | undefined>(undefined);
  const initialSignature = useRef(JSON.stringify(initial)).current;
  const latest = useRef({ value, ready });
  latest.current = { value, ready };
  const dirty = JSON.stringify(value) !== initialSignature;

  useEffect(() => {
    let active = true;
    void loadEditorDraft<StoredDraft<T>>(key, guard.current)
      .then((draft) => {
        if (!active) return;
        if (draft) {
          guard.current.token = draft.token;
          const result = restoreDraft(draft, revision, initial);
          if (result.conflict) {
            pending.current = result.value;
            setConflict(true);
          } else {
            setValue(result.value);
            setRestored(true);
            setStatus('saved');
          }
        }
        setReady(true);
      })
      .catch(() => {
        if (active) {
          setStatus('error');
          setReady(true);
        }
      });
    return () => {
      active = false;
    };
  }, [key, revision]);

  // A single background transition can emit visibilitychange, pagehide and freeze.
  // Share the queued IndexedDB write, including with Close, until it succeeds or fails.
  const lastWrite = useRef<{ snapshot: T; promise: Promise<void> } | undefined>(undefined);
  function persist(snapshot: T) {
    if (!changed.current || pending.current || finished.current) return Promise.resolve();
    if (lastWrite.current?.snapshot === snapshot) return lastWrite.current.promise;
    const promise = write(snapshot);
    lastWrite.current = { snapshot, promise };
    void promise.catch(() => {
      if (lastWrite.current?.promise === promise) lastWrite.current = undefined;
    });
    return promise;
  }
  async function write(snapshot: T) {
    const token = crypto.randomUUID();
    const next =
      JSON.stringify(snapshot) === initialSignature
        ? undefined
        : { revision, base: initial, value: snapshot, token };
    try {
      await saveEditorDraft(key, next, guard.current);
      setContested(false);
    } catch (error) {
      setContested(error instanceof EditConflict);
      throw error;
    }
  }

  useEffect(() => {
    if (!ready || finished.current || !changed.current) return;
    setStatus(dirty ? 'saving' : 'idle');
    let active = true;
    saveTimer.current = window.setTimeout(() => {
      void persist(value)
        .then(() => {
          if (active) setStatus(dirty ? 'saved' : 'idle');
        })
        .catch(() => {
          if (active) setStatus('error');
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(saveTimer.current);
    };
  }, [value, ready]);

  useEffect(() => {
    const flush = () => {
      if (!latest.current.ready || finished.current || !changed.current || pending.current) return;
      window.clearTimeout(saveTimer.current);
      const snapshot = latest.current.value;
      const current = () => !finished.current && latest.current.value === snapshot;
      void persist(snapshot)
        .then(() => {
          if (current())
            setStatus(JSON.stringify(snapshot) === initialSignature ? 'idle' : 'saved');
        })
        .catch(() => {
          if (current()) setStatus('error');
        });
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('freeze', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      document.removeEventListener('freeze', flush);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHidden);
      flush();
    };
  }, [key]);

  function setField<K extends keyof T>(field: K, next: SetStateAction<T[K]>) {
    changed.current = true;
    setValue((current) => ({
      ...current,
      [field]:
        typeof next === 'function' ? (next as (previous: T[K]) => T[K])(current[field]) : next,
    }));
  }

  async function close(onClose: () => void) {
    if (invalidated) {
      if (
        !dirty ||
        window.confirm('本机数据已清空或覆盖。关闭将放弃当前窗口中未保存的内容，确定关闭吗？')
      )
        onClose();
      return;
    }
    try {
      window.clearTimeout(saveTimer.current);
      await persist(latest.current.value);
      finished.current = true;
      onClose();
    } catch {
      setStatus('error');
    }
  }

  async function complete() {
    finished.current = true;
    window.clearTimeout(saveTimer.current);
    // A successful record save must not be reported as failed if draft cleanup fails.
    await saveEditorDraft(key, undefined, guard.current).catch(() => {});
  }

  async function discard() {
    window.clearTimeout(saveTimer.current);
    await saveEditorDraft(key, undefined, guard.current);
    pending.current = null;
    changed.current = false;
    lastWrite.current = undefined;
    setContested(false);
    setConflict(false);
    setValue(initial);
    setRestored(false);
    setStatus('idle');
  }

  function recover() {
    if (!pending.current) return;
    changed.current = true;
    setValue(pending.current);
    pending.current = null;
    setRestored(true);
    setConflict(false);
  }

  return {
    contested,
    invalidated,
    conflict,
    recover,
    value,
    setField,
    ready,
    status,
    restored,
    dirty,
    close,
    complete,
    discard,
  };
}
