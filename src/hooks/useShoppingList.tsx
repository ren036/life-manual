import { useLocation } from 'react-router';
import { watchChanges } from '../storage/changes';
import { useState, useEffect, useRef } from 'react';
import { appendRecipes, createGroceryList, type GroceryList } from '../shoppingList';
import {
  loadEditorDraft,
  saveEditorDraft,
  SHOPPING_LIST_KEY as listKey,
} from '../storage/database';
import { errorToast } from '../toast';
import type { Recipe } from '../types';

// Only a Back to the history entry that opened the recipe should reopen this drawer.
const returnEntries = new Set<string>();
export function useShoppingList() {
  const { key } = useLocation();

  const [list, setList] = useState<GroceryList>();
  const [open, setOpen] = useState(false);
  const guard = useRef<{ token?: string; epoch?: string }>({});
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const reload = () => {
      const snapshot: typeof guard.current = {};
      void loadEditorDraft<GroceryList>(listKey, snapshot)
        .then((value) => {
          if (active) {
            guard.current = snapshot;
            setFailed(false);
            setList(value ?? createGroceryList([]));
          }
        })
        .catch(() => {
          if (active) setFailed(true);
        });
    };
    reload();
    const stop = watchChanges((kind) => {
      if (kind === 'shopping') reload();
    });
    return () => {
      stop();
      active = false;
    };
  }, []);
  useEffect(() => {
    if (list && returnEntries.delete(key)) setOpen(true);
  }, [list, key]);
  function save(next: GroceryList) {
    const value = { ...next, token: crypto.randomUUID() };
    setList(value);
    setNotice('');
    void saveEditorDraft(listKey, value, guard.current).catch(() =>
      errorToast('清单未保存，可能已在其他窗口更新。请先复制清单再刷新。'),
    );
  }
  function generate(recipes: Recipe[], done?: () => void) {
    if (!list) return;
    const result = appendRecipes(list, recipes);
    if (result.added) save(result.list);
    const skipped = recipes.length - result.added;
    setNotice(
      !result.added
        ? '已在清单中，未重复添加'
        : skipped
          ? '已加入 ' + result.added + ' 道菜，跳过 ' + skipped + ' 道重复菜谱'
          : '已加入 ' + result.added + ' 道菜',
    );
    done?.();
    setOpen(true);
  }
  return {
    list,
    open,
    setOpen: (value: boolean) => {
      if (!value) setNotice('');
      setOpen(value);
    },
    save,
    generate,
    visitRecipe: () => {
      returnEntries.add(key);
      setOpen(false);
    },
    failed,
    notice,
  };
}
