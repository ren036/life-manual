import { useEffect, useState, useLayoutEffect } from 'react';
import {
  IdCard,
  ReceiptText,
  House,
  Wrench,
  HeartPulse,
  FileSignature,
  ChevronRight,
  Camera,
  EyeOff,
} from 'lucide-react';
import { Button } from '@mantine/core';
import { folders, folderFor } from '../documentCabinet';
import { referenceCategory } from '../photoGuides';
import { recentDocumentKey } from '../preferences';
import type { DocumentItem } from '../types';

const icons = [IdCard, ReceiptText, House, Wrench, HeartPulse, FileSignature];
export function DocumentFolders({
  items,
  active,
  onSelect,
}: {
  items: DocumentItem[];
  active: string[];
  onSelect: (value: string) => void;
}) {
  const counts = new Map<string, number>();
  for (const doc of items) {
    const name = folderFor(doc);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const photos = 'category:' + referenceCategory;
  return (
    <section className="cabinet" aria-label="快捷分类">
      <div className="cabinet-head">
        <strong>快捷分类</strong>
        {counts.has(referenceCategory) && (
          <button
            type="button"
            aria-pressed={active.includes(photos)}
            onClick={() => onSelect(photos)}
          >
            <Camera size={15} />
            拍照参考 {counts.get(referenceCategory)}
            <ChevronRight size={14} />
          </button>
        )}
      </div>
      <div className="cabinet-folders">
        {folders.map(([name, label], i) => {
          const Icon = icons[i];
          const value = 'cabinet:' + name;
          return (
            <button
              type="button"
              key={name}
              aria-pressed={active.includes(value)}
              onClick={() => onSelect(value)}
            >
              <span>
                <Icon size={19} strokeWidth={1.8} />
              </span>
              <b>{label}</b>
              <small>{counts.get(name) ?? 0}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function recentIds(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(recentDocumentKey) ?? '[]');
    return Array.isArray(value)
      ? value.filter((id): id is string => typeof id === 'string').slice(0, 10)
      : [];
  } catch {
    return [];
  }
}
export function useRecentDocuments() {
  const [recent, setRecent] = useState(recentIds);
  useEffect(() => {
    const refresh = () => setRecent(recentIds());
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  function clear() {
    setRecent([]);
    try {
      localStorage.removeItem(recentDocumentKey);
    } catch {
      /* Storage may be disabled. */
    }
  }
  return { recent, clear };
}

export function useDocumentView(item: DocumentItem | undefined, routeKey: string) {
  const [revealed, setRevealed] = useState(false);
  const id = item?.id;
  useLayoutEffect(() => {
    setRevealed(false);
    if (!item?.masked) return;
    function hide() {
      setRevealed(false);
    }
    function checkVisibility() {
      if (document.hidden) hide();
    }
    window.addEventListener('pagehide', hide);
    document.addEventListener('visibilitychange', checkVisibility);
    return () => {
      window.removeEventListener('pagehide', hide);
      document.removeEventListener('visibilitychange', checkVisibility);
    };
  }, [routeKey, id, item?.masked]);
  const hidden = !!item?.masked && !revealed;
  useEffect(() => {
    if (!id || hidden || item?.category === referenceCategory) return;
    const ids = [id, ...recentIds().filter((v) => v !== id)].slice(0, 10);
    try {
      localStorage.setItem(recentDocumentKey, JSON.stringify(ids));
    } catch {
      /* Viewing still works without history. */
    }
  }, [id, hidden, item?.category]);
  return { hidden, setRevealed };
}

export function HiddenDocument({ title, onShow }: { title: string; onShow: () => void }) {
  return (
    <section className="collection-empty empty-library private-doc">
      <EyeOff size={36} />
      <h2>{title}</h2>
      <p>预览已隐藏，文件未加密。离开详情页后会再次遮挡。</p>
      <Button onClick={onShow}>显示内容</Button>
    </section>
  );
}
