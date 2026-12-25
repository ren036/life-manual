import { HiddenDocument, useDocumentView } from './components/DocumentCabinet';
import { AttachmentGallery } from './components/AttachmentViewer';
import { galleryPhotos } from './attachments';
import { dueSoon, localDateKey } from './dueDates';
import { insertRecipe, updateRecord } from './storage/database';
import { EditConflict } from './storage/revisions';
import { noticeStyle, toast } from './toast';
import { ReadingMatches } from './components/SearchMatches';
import { useConfirmBack, navigateFromLayer } from './hooks/useBackLayer';
import './mobile.css';
import {
  ActionIcon,
  Button,
  Group,
  Text,
  useComputedColorScheme,
  useMantineColorScheme,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { ArrowLeft, Pencil, EyeOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { matchPath, Navigate, useLocation, useNavigate, useRoutes } from 'react-router';
import { AddRecordSheet } from './components/AddRecordSheet';
import { BottomNav } from './components/BottomNav';
import { CookingRecordSheet } from './components/CookingRecordSheet';
import { OrganizeSheet } from './components/OrganizeSheet';
import { NoteSheet } from './components/NoteSheet';
import { TrashSheet } from './components/TrashSheet';
import { RecordActionsMenu } from './components/RecordActionsMenu';
import { useAppData } from './hooks/useAppData';
import { useBackup } from './hooks/useBackup';
import { useDeleteActions } from './hooks/useDeleteActions';
import { useEditor } from './hooks/useEditor';
import { rememberPageScroll, usePageScroll } from './hooks/usePageState';
import { useTrash } from './hooks/useTrash';
import { lazy, Suspense } from 'react';
import { PhotoDocuments } from './components/PhotoDocuments';
import { RecordsPage } from './pages/RecordsPage';
import { NoteDetailPage } from './pages/NoteDetailPage';
import { ProfilePage } from './pages/ProfilePage';
import { RecordDetailPage } from './pages/RecordDetailPage';
import { TasksPage } from './pages/TasksPage';
import { VaultPage } from './pages/VaultPage';
import { BookmarksPage } from './pages/BookmarksPage';
import type { LibraryRecord, SearchFocus } from './library';
import { relatedRecordKey } from './relatedRecords';
import { onAppUpdateAvailable } from './serviceWorker';
import type { AppTab } from './types';
const tabPaths: Record<AppTab, string> = {
  home: '/',
  recipes: '/records?type=recipe',
  documents: '/records?type=document',
  notes: '/records?type=note',
  camera: '/camera',
  records: '/records?search=1',
  profile: '/profile',
  tasks: '/tasks',
};

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
const PhotoPage = lazy(async () => ({ default: (await import('./pages/PhotoPage')).PhotoPage }));
export default function App() {
  useConfirmBack();
  const { setColorScheme } = useMantineColorScheme();
  const dark = useComputedColorScheme('light') === 'dark';
  useEffect(() => {
    const root = document.documentElement;
    root.style.colorScheme = dark ? 'dark' : 'light';
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', getComputedStyle(root).getPropertyValue('--app-bg').trim());
  }, [dark]);
  const location = useLocation();
  const navigate = useNavigate();
  const routeId = (path: string) => {
    const raw = location.pathname.slice(path.length);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  };
  const detailMatch =
    matchPath('/recipes/:id', location.pathname) ?? matchPath('/documents/:id', location.pathname);
  const noteMatch = matchPath('/notes/:id', location.pathname);
  const isDetail = !!(detailMatch || noteMatch);
  const recordType = new URLSearchParams(location.search).get('type');
  const detailTab = noteMatch
    ? 'notes'
    : location.pathname.startsWith('/documents/')
      ? 'documents'
      : 'recipes';
  const inVault = location.pathname === '/vault';
  const documentTool = inVault || location.pathname === '/bookmarks';
  const vaultSettings = inVault && new URLSearchParams(location.search).has('settings');
  const bookmarkId = inVault && !vaultSettings ? location.state?.bookmarkId : undefined;
  const tab: AppTab = documentTool
    ? vaultSettings
      ? 'profile'
      : 'documents'
    : location.pathname === '/camera'
      ? 'camera'
      : location.pathname === '/profile'
        ? 'profile'
        : location.pathname === '/tasks'
          ? 'tasks'
          : isDetail
            ? detailTab
            : recordType === 'document'
              ? 'documents'
              : recordType === 'note'
                ? 'notes'
                : location.pathname === '/' || recordType === 'recipe'
                  ? 'recipes'
                  : 'records';
  const goBack = (fallback: 'recipes' | 'profile' | 'documents') => {
    if (history.state?.lifeManualOverlay || location.state?.returnTo) navigate(-1);
    else navigate(tabPaths[fallback], { replace: true });
  };
  const setTab = (next: AppTab) => {
    if ((tab === 'tasks' || vaultSettings) && next === 'profile') {
      goBack('profile');
      return;
    }
    const current = location.pathname + location.search;
    if (next === 'home') next = 'recipes';
    // Repeated taps should never create a stack of copies of the same list.
    if (current === tabPaths[next] && !history.state?.lifeManualOverlay) {
      window.scrollTo(0, 0);
      if (next === 'records') navigate(current, { replace: true, state: location.state });
      return;
    }
    if (
      (isDetail || documentTool) &&
      location.state?.returnTo === tabPaths[next] &&
      !history.state?.lifeManualOverlay
    ) {
      navigate(-1);
      return;
    }
    rememberPageScroll(current);
    const secondary = next === 'records' || next === 'profile' || next === 'tasks';
    // A second tap on Search should refocus the field without adding a history entry.
    if (secondary && next === tab && !inVault) {
      if (next === 'records') navigate(tabPaths.records, { replace: true, state: location.state });
      return;
    }
    navigateFromLayer((replace) =>
      navigate(tabPaths[next], {
        replace,
        state: secondary ? { returnTo: current } : null,
      }),
    );
  };
  const openRecord = (
    kind: 'recipes' | 'documents' | 'notes',
    id: string,
    search?: SearchFocus,
  ) => {
    rememberPageScroll(location.pathname + location.search);
    const path = '/' + kind + '/' + encodeURIComponent(id);
    if (path !== location.pathname)
      navigateFromLayer((replace) =>
        navigate(path, {
          replace,
          state: { search, returnTo: location.pathname + location.search },
        }),
      );
  };
  const data = useAppData();
  const vaultBookmark = bookmarkId
    ? data.bookmarks.find((item) => item.id === bookmarkId)
    : undefined;
  const [today, setToday] = useState(() => localDateKey());
  useEffect(() => {
    const update = () => setToday(localDateKey());
    const timer = window.setInterval(update, 60000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  const { recipes, documents, tasks, notes, trashItems, loading, organizeItems } = data;
  const [panel, setPanel] = useState<'organize' | 'trash' | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent>();

  const {
    editor,
    closeEditor,
    startAdd,
    startEdit,
    startNote,
    startCooking,
    saveItem,
    saveNote,
    addCookingRecord,
    cookedToday,
    toggleFavorite,
    toggleNoteFavorite,
  } = useEditor(data, openRecord, (note) => {
    const id = notifications.show({
      ...noticeStyle,
      id: 'journal-saved',
      autoClose: 3200,
      message: (
        <Group justify="space-between" wrap="nowrap">
          <Text size="sm">随记已保存</Text>
          <Button
            size="compact-sm"
            variant="subtle"
            onClick={() => {
              notifications.hide(id);
              openRecord('notes', note.id);
            }}
          >
            查看
          </Button>
        </Group>
      ),
    });
  });
  useEffect(() => {
    if (editor?.kind) notifications.hide('journal-saved');
  }, [editor?.kind]);
  useEffect(() => {
    notifications.hide('journal-saved');
  }, [location.key]);
  const { removeRecord, removeCookingRecord } = useDeleteActions(data, (next) => {
    if (location.state?.returnTo) navigate(-1);
    else
      navigate(
        '/records?type=' + (next === 'notes' ? 'note' : next === 'recipes' ? 'recipe' : 'document'),
        { replace: true },
      );
  });
  const {
    lastBackupAt,
    backupOverdue,
    exporting,
    activity,
    downloadBackup,
    pendingBackup,
    resolveBackup,
    restoreBackup,
    confirmClearAllData,
  } = useBackup(data, setTab, () => setPanel(null));
  const { openTrash, restoreFromTrash, permanentlyRemoveFromTrash, confirmEmptyTrash } = useTrash(
    data,
    () => setPanel('trash'),
  );

  useEffect(() => {
    return onAppUpdateAvailable((applyUpdate) => {
      notifications.show({
        id: 'app-update-available',
        position: 'top-center',
        message: (
          <Group justify="space-between" wrap="nowrap">
            <Text size="sm">更新就绪，点击刷新</Text>
            <Button size="compact-sm" onClick={applyUpdate}>
              刷新
            </Button>
          </Group>
        ),
        color: 'pine',
        radius: 'lg',
        withBorder: true,
        withCloseButton: true,
        closeButtonProps: { 'aria-label': '稍后更新' },
        autoClose: false,
      });
    });
  }, []);

  usePageScroll(location.pathname + location.search, !loading);
  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    const captureInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    window.addEventListener('beforeinstallprompt', captureInstall);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('beforeinstallprompt', captureInstall);
    };
  }, []);
  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(undefined);
      setPanel(null);
    }
  }

  const recordData = { recipes, documents, notes, bookmarkCount: data.bookmarks.length };
  const detailItem = detailMatch?.params.id
    ? (location.pathname.startsWith('/recipes/') ? recipes : documents).find(
        (item) =>
          item.id ===
          routeId(location.pathname.startsWith('/recipes/') ? '/recipes/' : '/documents/'),
      )
    : undefined;
  const currentDoc = detailItem && 'important' in detailItem ? detailItem : undefined;
  const { hidden, setRevealed } = useDocumentView(currentDoc, location.key);
  const noteItem = noteMatch?.params.id
    ? notes.find((item) => item.id === routeId('/notes/'))
    : undefined;
  const onOpenLibrary = (record: LibraryRecord, search?: SearchFocus) =>
    openRecord(
      record.kind === 'recipe' ? 'recipes' : record.kind === 'document' ? 'documents' : 'notes',
      record.item.id,
      search,
    );
  function addRecord(kind: string, category?: string) {
    if (kind === 'document') startAdd('documents', category);
    else if (kind === 'recipe') startAdd('recipes');
    else startNote();
  }
  const relatedRecordLabels: Record<string, string> = Object.fromEntries([
    ...recipes.map((item) => [
      relatedRecordKey({ kind: 'recipe', id: item.id }),
      '菜谱 · ' + item.title,
    ]),
    ...documents.map((item) => [
      relatedRecordKey({ kind: 'document', id: item.id }),
      '资料 · ' + item.title,
    ]),
  ]);
  const settings = {
    taskCount: tasks.length,
    onOpenTaskHistory: () => setTab('tasks'),
    onExport: downloadBackup,
    pendingBackup,
    resolveBackup,
    onImport: restoreBackup,
    installAvailable: !!installPrompt,
    onInstall: installApp,
    trashCount: trashItems.length,
    onOpenTrash: () => void openTrash(),
    lastBackupAt,
    backupOverdue,
    exporting,
    activity,
    onOpenOrganize: () => setPanel('organize'),
    onClearData: confirmClearAllData,
  };
  const detailPage = detailItem ? (
    <RecordDetailPage
      key={detailItem.id}
      item={detailItem}
      onOpenRecipe={(id) => {
        if (!recipes.some((item) => item.id === id)) {
          toast('这道菜已不在菜谱库中');
          return false;
        }
        openRecord('recipes', id);
        return true;
      }}
      today={today}
      onPin={async (item) => {
        const next = { ...item, pinned: !item.pinned };
        try {
          await updateRecord(next, item, []);
          data.saved(next);
          toast(next.pinned ? '资料已置顶' : '已取消置顶');
        } catch (error) {
          if (error instanceof EditConflict) await data.refresh();
          toast('置顶状态未更新，请核对资料后重试');
        }
      }}
      onRenew={async (item, expiryDate) => {
        const next = { ...item, expiryDate };
        try {
          await updateRecord(next, item, []);
          data.saved(next);
          toast(expiryDate ? '到期日已更新' : '已移除到期日');
        } catch (error) {
          if (error instanceof EditConflict) {
            await data.refresh();
            throw new Error('资料已更改，请关闭面板，核对最新日期后重试。');
          }
          throw new Error('未能更新到期日，请重试');
        }
      }}
      onCookedToday={cookedToday}
      onToggleFavorite={toggleFavorite}
      onAddCookingRecord={startCooking}
      onEditCookingRecord={startCooking}
      onDeleteCookingRecord={(item, record) => void removeCookingRecord(item, record)}
    />
  ) : (
    <div className="empty-library">
      <h2>没有找到这条记录</h2>
      <Button variant="light" onClick={() => setTab(detailTab)}>
        返回列表
      </Button>
    </div>
  );
  const page = useRoutes([
    {
      path: '/bookmarks',
      element: <BookmarksPage items={data.bookmarks} epoch={data.epoch} refresh={data.refresh} />,
    },
    {
      path: '/vault',
      element:
        bookmarkId && !vaultBookmark ? (
          <Navigate to="/bookmarks" replace />
        ) : (
          <VaultPage
            key={location.key + (vaultBookmark?.url ?? '')}
            settings={vaultSettings}
            bookmark={vaultBookmark}
          />
        ),
    },
    {
      path: '/',
      element: <Navigate to="/records?type=recipe" replace />,
    },
    {
      path: '/records',
      element: (
        <RecordsPage
          onSaveIdea={async (item, file) => {
            await insertRecipe(item, [file], data.epoch);
            data.saved(item);
            openRecord('recipes', item.id);
            toast('已存入我的菜谱');
          }}
          today={today}
          data={recordData}
          onOpen={onOpenLibrary}
          onAdd={addRecord}
          onNewNote={(start) => startNote(undefined, start)}
          onStarNote={toggleNoteFavorite}
        />
      ),
    },
    {
      path: '/camera',
      element: (
        <Suspense fallback={<div role="status">正在打开摄影灵感库…</div>}>
          <PhotoPage
            onJournal={(file) => startNote(undefined, { photos: [file] })}
            epoch={data.epoch}
            onSaved={data.saved}
            onManage={(id) => openRecord('documents', id)}
          />
        </Suspense>
      ),
    },
    {
      path: '/profile',
      element: (
        <ProfilePage
          dark={dark}
          onToggleTheme={() => setColorScheme(dark ? 'light' : 'dark')}
          settings={settings}
        />
      ),
    },
    {
      path: '/tasks',
      element: (
        <TasksPage
          tasks={tasks}
          relatedRecordLabels={relatedRecordLabels}
          onOpenRelated={(reference) =>
            openRecord(reference.kind === 'recipe' ? 'recipes' : 'documents', reference.id)
          }
        />
      ),
    },
    { path: '/recipes/:id', element: detailPage },
    { path: '/documents/:id', element: detailPage },
    {
      path: '/notes/:id',
      element: noteItem ? (
        <NoteDetailPage note={noteItem} onStar={toggleNoteFavorite} />
      ) : (
        <div className="empty-library">
          <h2>没有找到这条随记</h2>
          <Button onClick={() => setTab('notes')}>回到随记</Button>
        </div>
      ),
    },
    { path: '/home', element: <Navigate to="/" replace /> },
    { path: '/notes', element: <Navigate to="/records?type=note" replace /> },
    { path: '/recipes', element: <Navigate to="/records?type=recipe" replace /> },
    { path: '/documents', element: <Navigate to="/records?type=document" replace /> },
    { path: '*', element: <Navigate to="/" replace /> },
  ]);
  const editDetail = () => {
    if (detailItem) startEdit(detailItem);
    else if (noteItem) startNote(noteItem);
  };
  const deleteDetail = () => {
    if (detailItem) void removeRecord(detailItem);
    else if (noteItem) void removeRecord(noteItem);
  };
  return (
    <PhotoDocuments.Provider value={documents}>
      <div className="app-shell">
        <BottomNav
          active={tab}
          dueSoon={documents.some((item) => dueSoon(item.expiryDate, today))}
          backupOverdue={backupOverdue}
          onChange={setTab}
          onBack={
            documentTool
              ? () => goBack(vaultSettings ? 'profile' : 'documents')
              : tab === 'tasks'
                ? () => goBack('profile')
                : tab === 'profile' || tab === 'records'
                  ? () => goBack('recipes')
                  : undefined
          }
          detail={isDetail}
        />
        <div className="app-workspace">
          {isDetail && (
            <header className="app-topbar">
              <div className="detail-toolbar">
                <div>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    size={44}
                    onClick={() => (location.state?.returnTo ? navigate(-1) : setTab(detailTab))}
                    aria-label="返回上一页"
                  >
                    <ArrowLeft size={21} />
                  </ActionIcon>
                  <span>
                    {noteMatch
                      ? '随记'
                      : location.pathname.startsWith('/recipes/')
                        ? '菜谱'
                        : '资料'}
                  </span>
                </div>
                <div>
                  {currentDoc?.masked && !hidden && (
                    <ActionIcon
                      size={44}
                      variant="subtle"
                      aria-label="隐藏内容"
                      onClick={() => setRevealed(false)}
                    >
                      <EyeOff size={19} />
                    </ActionIcon>
                  )}
                  <Button
                    variant="subtle"
                    color="gray"
                    size="compact-sm"
                    leftSection={<Pencil size={15} />}
                    mih={44}
                    onClick={editDetail}
                    disabled={hidden || (!detailItem && !noteItem)}
                  >
                    编辑
                  </Button>
                  <RecordActionsMenu
                    title={detailItem?.title || noteItem?.title || '记录'}
                    onDelete={deleteDetail}
                    disabled={hidden || (!detailItem && !noteItem)}
                  />
                </div>
              </div>
            </header>
          )}
          {!online && <div className="offline-notice">当前离线，仍可查看和编辑本机记录</div>}
          <main
            key={data.epoch}
            className={'app-page' + (isDetail ? ' detail-page' : '')}
            data-page={tab}
          >
            {loading ? (
              <Text ta="center" c="dimmed" py="xl">
                正在打开你的手册…
              </Text>
            ) : data.loadError ? (
              <section className="empty-library collection-empty" role="alert">
                <h2>暂时无法读取本机记录</h2>
                <p>请重试，或检查浏览器的存储权限与可用空间。请勿清除站点数据。</p>
                <Button onClick={data.retry}>重新读取</Button>
              </section>
            ) : hidden && currentDoc ? (
              <HiddenDocument title={currentDoc.title} onShow={() => setRevealed(true)} />
            ) : isDetail ? (
              <AttachmentGallery
                key={location.key}
                photos={
                  detailItem ? galleryPhotos(detailItem) : noteItem ? galleryPhotos(noteItem) : []
                }
              >
                <ReadingMatches search={location.state?.search}>{page}</ReadingMatches>
              </AttachmentGallery>
            ) : (
              page
            )}
          </main>
        </div>
        <NoteSheet
          start={editor?.kind === 'note' ? editor.start : undefined}
          open={editor?.kind === 'note'}
          initialNote={editor?.kind === 'note' ? editor.item : undefined}
          onClose={closeEditor}
          onSave={saveNote}
        />
        <AddRecordSheet
          initialCategory={editor?.kind === 'record' ? editor.initialCategory : undefined}
          initialItem={editor?.kind === 'record' ? editor.item : undefined}
          open={editor?.kind === 'record'}
          mode={editor?.kind === 'record' ? editor.mode : 'recipes'}
          onClose={closeEditor}
          onSave={saveItem}
        />
        <CookingRecordSheet
          open={editor?.kind === 'cooking'}
          recipeId={editor?.kind === 'cooking' ? editor.recipe.id : ''}
          recipeTitle={editor?.kind === 'cooking' ? editor.recipe.title : ''}
          initialRecord={editor?.kind === 'cooking' ? editor.record : undefined}
          onClose={closeEditor}
          onSave={addCookingRecord}
        />
        <OrganizeSheet
          open={panel === 'organize'}
          data={{ recipes, documents }}
          onClose={() => setPanel(null)}
          onApply={organizeItems}
        />
        <TrashSheet
          open={panel === 'trash'}
          entries={trashItems}
          onClose={() => setPanel(null)}
          onRestore={(entry) => void restoreFromTrash(entry)}
          onDelete={permanentlyRemoveFromTrash}
          onEmpty={confirmEmptyTrash}
        />
      </div>
    </PhotoDocuments.Provider>
  );
}
