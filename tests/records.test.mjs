import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { after, test } from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const { folderFor, inCabinet, cleanWarranty, validWarranty, warrantyEnd, copyableFields } =
  await vite.ssrLoadModule('/src/documentCabinet.ts');
const { makePdf } = await vite.ssrLoadModule('/src/scanPdf.ts');
const {
  createVault,
  sealVault,
  unlockVault,
  resumeVault,
  generatePassword,
  VaultError,
  readVaultBackup,
} = await vite.ssrLoadModule('/src/vault.ts');

test('密码本凭本机密钥读取最新内容，密钥不能用于新密码本或损坏的文件', async () => {
  const vault = await createVault('0234');
  const key = structuredClone(vault.key);
  assert.equal(key.extractable, false);
  const entries = [
    {
      id: '1',
      category: '网站与应用',
      name: '测试',
      account: 'demo',
      password: 'example',
      url: 'example.org',
      notes: '',
    },
  ];
  const edited = await sealVault({ ...vault, entries });
  assert.deepEqual((await resumeVault(edited, key)).entries, entries);
  assert.deepEqual((await unlockVault(edited, '0234')).entries, entries);
  const replaced = await sealVault(await createVault('0234', entries));
  assert.equal(await resumeVault(replaced, key), undefined);
  assert.equal(await resumeVault('invalid', key), undefined);
});

test('密码本加密全部字段，重复保存更换随机数，错误主密码或损坏文件无法打开', async () => {
  const master = '测试专用密码-123456789';
  const entries = [
    {
      id: 'demo-record-id',
      name: '测试网络',
      category: 'Wi-Fi 密码',
      account: 'example-account',
      password: ' example-secret ',
      url: 'example.org',
      notes: '仅供测试',
    },
  ];
  const vault = await createVault(master, entries);
  assert.equal(vault.key.extractable, false);
  const saved = await sealVault(vault);
  for (const text of [master, ...Object.values(entries[0])]) assert.ok(!saved.includes(text));
  const file = JSON.parse(saved);
  assert.notEqual(file.iv, JSON.parse(await sealVault(vault)).iv);
  assert.deepEqual((await unlockVault(saved, master)).entries, entries);
  await assert.rejects(unlockVault(saved, 'incorrect'), VaultError);
  const damaged = Buffer.from(file.data, 'base64');
  damaged[0] ^= 1;
  file.data = damaged.toString('base64');
  await assert.rejects(unlockVault(JSON.stringify(file), master), VaultError);
  await assert.rejects(unlockVault('{"version":4}', master), VaultError);
});

test('密码本允许四位数字主密码，保留前导零，拒绝不足四位的输入', async () => {
  await assert.rejects(createVault('123'), VaultError);
  await assert.rejects(createVault('    '), VaultError);
  const saved = await sealVault(await createVault('0123'));
  const backup = await unlockVault(saved, '0123');
  await assert.rejects(unlockVault(saved, '123'), VaultError);
  const restored = await createVault('0123', backup.entries);
  assert.deepEqual((await unlockVault(await sealVault(restored), '0123')).entries, []);
});

test('更换主密码后新旧备份分别使用导出时的主密码', async () => {
  const before = await createVault('original-test-password');
  const afterChange = await createVault('6789', before.entries);
  assert.notEqual(before.salt, afterChange.salt);
  const saved = await sealVault(afterChange);
  await assert.rejects(unlockVault(saved, 'original-test-password'), VaultError);
  assert.deepEqual((await unlockVault(saved, '6789')).entries, []);
  assert.deepEqual(
    (await unlockVault(await sealVault(before), 'original-test-password')).entries,
    [],
  );
});

test('生成的密码有 20 位并包含大小写字母、数字和符号', () => {
  for (let i = 0; i < 32; i++) {
    const password = generatePassword();
    assert.equal(password.length, 20);
    for (const pattern of [/[a-z]/, /[A-Z]/, /[0-9]/, /[!@]/]) assert.match(password, pattern);
  }
});

const { parseTags, planOrganization } = await vite.ssrLoadModule('/src/categories.ts');
const { practiceSet, practiceTips, exercises, changePlan, recentPhotos } =
  await vite.ssrLoadModule('/src/photoPractice.ts');
const { frameCrop, referenceGuides, presets, scenes } =
  await vite.ssrLoadModule('/src/photoGuides.ts');
const { inspiration, photographs, topicsFor, explorePhotos, searchPhotos } =
  await vite.ssrLoadModule('/src/photoGallery.ts');
const { recordText, searchTerms, searchHits, recordSummary, recordImage } =
  await vite.ssrLoadModule('/src/library.ts');
const { layoutColumn, visibleCards } = await vite.ssrLoadModule('/src/photoWindow.ts');
const { isBackupOverdue } = await vite.ssrLoadModule('/src/dataSafety.ts');
const { toggleFilter, filterOptions, matchesSelection } =
  await vite.ssrLoadModule('/src/filters.ts');
const { parseBackup, draftIsCurrent, referencedFileIds } = await vite.ssrLoadModule(
  '/src/storage/database.ts',
);

const {
  createGroceryList,
  shoppingListText,
  appendRecipes,
  clearPurchased,
  keepRows,
  changedIngredients,
  refreshIngredients,
  inGroceryList,
} = await vite.ssrLoadModule('/src/shoppingList.ts');
const { dailyIdeas, ideaBatch } = await vite.ssrLoadModule('/src/recipeIdeas.ts');
const { compareCookingDates, pickRecipe, screenshotTitle } =
  await vite.ssrLoadModule('/src/recipes.ts');
const { expiryGroup, dueSoon, renewalDate } = await vite.ssrLoadModule('/src/dueDates.ts');
const { parseRecipeText, appendRecognizedText, newLines, joinChineseWords } =
  await vite.ssrLoadModule('/src/recognizedText.ts');
const { recipeCover, galleryPhotos, isPdf } = await vite.ssrLoadModule('/src/attachments.ts');
const { sharingText, sharingFiles } = await vite.ssrLoadModule('/src/sharing.ts');
const { checkCurrent, EditConflict, mergeRecipeEdit, restoreDraft } = await vite.ssrLoadModule(
  '/src/storage/revisions.ts',
);
const { previewMerge, planImport, prepareTrash, conflictChanges } = await vite.ssrLoadModule(
  '/src/storage/backupPlan.ts',
);
const { unfinishedCooking } = await vite.ssrLoadModule('/src/recipes.ts');
const {
  journalMatch,
  journalMonths,
  journalLabel,
  monthStats,
  calendarDays,
  shiftMonth,
  compareNotes,
  noteDay,
  dayLabel,
} = await vite.ssrLoadModule('/src/journal.ts');
const { summarizeUsage } = await vite.ssrLoadModule('/src/storage/usage.ts');
const { backupBlob, decodeFiles } = await vite.ssrLoadModule('/src/storage/backupFiles.ts');

test('菜谱可按食材、步骤、下厨心得和附件名称组合查找', () => {
  const text = recordText({
    kind: 'recipe',
    item: {
      title: '番茄炒蛋',
      ingredients: ['鸡蛋'],
      steps: [{ text: '大火收汁', attachments: [{ name: '步骤.jpg' }] }],
      cookingRecords: [{ notes: '下次少放盐', attachments: [{ name: '成品.JPG' }] }],
    },
  }).toLowerCase();
  const terms = searchTerms(' 鸡蛋  收汁　少放盐 步骤.JPG 成品.jpg ');
  assert.deepEqual(terms, ['鸡蛋', '收汁', '少放盐', '步骤.jpg', '成品.jpg']);
  assert.ok(terms.every((term) => text.includes(term)));
  assert.deepEqual(searchTerms('   '), []);
});

test('资料搜索保留识别文字及新旧附件名，随记搜索包含录音名', () => {
  const doc = (item) => recordText({ kind: 'document', item });
  assert.match(doc({ attachmentName: '旧文件.pdf' }), /旧文件\.pdf/);
  const text = doc({ attachments: [{ name: '说明书.pdf' }], ocrText: '净水器' });
  assert.ok(text.includes('说明书.pdf') && text.includes('净水器'));
  assert.match(recordText({ kind: 'note', item: { audio: { name: '公园.m4a' } } }), /公园\.m4a/);
});

test('满 30 天开始提醒备份', () => {
  const start = Date.UTC(2026, 0, 1);
  const due = start + 30 * 86400000;
  assert.equal(isBackupOverdue(start, due - 1), false);
  assert.equal(isBackupOverdue(start, due), true);
});

const oldBackup = {
  version: 1,
  exportedAt: '2026-01-01T00:00:00Z',
  recipes: [],
  documents: [],
  tasks: [],
  attachments: [],
};

const {
  bookmarkIcon,
  normalizeBookmarkUrl,
  filterBookmarks,
  newBookmarks,
  matchesBookmarkHost,
  bookmarkMatch,
  setBookmarkMatch,
  bookmarkCategories,
} = await vite.ssrLoadModule('/src/bookmarks.ts');

test('手动关联与解除仅作用于当前收藏及其主机，不改动其他账号信息', () => {
  assert.equal(bookmarkCategories.includes('常用'), false);
  const first = { id: 'first', url: 'https://example.org/reports' };
  const second = { id: 'second', url: 'https://example.org/home' };
  const third = { id: 'third', url: 'https://other.test/' };
  const entry = { url: 'example.org/login', account: 'demo', password: 'private' };
  const hidden = setBookmarkMatch(first, entry, false);
  assert.equal(bookmarkMatch(first, entry), '自动匹配');
  assert.equal(bookmarkMatch(first, hidden), null);
  assert.equal(bookmarkMatch(second, hidden), '自动匹配');
  const linked = setBookmarkMatch(third, hidden, true);
  assert.equal(bookmarkMatch(third, linked), '手动关联');
  assert.equal(bookmarkMatch({ ...third, url: 'https://different.test' }, linked), null);
  assert.equal(bookmarkMatch(first, linked), null);
  assert.equal(bookmarkMatch(first, setBookmarkMatch(first, linked, true)), '手动关联');
  assert.equal(bookmarkMatch(third, setBookmarkMatch(third, linked, false)), null);
  assert.equal(linked.url, entry.url);
  assert.equal(linked.account, entry.account);
  assert.equal(linked.password, entry.password);
});

test('关联与排除随密码本密文恢复，拒绝无效关联', async () => {
  const bookmark = { id: 'private-link-id', url: 'https://shop.example.org' };
  const entry = {
    id: 'a',
    name: '测试',
    category: '网站与应用',
    account: 'demo',
    password: 'secret',
    url: 'accounts.example.org',
    notes: '',
  };
  const vault = await createVault('1234', [setBookmarkMatch(bookmark, entry, true)]);
  const saved = await sealVault(vault);
  assert.ok(!saved.includes(bookmark.id));
  assert.ok(!saved.includes('shop.example.org'));
  const restored = await unlockVault(saved, '1234');
  assert.equal(bookmarkMatch(bookmark, restored.entries[0]), '手动关联');
  const invalid = await sealVault({
    ...vault,
    entries: [
      { ...entry, bookmarkLinks: [{ id: bookmark.id, host: 'shop.example.org', linked: 'false' }] },
    ],
  });
  assert.equal(await resumeVault(invalid, vault.key), undefined);
});

test('网址收藏按完整主机名和端口匹配密码本，忽略路径、参数、大小写和默认端口', () => {
  const matches = (url) => matchesBookmarkHost('example.org', url);
  for (const url of [
    ' Example.Org ',
    'https://EXAMPLE.org:443/login?next=/home',
    'http://example.org/#top',
  ]) {
    assert.ok(matches(url), url);
  }
  for (const url of [
    '',
    '无网址',
    'example.org.other.test',
    'notexample.org',
    'login.example.org',
    'example.org:8443',
    'https://other.test/?redirect=example.org',
    'https://example.org@other.test/',
    'https://user:password@example.org/',
    'javascript:example.org',
  ]) {
    assert.equal(matches(url), false, url);
  }
  assert.ok(matchesBookmarkHost('example.org:8443', 'example.org:8443/account'));
  assert.ok(matchesBookmarkHost(new URL('https://例子.测试/').host, '例子.测试/登录'));
});

test('收藏网址规范化主机名、保留路径及参数，拒绝脚本、凭据与无效输入', () => {
  assert.equal(normalizeBookmarkUrl('  Example.org  '), 'https://example.org/');
  assert.equal(
    normalizeBookmarkUrl('http://Example.org:8080/A?key=B#part'),
    'http://example.org:8080/A?key=B#part',
  );
  assert.equal(normalizeBookmarkUrl('例子.测试'), 'https://xn--fsqu00a.xn--0zwm56d/');
  for (const text of [
    '',
    '不是网址',
    'javascript:alert(1)',
    'file:///etc',
    'data:text/plain,x',
    'https://a:b@example.org',
    '//example.org',
    'mailto:x@example.org',
  ]) {
    assert.equal(normalizeBookmarkUrl(text), undefined, text);
  }
  assert.equal(
    bookmarkIcon(new URL('https://example.org/path?key=private')),
    'https://example.org/favicon.ico',
  );
  for (const url of [
    'https://192.168.1.1',
    'http://example.org',
    'https://local.lan',
    'https://localhost',
  ])
    assert.equal(bookmarkIcon(new URL(url)), undefined);
});

test('网址支持跨字段组合搜索，合并保留本机同 ID 或相同网址', () => {
  const first = {
    id: '1',
    url: 'https://example.org/',
    title: '课程',
    notes: '周末练习',
    category: '学习',
    pinned: true,
  };
  const second = {
    ...first,
    id: '2',
    url: 'https://example.org/docs',
    title: '文档',
    category: '工具',
  };
  assert.deepEqual(filterBookmarks([first, second], '学习', '课 周末 EXAMPLE'), [first]);
  assert.deepEqual(filterBookmarks([first, second], '', '/docs'), [second]);
  const chinese = { ...first, url: normalizeBookmarkUrl('example.org/阅读') };
  assert.deepEqual(filterBookmarks([chinese], '', '阅读'), [chinese]);
  const percent = { ...first, url: 'https://example.org/100%' };
  assert.deepEqual(filterBookmarks([percent], '', '100%'), [percent]);
  assert.deepEqual(
    newBookmarks(
      [first],
      [{ ...first, id: '3' }, { ...first, url: 'https://example.net/' }, second],
    ),
    [second],
  );
});

test('网址收藏随全量备份往返，区分旧备份与空收藏，拒绝重复或危险链接', async () => {
  const link = {
    id: 'one',
    title: '工具',
    category: '自定义',
    url: 'https://example.org/',
    notes: '说明',
    pinned: true,
  };
  const header = {
    ...oldBackup,
    version: 5,
    notes: [],
    personal: { vault: null, preferences: {}, shopping: null, drafts: [] },
  };
  const withLinks = (bookmarks) => ({ ...header, personal: { ...header.personal, bookmarks } });
  const file = await backupBlob(withLinks([link]), []);
  assert.deepEqual(parseBackup(JSON.parse(await file.text())).personal.bookmarks, [link]);
  assert.equal(parseBackup(header).personal.bookmarks, undefined);
  assert.deepEqual(parseBackup(withLinks([])).personal.bookmarks, []);
  for (const invalid of [
    [link, link],
    [link, { ...link, id: 'two', url: 'example.org' }],
    [{ ...link, url: 'javascript:alert(1)' }],
    [{ ...link, category: '全部' }],
    [{ ...link, pinned: 1 }],
    null,
  ])
    assert.throws(() => parseBackup(withLinks(invalid)), /网址/);
});

const { extractFiles, packVault, verifyVault, mergePreferences, draftAttachments } =
  await vite.ssrLoadModule('/src/storage/personalBackup.ts');
const { favoritePhotoKey, photoPlanKey, themeKey, recentPhotoKey, searchKeys } =
  await vite.ssrLoadModule('/src/preferences.ts');

test('全量备份保留密码本原密文并校验损坏，不导出主密码和明文', async () => {
  const master = 'backup-demo-master';
  const vault = await createVault(master, [
    {
      id: 'demo-id',
      category: '其他',
      name: 'demo-name',
      password: 'demo-password',
      account: 'demo-account',
      url: '',
      notes: '',
    },
  ]);
  const ciphertext = await sealVault(vault);
  const packed = await packVault(ciphertext);
  const header = {
    ...oldBackup,
    version: 5,
    notes: [],
    personal: { vault: packed, preferences: {}, shopping: null, drafts: [] },
  };
  const text = await (await backupBlob(header, [])).text();
  for (const field of [master, 'demo-name', 'demo-password', 'demo-account'])
    assert.equal(text.includes(field), false);
  const parsed = parseBackup(JSON.parse(text));
  assert.equal(parsed.personal.vault.ciphertext, ciphertext);
  await verifyVault(parsed.personal.vault);
  assert.deepEqual(
    (await unlockVault(parsed.personal.vault.ciphertext, master)).entries,
    vault.entries,
  );
  await assert.rejects(verifyVault({ ...packed, checksum: 'incorrect' }), /校验失败/);
  await assert.rejects(packVault('{"entries":[]}'), /密文格式/);
  assert.equal(await packVault(null), null);
});

test('第 5 版保留随记、资料、菜谱步骤和下厨草稿的文件及采购勾选状态', async () => {
  const pending = (id, type = 'image/jpeg') => ({
    id,
    name: id,
    type,
    file: new File([id], id, { type }),
  });
  const draft = (key, value) => ({ key, revision: 'null', value });
  const shopping = createGroceryList([{ id: 'food', title: '煎蛋', ingredients: ['鸡蛋2个'] }]);
  shopping.items[0].checked = true;
  const original = {
    shopping,
    drafts: [
      draft('note:new', {
        content: '未写完',
        audio: pending('录音', 'audio/mp4'),
        photos: [pending('照片')],
      }),
      draft('recipes:new:', {
        title: '草稿',
        files: [],
        steps: [{ id: 's', text: '加水', attachments: [pending('步骤图')] }],
      }),
      draft('documents:new:', {
        title: '说明',
        files: [pending('说明书', 'application/pdf')],
        steps: [],
      }),
      draft('cooking:food:new', { notes: '少油', files: [pending('成品')] }),
    ],
  };
  const { editors, pending: blobs } = extractFiles(original);
  assert.equal(blobs.size, 5);
  assert.equal(await blobs.get('录音').text(), '录音');
  assert.ok(original.drafts[0].value.audio.file instanceof File);
  const refs = editors.drafts.flatMap(draftAttachments);
  assert.ok(refs.every((ref) => !('file' in ref)));
  const backup = {
    ...oldBackup,
    version: 5,
    notes: [],
    personal: { ...editors, preferences: {}, vault: null },
    attachments: refs.map((ref) => ({ ...ref, data: Buffer.from(ref.id).toString('base64') })),
  };
  const result = parseBackup(JSON.parse(JSON.stringify(backup)));
  assert.equal(result.personal.shopping.items[0].checked, true);
  assert.equal(result.attachments.length, 5);
  assert.throws(() => parseBackup({ ...backup, attachments: backup.attachments.slice(1) }), /缺少/);
  const expired = {
    id: 'trash',
    content: '',
    title: '旧随记',
    mood: '开心',
    createdAt: 1,
    deletedAt: 2,
  };
  const clean = prepareTrash({ ...result, notes: [expired] }, Date.now(), false);
  assert.equal(clean.count, 1);
  assert.equal(clean.backup.attachments.length, 5);
});

test('合并只接收允许的个人设置，摄影按编号去重，本机完成状态、主题和历史优先', () => {
  const incoming = {
    [themeKey]: 'dark',
    [favoritePhotoKey]: ['p2', 'p1'],
    [photoPlanKey]: [
      { id: 'p2', done: false },
      { id: 'p1', done: true },
    ],
    [recentPhotoKey]: ['p2'],
    [searchKeys.records]: ['1', '2', '3', '4', '5', '6'],
  };
  const merged = mergePreferences(
    {
      [themeKey]: 'light',
      [favoritePhotoKey]: ['p1'],
      [photoPlanKey]: [{ id: 'p2', done: true }],
      [searchKeys.records]: ['本机'],
    },
    incoming,
  );
  assert.deepEqual(merged[favoritePhotoKey], ['p1', 'p2']);
  assert.equal(merged[themeKey], 'light');
  assert.equal(merged[photoPlanKey][0].done, true);
  assert.deepEqual(merged[searchKeys.records], ['本机', '1', '2', '3', '4', '5']);
  const personal = { preferences: incoming, drafts: [], vault: null, shopping: null };
  const read = (changes) =>
    parseBackup({ ...oldBackup, version: 5, notes: [], personal: { ...personal, ...changes } });
  assert.deepEqual(read({}).personal.preferences, incoming);
  assert.throws(() => read({ preferences: { 'life-manual:changed': ['wrong'] } }), /偏好/);
  assert.throws(
    () => read({ preferences: { [photoPlanKey]: [{ id: 'a', done: 'bad' }] } }),
    /偏好/,
  );
  assert.throws(
    () => read({ drafts: [{ key: 'initialized', value: {}, revision: '{}' }] }),
    /草稿/,
  );
  assert.throws(() => read({ shopping: { items: [null] } }), /清单/);
  assert.throws(() => parseBackup({ ...oldBackup, version: 5, notes: [] }), /草稿/);
  for (const version of [1, 2, 3, 4])
    assert.equal(parseBackup({ ...oldBackup, version }).personal, undefined);
});

test('旧备份保留历史待办、重复规则及关联记录', () => {
  const task = {
    id: 'task1',
    title: '换滤芯',
    category: '家庭',
    notes: '',
    priority: '普通',
    repeat: '自定义',
    repeatUnit: '月',
    repeatInterval: 3,
    relatedRecord: { kind: 'document', id: 'doc1' },
    completed: false,
    createdAt: 1,
  };
  const restored = parseBackup({ ...oldBackup, tasks: [task] });
  assert.deepEqual(restored.tasks, [task]);
  assert.deepEqual(restored.notes, []);
});

test('备份支持大附件并拒绝错误编码及缺失的附件', () => {
  const file = { id: 'audio', name: '录音.m4a', type: 'audio/mp4' };
  const backup = {
    ...oldBackup,
    version: 4,
    notes: [{ id: 'note', title: '随记', content: '', mood: '开心', createdAt: 1, audio: file }],
  };
  const read = (data) => parseBackup({ ...backup, attachments: [{ ...file, data }] });
  assert.equal(read('A'.repeat(8_000_000)).attachments.length, 1);
  for (const valid of ['YQ==', 'YWI=', 'YWJj']) assert.doesNotThrow(() => read(valid));
  for (const invalid of ['AA', 'A===', '=AAA', 'A?AA']) assert.throws(() => read(invalid), /编码/);
  assert.throws(() => parseBackup(backup), /缺少/);
});

test('采购清单合并中英文单位，保留缺少食材提示、手动项与勾选状态', () => {
  const list = createGroceryList([
    { title: '番茄炒蛋', ingredients: ['番茄 300g', '鸡蛋 2个', '水 0.5L', '盐 0.1g'] },
    { title: '番茄汤', ingredients: ['番茄 0.2 kg', '鸡蛋 1 个', '水 100毫升', '盐 0.2克'] },
    { title: '截图菜谱', ingredients: [] },
  ]);
  const amounts = Object.fromEntries(list.items.map((row) => [row.name, row.amount]));
  assert.deepEqual(amounts, { 番茄: '500 克', 鸡蛋: '3 个', 水: '600 毫升', 盐: '0.3 克' });
  assert.deepEqual(list.missing, ['截图菜谱']);
  list.items.push({ name: '胡椒', checked: true, amount: '', sources: [] });
  assert.match(shoppingListText(list), /☑ 胡椒/);
  assert.match(shoppingListText(list), /未填写食材：截图菜谱/);
});

test('厨房灵感只在不足四道时补示例，避开同名菜和回收站', () => {
  const date = '2026-03-08';
  const samples = dailyIdeas([], date);
  assert.equal(samples.length, 4);
  assert.ok(samples.every((item) => item.sample));
  const recipes = samples.map(({ sample }, index) => ({
    id: 'r' + index,
    title: ' ' + sample.title + ' ',
  }));
  for (let n = 1; n <= 4; n++) {
    const items = dailyIdeas(
      [...recipes.slice(0, n), { id: 'trash', title: '已删除', deletedAt: 123 }],
      date,
    );
    assert.equal(items.length, 4);
    assert.equal(items.filter((item) => item.recipe).length, n);
    assert.equal(new Set(items.map((item) => (item.recipe ?? item.sample).title.trim())).size, 4);
    assert.ok(items.every((item) => item.recipe?.id !== 'trash'));
  }
});

test('厨房灵感按最后实际下厨日期判断七天，优先收藏未做的菜，打卡后降低优先级', () => {
  const date = '2026-03-08';
  const recipes = [
    {
      id: 'recent',
      title: '昨天做过',
      cookingRecords: [{ date: '2026-03-01' }, { date: '2026-03-07' }, { date: '2026-02-22' }],
    },
    { id: 'week', title: '上周做过', cookingRecords: [{ date: '2026-03-01' }] },
    { id: 'favorite', title: '收藏', favorite: true },
    ...['a', 'b', 'c', 'd'].map((id) => ({ id, title: id })),
  ];
  const first = ideaBatch(dailyIdeas(recipes, date), 0);
  assert.equal(first[0].recipe.id, 'favorite');
  assert.equal(first[0].reason, '还没尝试');
  assert.equal(first[1].recipe.id, 'week');
  assert.equal(first[1].reason, '好久没吃');
  assert.ok(!first.some((item) => item.recipe.id === 'recent'));
  recipes[2].cookingRecords = [{ date }];
  const after = dailyIdeas(recipes, date);
  assert.equal(after.find((item) => item.recipe.id === 'favorite').reason, '今日推荐');
  assert.ok(!ideaBatch(after, 0).some((item) => item.recipe.id === 'favorite'));
});

test('厨房灵感当天顺序稳定，跨月按本地日期换一批，不改动菜谱顺序', () => {
  const library = Array.from({ length: 12 }, (_, i) => ({ id: String(i), title: '菜谱' + i }));
  const copy = structuredClone(library);
  const first = dailyIdeas(library, '2026-03-31');
  assert.deepEqual(library, copy);
  assert.deepEqual(first, dailyIdeas([...library].reverse(), '2026-03-31'));
  const next = dailyIdeas(library, '2026-04-01');
  const ids = ideaBatch(first, 0).map((item) => item.recipe.id);
  assert.ok(ideaBatch(next, 0).every((item) => !ids.includes(item.recipe.id)));
});

test('换一批先遍历整库，数量不足两批时只重复补足四道所需的菜', () => {
  for (let n = 5; n <= 17; n++) {
    const library = Array.from({ length: n }, (_, i) => ({ id: String(i), title: '菜谱' + i }));
    const ideas = dailyIdeas(library, '2026-03-08');
    const seen = new Set();
    for (let offset = 0; offset < n; offset += 4) {
      const ids = ideaBatch(ideas, offset).map((item) => item.recipe.id);
      assert.equal(new Set(ids).size, 4);
      for (const id of ids) seen.add(id);
      assert.equal(seen.size, Math.min(offset + 4, n));
    }
  }
});

test('今天吃什么遵守收藏、优先没做过、排除近七天和换一道', () => {
  const recipes = [
    { id: 'a', favorite: true, cookingRecords: [{ date: '2026-03-01' }] },
    { id: 'b', favorite: true, cookingRecords: [{ date: '2026-03-02' }] },
    { id: 'c', favorite: false },
  ];
  const today = '2026-03-08';
  const opts = { favorites: true, skipRecent: true, preferNew: true };
  assert.equal(pickRecipe(recipes, opts, undefined, today).id, 'a');
  assert.equal(pickRecipe(recipes, { ...opts, favorites: false }, undefined, today).id, 'c');
  assert.equal(pickRecipe(recipes, { ...opts, skipRecent: false }, 'a', today).id, 'b');
  assert.equal(pickRecipe(recipes.slice(1), opts, undefined, today), undefined);
});

test('补录按下厨日期排序，纯打卡不替换图片，固定封面优先', () => {
  const photo = (id) => ({ id, type: 'image/png', name: id + '.png' });
  const cookingRecords = [
    { date: '2026-01-01', createdAt: 5, attachments: [photo('older')] },
    { date: '2026-01-03', createdAt: 4, attachments: [] },
    { date: '2026-01-02', createdAt: 3, attachments: [photo('newer')] },
  ];
  const item = { id: 'r', ingredients: [], attachments: [photo('saved')], cookingRecords };
  assert.deepEqual(
    [...cookingRecords].sort(compareCookingDates).map((entry) => entry.createdAt),
    [4, 3, 5],
  );
  assert.equal(recipeCover(item).id, 'newer');
  assert.equal(recipeCover({ ...item, coverId: 'saved' }).id, 'saved');
  assert.equal(screenshotTitle('清炒菜心.png'), '清炒菜心');
  assert.match(screenshotTitle('IMG_1234.PNG'), /^截图菜谱/);
});

test('分享包括食材、做法、备注和选用的步骤图片，不带私人下厨记录或资料识别文字', () => {
  const recipe = {
    title: '鱼汤',
    ingredients: ['鱼'],
    notes: '加姜',
    attachments: [{ id: 'a' }],
    steps: [{ text: '大火煮开', attachments: [{ id: 'b' }] }],
    cookingRecords: [{ notes: '私密', attachments: [{ id: 'c' }] }],
  };
  const body = sharingText(recipe);
  assert.match(body, /食材.*鱼.*做法.*大火煮开.*加姜/s);
  assert.doesNotMatch(body, /私密/);
  assert.deepEqual(
    sharingFiles(recipe).map((file) => file.id),
    ['a', 'b'],
  );
  assert.doesNotMatch(
    sharingText({ title: '保单', description: '资料', ocrText: '证件号码' }),
    /证件号码/,
  );
});

test('识别菜谱兼容标题、中文断词、编号和小数用量', () => {
  const parsed = parseRecipeText(
    '菜名：番 茄 炒蛋\n【食 材】鸡蛋 2 个、番茄 300 克\n调料：盐 0.5 克\n做 法\n1. 打 散 鸡蛋\n步骤 2：倒入番茄\n第三步 大火收汁',
  );
  assert.deepEqual(parsed, {
    title: '番茄炒蛋',
    ingredients: '鸡蛋 2 个\n番茄 300 克\n盐 0.5 克',
    steps: '打散鸡蛋\n倒入番茄\n大火收汁',
  });
  assert.deepEqual(newLines(['鸡蛋 2 个'], ['鸡蛋２个', '番茄', '番 茄', '']), ['番茄']);
  assert.deepEqual(parseRecipeText('用料\n牛奶 0.5 L\n做法：煮开'), {
    title: '',
    ingredients: '牛奶 0.5 L',
    steps: '煮开',
  });
});

test('资料识别按页去重，保留部分相似的页，旧识别文字可连续搜索', () => {
  const stored = '合同编号 1234\n\n第 二 页';
  assert.equal(
    appendRecognizedText(stored, ['第二页', '合同编号 123', '合同编号１２３', ' ']),
    stored + '\n\n合同编号 123',
  );
  assert.equal(joinChineseWords('电 子 发 票\n购买 日 期 A B'), '电子发票\n购买日期 A B');
  assert.match(recordText({ kind: 'document', item: { ocrText: '电子 发 票' } }), /电子发票/);
});

test('到期提醒包含今天和第 30 天，另列已过期，忽略无效日期', () => {
  const group = (date) => expiryGroup(date, '2026-02-01');
  assert.equal(group('2026-01-31'), 'expired');
  assert.equal(group('2026-02-01'), 'expiring');
  assert.equal(group('2026-03-03'), 'expiring');
  for (const date of [undefined, '', '2026-03-04', '2026-02-30', '无'])
    assert.equal(group(date), undefined);
});

test('图文随记保留原有录音，按照片名搜索，备份缺图或类型错误会提示', () => {
  const audio = { id: 'audio', name: '讲解.m4a', type: 'audio/mp4' };
  const photo = { id: 'photo', name: '远山.png', type: 'image/png' };
  const note = {
    id: 'n',
    title: '散步',
    content: '',
    mood: '平静',
    createdAt: 1,
    audio,
    photos: [photo],
  };
  const backup = {
    ...oldBackup,
    version: 4,
    notes: [note],
    attachments: [audio, photo].map((file) => ({ ...file, data: 'YQ==' })),
  };
  assert.deepEqual(parseBackup(backup).notes, [note]);
  assert.match(recordText({ kind: 'note', item: note }), /讲解.m4a.*远山.png/);
  assert.throws(
    () => parseBackup({ ...backup, attachments: backup.attachments.slice(0, 1) }),
    /缺少/,
  );
  assert.throws(() => parseBackup({ ...backup, notes: [{ ...note, photos: [audio] }] }), /随记/);
});

const originalRecipe = {
  id: 'r',
  title: '汤',
  ingredients: ['姜'],
  notes: '',
  date: '今天',
  category: '汤羹',
  createdAt: 1,
  favorite: false,
};
const quick = { id: 'c', date: '2026-01-02', createdAt: 2, attachments: [], notes: '' };
const newRecipe = { ...originalRecipe, favorite: true, cookingRecords: [quick] };
const rev = (initialItem) => JSON.stringify({ initialItem });

test('收藏和打卡不影响新旧草稿，正文变化需要用户核对', () => {
  const base = { title: '汤', ingredients: '姜', favorite: false };
  const value = { ...base, ingredients: '山药' };
  const current = { ...base, favorite: true };
  for (const draft of [
    { value, revision: rev(originalRecipe) },
    { value, base, revision: rev(originalRecipe) },
  ]) {
    assert.deepEqual(restoreDraft(draft, rev(newRecipe), current), {
      conflict: false,
      value: { ...value, favorite: true },
    });
  }
  const result = restoreDraft(
    { value, base, revision: rev(originalRecipe) },
    rev({ ...newRecipe, title: '新标题' }),
    { ...current, title: '新标题' },
  );
  assert.equal(result.conflict, true);
  assert.deepEqual(result.value, { ...value, title: '新标题', favorite: true });
});

test('多窗口保存拒绝旧正文，保留并发收藏和下厨记录', () => {
  const edited = { ...originalRecipe, notes: '小火' };
  assert.deepEqual(mergeRecipeEdit(newRecipe, originalRecipe, edited), {
    ...newRecipe,
    notes: '小火',
  });
  assert.throws(
    () => mergeRecipeEdit({ ...newRecipe, title: '已改名' }, originalRecipe, edited),
    EditConflict,
  );
  assert.throws(() => checkCurrent(undefined, originalRecipe), EditConflict);
  assert.throws(() => checkCurrent({ ...quick, notes: '新心得' }, quick), EditConflict);
  assert.doesNotThrow(() => checkCurrent({ a: 1, b: 2 }, { b: 2, a: 1, c: undefined }));
});

test('下厨心得只补充当天最新的一次空白打卡', () => {
  const today = quick.date;
  const later = { ...quick, id: 'c2', createdAt: 3 };
  assert.equal(unfinishedCooking([quick, later], today), later);
  assert.equal(unfinishedCooking([quick], '2026-01-03'), undefined);
  assert.equal(unfinishedCooking([quick, { ...later, notes: '已完成' }], today), undefined);
  assert.equal(unfinishedCooking([{ ...quick, attachments: [{ id: 'a' }] }], today), undefined);
});

const photo = { id: 'p', name: '照片.jpg', type: 'image/jpeg' };
const file = { ...photo, data: 'YQ==' };
const note = {
  id: 'n',
  title: '周末',
  content: '本机',
  mood: '开心',
  photos: [photo],
  createdAt: 1,
};
const mergeOptions = (...entries) => ({ mode: 'merge', choices: new Map(entries) });
const localData = parseBackup({
  ...oldBackup,
  notes: [note],
  attachments: [file],
  recipes: [originalRecipe],
});

test('合并按记录类型统计，默认保留本机，逐条可选备份或副本', () => {
  const incoming = parseBackup({
    ...localData,
    notes: [
      { ...note, content: '备份' },
      { ...note, id: 'r', photos: [] },
    ],
  });
  const plan = previewMerge(localData, incoming);
  assert.deepEqual([plan.added, plan.identical.size, plan.conflicts.size], [1, 1, 1]);
  const kept = planImport(localData, incoming, mergeOptions());
  assert.deepEqual(
    kept.notes.map((item) => item.id),
    ['r'],
  );
  assert.equal(kept.attachments.length, 0);
  const replaced = planImport(localData, incoming, mergeOptions(['notes:n', 'backup']));
  assert.equal(replaced.notes[0].content, '备份');
  const copied = planImport(localData, incoming, mergeOptions(['notes:n', 'both']));
  assert.notEqual(copied.notes[0].id, note.id);
  assert.notEqual(copied.notes[0].photos[0].id, photo.id);
  assert.equal(copied.attachments[0].id, copied.notes[0].photos[0].id);
  assert.doesNotThrow(() => parseBackup(copied));
  assert.equal(incoming.notes[0].photos[0].id, photo.id);
});

test('相同附件 ID 内容不同视为冲突，合并新记录不会替换本机照片', () => {
  const incoming = parseBackup({
    ...localData,
    attachments: [{ ...file, data: 'Yg==' }],
    notes: [note, { ...note, id: 'new' }],
  });
  assert.equal(previewMerge(localData, incoming).conflicts.size, 1);
  const result = planImport(localData, incoming, mergeOptions());
  assert.notEqual(result.notes[0].photos[0].id, photo.id);
  assert.equal(result.attachments[0].data, 'Yg==');
  assert.doesNotThrow(() => parseBackup(result));
});

test('备份过滤无引用附件，保留旧版文件、回收站、步骤、下厨照片和随记录音', () => {
  const f = (id) => ({ ...file, id });
  const recipe = {
    ...originalRecipe,
    hasFile: true,
    steps: [{ id: 's', text: '切菜', attachments: [f('step')] }],
    cookingRecords: [{ ...quick, attachments: [f('cook')] }],
  };
  const incoming = parseBackup({
    ...oldBackup,
    recipes: [recipe],
    notes: [{ ...note, deletedAt: 2, audio: f('audio') }],
    attachments: ['r', 'step', 'cook', 'p', 'audio', 'unused'].map(f),
  });
  assert.deepEqual(
    incoming.attachments.map((item) => item.id),
    ['r', 'step', 'cook', 'p', 'audio'],
  );
  const copy = planImport(
    localData,
    incoming,
    mergeOptions(['recipes:r', 'both'], ['notes:n', 'both']),
  );
  assert.equal(copy.attachments.length, 5);
  for (const attachment of copy.attachments)
    assert.ok(!incoming.attachments.some((item) => item.id === attachment.id));
  assert.doesNotThrow(() => parseBackup(copy));
});

test('追加采购项合并用量，保留手动项，跳过重复菜谱', () => {
  const a = { id: '1', title: '番茄鸡蛋', ingredients: ['番茄 300g', '鸡蛋 2 个'] };
  const b = { id: '2', title: '番茄汤', ingredients: ['番茄 0.2kg', '鸡蛋 1 个'] };
  const base = createGroceryList([a]);
  base.items.find((item) => item.name === '鸡蛋').checked = true;
  base.items.push({ name: '葱', amount: '', checked: false, sources: [] });
  const { list, added } = appendRecipes(base, [a, b, b]);
  assert.equal(added, 1);
  assert.equal(list.items.find((row) => row.name === '番茄').amount, '500 克');
  assert.deepEqual(
    list.items.filter((row) => row.name === '鸡蛋').map((row) => [row.checked, row.amount]),
    [
      [true, '2 个'],
      [false, '1 个'],
    ],
  );
  assert.equal(appendRecipes(list, [b]).list, list);
  assert.equal(base.items.find((row) => row.name === '番茄').amount, '300 克');
  const left = clearPurchased(list);
  assert.deepEqual(
    left.items.map((row) => row.name),
    ['番茄', '葱', '鸡蛋'],
  );
  assert.deepEqual(left.recipeIds, ['1', '2']);
});
test('旧版采购清单可继续追加，未标数量和缺少食材的提示仍保留', () => {
  const legacy = {
    titles: ['炒菜'],
    missing: [],
    items: [{ name: '糖', amount: '50 克', sources: ['炒菜'], checked: false }],
  };
  const { list } = appendRecipes(legacy, [
    { id: 'a', title: '炒菜', ingredients: ['糖 50克'] },
    { id: 'b', title: '甜点', ingredients: ['糖 10g', '糖'] },
    { id: 'c', title: '照片', ingredients: [] },
  ]);
  assert.equal(list.items[0].amount, '60 克，另有 1 道菜未标用量');
  assert.deepEqual(list.missing, ['照片']);
  assert.deepEqual(list.recipeIds, [null, 'b', 'c']);
});
test('组合搜索同时展示不同位置的命中，优先定位更有区分度的内容', () => {
  const record = {
    kind: 'recipe',
    item: {
      ...originalRecipe,
      ingredients: ['鸡蛋'],
      steps: [{ id: 's', text: '打散鸡蛋', attachments: [] }],
      cookingRecords: [{ ...quick, notes: '少放蚝油' }],
    },
  };
  assert.deepEqual(
    searchHits(record, ['鸡蛋', '蚝油']).map((hit) => hit.target),
    ['cook:c', 'step:s'],
  );
  assert.deepEqual(searchHits(record, []), []);
});
test('长识别文字和语音文件名可以精确定位', () => {
  const [hit] = searchHits(
    { kind: 'document', item: { ocrText: '保修说明'.repeat(800) + '电 子 发 票编号' } },
    ['电子发票'],
  );
  assert.equal(hit.target, 'ocr');
  assert.match(hit.text, /电子发票/);
  assert.ok(hit.text.length < 50);
  const voice = { ...note, audio: { id: 'v', name: '生活(一).m4a' } };
  assert.equal(searchHits({ kind: 'note', item: voice }, ['(一).m4a'])[0].target, 'file:v');
});
test('临期提醒包含今天和第七天，续期保留有效期并兼容闰日和月末', () => {
  const now = '2024-01-31';
  assert.equal(dueSoon('2024-01-30', now), false);
  assert.equal(dueSoon(now, now), true);
  assert.equal(dueSoon('2024-02-07', now), true);
  assert.equal(dueSoon('2024-02-08', now), false);
  assert.equal(renewalDate('2024-01-01', 1, now), '2024-02-29');
  assert.equal(renewalDate('2024-02-29', 12, now), '2025-02-28');
  assert.equal(renewalDate('2024-08-31', 6, now), '2025-02-28');
  assert.equal(renewalDate(undefined, 1, '2026-12-31'), '2027-01-31');
});
test('录音备份兼容旧数据并保留新增的录音时长', () => {
  const withRecording = (seconds) => ({
    ...oldBackup,
    notes: [
      { ...note, photos: [], audio: { id: 'v', type: 'audio/webm', name: '语音.webm', seconds } },
    ],
    attachments: [{ id: 'v', type: 'audio/webm', name: '语音.webm', data: 'YQ==' }],
  });
  assert.doesNotThrow(() => parseBackup(withRecording(undefined)));
  assert.equal(parseBackup(withRecording(76)).notes[0].audio.seconds, 76);
  assert.throws(() => parseBackup(withRecording('76')));
});

test('照片画廊以固定封面开头，收集步骤与下厨照片，去除重复和 PDF', () => {
  const photo = (id) => ({ id, type: 'image/png', name: id + '.png' });
  const pdf = { id: 'doc', name: '票据.PDF', type: 'application/octet-stream' };
  const gallery = galleryPhotos({
    ingredients: [],
    attachments: [photo('first'), pdf, photo('cover')],
    coverId: 'cover',
    steps: [{ attachments: [photo('step'), photo('first')] }],
    cookingRecords: [{ attachments: [photo('end')] }],
  });
  assert.deepEqual(
    gallery.map((f) => f.id),
    ['cover', 'first', 'step', 'end'],
  );
  assert.equal(isPdf(pdf), true);
  assert.equal(isPdf({ ...pdf, name: '扫描件', type: 'application/pdf; charset=binary' }), true);
  assert.equal(isPdf(photo('x.pdf')), false);
});

test('随记按本地年月倒排，同一天只回顾往年记录', () => {
  const past = { createdAt: new Date(2025, 0, 1, 0, 10).getTime(), photos: [{ id: 'p' }] };
  const today = { createdAt: new Date(2026, 0, 1, 23, 50).getTime() };
  const next = { createdAt: new Date(2027, 0, 1).getTime() };
  assert.ok(journalMatch(past, 'anniversary', '2026-01-01'));
  assert.ok(!journalMatch(today, 'anniversary', '2026-01-01'));
  assert.ok(!journalMatch(next, 'anniversary', '2026-01-01'));
  assert.ok(journalMatch(past, 'month:2025-01', '2026-01-01'));
  assert.ok(journalMatch(past, 'photos', '2026-01-01'));
  assert.ok(!journalMatch(today, 'photos', '2026-01-01'));
  assert.deepEqual(journalMonths([past, today, { ...today }]), [
    ['2026-01', 2],
    ['2025-01', 1],
  ]);
  assert.equal(journalLabel('month:2025-01'), '2025 年 1 月');
});

test('空间统计按附件去重，优先计入在用记录，单列回收站、缺失及未关联附件', () => {
  const shared = { id: 'shared', name: '饭.jpg' };
  const data = {
    recipes: [
      {
        title: '菜谱',
        ingredients: [],
        deletedAt: 1,
        attachments: [shared],
        steps: [{ attachments: [{ id: 'trash' }] }],
      },
    ],
    documents: [{ title: '资料', attachments: [{ id: 'missing' }] }],
    notes: [
      {
        title: '晚餐',
        content: '',
        photos: [shared, shared],
        audio: { id: 'audio', name: '感想.webm' },
      },
    ],
    tasks: [],
  };
  const report = summarizeUsage(
    data,
    new Map([
      ['shared', 12],
      ['trash', 2],
      ['audio', 7],
      ['orphan', 24],
    ]),
  );
  assert.equal(report.bytes, 45);
  assert.equal(report.missing, 1);
  assert.equal(report.count, 4);
  assert.deepEqual(
    report.categories.map((r) => r.bytes),
    [0, 0, 19, 2, 24],
  );
  assert.deepEqual(
    report.largest.map((r) => r.id),
    ['shared', 'audio', 'trash'],
  );
  assert.equal(report.largest[0].name, shared.name);
  assert.equal(report.estimate, new Blob([JSON.stringify(data)]).size + 16 + 4 + 12);
});

test('跨越多个分块的附件和空文件导出后可完整恢复，保留文件名与进度', async (t) => {
  const previous = globalThis.FileReader;
  // Node 运行测试时以 Blob.arrayBuffer 模拟浏览器的 FileReader。
  globalThis.FileReader = class {
    async readAsDataURL(blob) {
      this.result = 'data:;base64,' + Buffer.from(await blob.arrayBuffer()).toString('base64');
      this.onload();
    }
  };
  t.after(() => {
    if (previous) globalThis.FileReader = previous;
    else delete globalThis.FileReader;
  });
  const bytes = Buffer.alloc(2 * 768 * 1024 + 7);
  for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
  const files = [
    { id: 'a', name: '"大文件".bin', type: 'application/octet-stream', blob: new Blob([bytes]) },
    { id: 'b', name: '空.txt', type: 'text/plain', blob: new Blob() },
  ];
  const progress = [];
  const exported = await backupBlob({ version: 4 }, files, (i, n) => progress.push([i, n]));
  const parsed = JSON.parse(await exported.text());
  assert.equal(parsed.version, 4);
  assert.ok(parsed.attachments[0].data === bytes.toString('base64'));
  const restored = await decodeFiles(parsed.attachments, (i, n) => progress.push([i, n]));
  assert.equal(restored[0].value.name, files[0].name);
  assert.ok(bytes.equals(Buffer.from(await restored[0].value.arrayBuffer())));
  assert.equal(restored[1].value.size, 0);
  assert.deepEqual(progress, [
    [1, 2],
    [2, 2],
    [1, 2],
    [2, 2],
  ]);
});

test('清空及覆盖之后，旧窗口和失去所有权的草稿都不能重写', () => {
  assert.equal(draftIsCurrent({}, undefined, undefined), true);
  assert.equal(draftIsCurrent({}, undefined, 'new'), false);
  assert.equal(draftIsCurrent({ epoch: 'a', token: 't' }, undefined, 'a'), false);
  assert.equal(draftIsCurrent({ epoch: 'a', token: 't' }, { token: 't' }, 'a'), true);
  assert.equal(draftIsCurrent({ epoch: 'a', token: 't' }, { token: 't' }, 'b'), false);
});
test('清理前核对在用、回收站、下厨及草稿中的附件引用', () => {
  const data = {
    ...localData,
    recipes: [{ ...originalRecipe, cookingRecords: [{ ...quick, attachments: [{ id: 'dish' }] }] }],
    notes: [note, { ...note, id: 'trash', deletedAt: 1 }],
  };
  const drafts = [
    {
      value: {
        files: [{ id: 'f' }],
        photos: [{ id: 'p' }],
        audio: { id: 'mic' },
        steps: [{ attachments: [{ id: 's' }] }],
      },
    },
  ];
  const ids = referencedFileIds(data, drafts);
  for (const key of ['dish', photo.id, 'f', 'p', 'mic', 's']) assert.ok(ids.has(key));
  assert.ok(referencedFileIds({ ...data, notes: [note] }, []).has(photo.id));
  assert.ok(referencedFileIds({ ...data, notes: [data.notes[1]] }, []).has(photo.id));
  assert.ok(!referencedFileIds({ ...data, notes: [] }, []).has(photo.id));
});
test('异常日期在写入前被拒绝，旧数据的无效日期不会使回顾崩溃', () => {
  const broken = { ...note, createdAt: 1e18 };
  assert.throws(() => parseBackup({ ...localData, notes: [broken] }), /时间无效/);
  assert.equal(journalMatch(broken, 'anniversary', '2026-12-22'), false);
  assert.deepEqual(journalMonths([broken]), []);
});
test('过期回收站默认跳过，可选重新保留，按剩余引用过滤附件', () => {
  const now = Date.UTC(2026, 11, 22);
  const old = { ...note, deletedAt: now - 31 * 86400000 };
  const source = { ...localData, notes: [old] };
  const skipped = prepareTrash(source, now, false);
  assert.equal(skipped.count, 1);
  assert.equal(skipped.backup.notes.length, 0);
  assert.equal(skipped.backup.attachments.length, 0);
  assert.equal(
    prepareTrash({ ...source, notes: [old, { ...note, id: 'kept' }] }, now, false).backup
      .attachments.length,
    1,
  );
  const kept = prepareTrash(source, now, true);
  assert.equal(kept.backup.notes[0].deletedAt, now);
  assert.equal(kept.backup.attachments.length, 1);
  assert.notEqual(source.notes[0].deletedAt, now);
});
test('冲突对比列出实际变化的步骤、照片与识别文字', () => {
  const before = { ...originalRecipe, steps: [{ id: 'a', text: '先煎', attachments: [] }] };
  const after = { ...before, steps: [{ ...before.steps[0], text: '先炒' }] };
  assert.deepEqual(conflictChanges(before, after, new Set()), [
    { label: '第 1 步', before: '先煎', after: '先炒' },
  ]);
  assert.equal(conflictChanges(note, { ...note, photos: [] }, new Set())[0].label, '照片');
  assert.equal(
    conflictChanges(
      { description: '', ocrText: '1' },
      { description: '', ocrText: '2' },
      new Set(),
    )[0].label,
    '识别文字',
  );
});
test('手册和密码本备份选错入口时给出对应恢复路径', async () => {
  const saved = await sealVault(await createVault('1234'));
  assert.equal(await readVaultBackup(new File([saved], 'vault.json')), saved);
  assert.throws(() => parseBackup(JSON.parse(saved)), /从密码本备份恢复/);
  const backup = JSON.stringify({ version: 5, recipes: [], documents: [] });
  await assert.rejects(
    readVaultBackup(new File([backup], 'backup.json')),
    /设置与数据.*从备份恢复/,
  );
  await assert.rejects(readVaultBackup(new File(['{'], 'damaged.json')), /无法读取/);
});

test('组合筛选同时检查最近查看、分类、有效期和重要状态，隐藏资料不泄露标签', () => {
  const item = {
    id: 'abc',
    category: '保修说明',
    important: true,
    expiryDate: '2026-12-27',
    tags: ['家电'],
  };
  const doc = { kind: 'document', item };
  const hidden = { kind: 'document', item: { ...item, masked: true } };
  const active = ['recent-docs', 'category:保修说明', 'week', 'saved'];
  const match = (record, selection, recent = ['abc']) =>
    matchesSelection(record, 'document', selection, '', '2026-12-24', recent);
  assert.equal(match(doc, active), true);
  assert.equal(match(doc, active, []), false);
  assert.equal(match(doc, [...active, 'pinned']), false);
  assert.equal(match(doc, [...active, 'tag:家电']), true);
  assert.equal(match(hidden, [...active, 'tag:家电']), false);
  assert.ok(!filterOptions('document', [hidden]).some((option) => option.value === 'tag:家电'));
});

test('组合筛选可逐一取消，同类互斥，多个标签可叠加', () => {
  const active = ['category:装修', 'saved', 'week', 'tag:a'];
  assert.deepEqual(toggleFilter(active, 'expired'), ['category:装修', 'saved', 'tag:a', 'expired']);
  assert.deepEqual(toggleFilter(active, 'saved'), ['category:装修', 'week', 'tag:a']);
  assert.deepEqual(toggleFilter(active, 'tag:b'), [...active, 'tag:b']);
  assert.deepEqual(toggleFilter(['mood:平静', 'month:2025-12', 'photos'], 'month:2026-01'), [
    'mood:平静',
    'photos',
    'month:2026-01',
  ]);
  assert.deepEqual(toggleFilter(['special:favorite', 'special:cooked'], 'special:uncooked'), [
    'special:favorite',
    'special:uncooked',
  ]);
  assert.deepEqual(toggleFilter(active, 'all'), []);
});
test('分数、全角数字及范围按完整数量计算，无效分数保留原文', () => {
  const r = {
    id: 'a',
    title: '甲',
    ingredients: [
      '盐 1/2勺',
      '牛奶 100-150ml',
      '鸡蛋 １～２个',
      '水 0.1 至 0.2 升',
      '糖 1/0勺',
      '油 1／4 大勺',
    ],
  };
  const amounts = Object.fromEntries(
    createGroceryList([r, { ...r, id: 'b', title: '乙' }]).items.map((item) => [
      item.name,
      item.amount,
    ]),
  );
  assert.deepEqual(amounts, {
    盐: '1 勺',
    牛奶: '200–300 毫升',
    鸡蛋: '2–4 个',
    水: '200–400 毫升',
    '糖 1/0勺': '按需购买',
    油: '0.5 大勺',
  });
});
test('移除菜谱最后一个采购项后允许再次加入，不影响同名菜谱', () => {
  const a = { id: 'a', title: '汤', ingredients: ['青菜 1棵'] };
  const b = { id: 'b', title: '汤', ingredients: ['番茄 2个'] };
  const list = createGroceryList([a, b]);
  const next = keepRows(
    list,
    list.items.filter((row) => row.name !== '青菜'),
  );
  assert.equal(inGroceryList(next, a), false);
  assert.equal(inGroceryList(next, b), true);
  assert.equal(appendRecipes(next, [a]).added, 1);
});
test('更新菜谱只替换它的待买份额，已购、手动项及其他菜谱用量不变', () => {
  const a = { id: 'a', title: '甲', ingredients: ['水 200ml', '红茶 1包'] };
  const b = { id: 'b', title: '乙', ingredients: ['水 0.1升'] };
  const list = createGroceryList([a, b]);
  list.items.find((row) => row.name === '红茶').checked = true;
  list.items.push({ name: '保鲜膜', amount: '', sources: [], checked: false });
  const changed = { ...a, ingredients: ['水 300ml', '红茶 1包', '糖 20克'] };
  assert.equal(changedIngredients(list, changed), true);
  const next = refreshIngredients(list, changed);
  assert.equal(next.items.find((row) => row.name === '水').amount, '400 毫升');
  assert.equal(next.items.filter((row) => row.name === '红茶').length, 1);
  assert.ok(next.items.find((row) => row.name === '红茶').checked);
  assert.ok(next.items.some((row) => row.name === '保鲜膜'));
  assert.equal(changedIngredients(next, changed), false);
  assert.equal(list.items.find((row) => row.name === '水').amount, '300 毫升');
  const empty = createGroceryList([{ ...a, ingredients: [] }]);
  assert.deepEqual(refreshIngredients(empty, a).missing, []);
});

test('采购清单合计后再取整，带分数保留原文，旧清单仅在可以拆分时提供更新', () => {
  const recipe = { id: 'a', title: '甲', ingredients: ['盐 1/3勺', '蜂蜜 1½勺'] };
  const list = createGroceryList([recipe, { ...recipe, id: 'b' }, { ...recipe, id: 'c' }]);
  assert.equal(list.items.find((v) => v.name === '盐').amount, '1 勺');
  assert.equal(list.items.find((v) => v.name === '蜂蜜 1½勺').amount, '按需购买');
  const old = {
    titles: ['甲'],
    items: [{ name: '盐', sources: ['甲'], amount: '3 勺', checked: false }],
    missing: [],
  };
  assert.equal(changedIngredients(old, recipe), true);
  assert.equal(
    refreshIngredients(old, recipe).items.find((v) => v.name === '盐').amount,
    '0.333333 勺',
  );
  old.items[0].sources.push('乙');
  assert.equal(changedIngredients(old, recipe), false);
});

test('取景裁切与竖屏预览一致，横屏摄像头裁两边，竖屏裁上下', () => {
  assert.deepEqual(frameCrop(1920, 1080), { x: 555, y: 0, w: 810, h: 1080 });
  assert.deepEqual(frameCrop(1080, 1920), { x: 0, y: 240, w: 1080, h: 1440 });
  assert.deepEqual(frameCrop(900, 1200), { x: 0, y: 0, w: 900, h: 1200 });
});

test('我的参考只显示拍照参考分类中未删除的图片，保留对应资料入口', () => {
  const doc = {
    id: 'a',
    title: '一张照片',
    category: '拍照参考',
    attachments: [
      { id: 'photo1', type: 'image/webp' },
      { id: 'pdf', type: 'application/pdf' },
      { id: 'photo2', type: 'image/jpeg' },
    ],
  };
  const refs = referenceGuides([
    doc,
    { ...doc, id: 'b', category: '其他' },
    { ...doc, id: 'c', deletedAt: 1 },
  ]);
  assert.deepEqual(
    refs.map((item) => [item.attachmentId, item.documentId]),
    [
      ['photo1', 'a'],
      ['photo2', 'a'],
    ],
  );
  assert.equal(referenceGuides([{ ...doc, category: '家庭' }]).length, 0);
});

test('拍摄模板的示例图和插画都存在并已加入离线缓存', () => {
  const worker = readFileSync(new URL('../public/service-worker.js', import.meta.url), 'utf8');
  for (const subject of ['美食', '人像'])
    assert.equal(presets.filter((item) => item.subject === subject).length, 4);
  assert.equal(new Set(presets.map((item) => item.id)).size, presets.length);
  for (const { id, source } of [...presets, { id: 'camera', source: '/studio/camera.webp' }]) {
    assert.ok(existsSync(new URL('../public' + source, import.meta.url)));
    assert.ok(worker.includes("'" + id + "'"));
  }
});

test('实拍参考逐张对应独立本地 WebP 和摄影来源', () => {
  assert.equal(photographs.length, 3000);
  for (const keys of [
    photographs.map((p) => p.id),
    photographs.map((p) => p.credit.slug),
    photographs.map((p) => p.source),
  ]) {
    assert.equal(new Set(keys).size, photographs.length);
  }
  const hashes = new Set();
  let size = 0;
  for (const photo of photographs) {
    assert.match(photo.source, /^\/gallery\/\d+\.webp$/);
    assert.ok(photo.title && photo.credit.author && photo.credit.slug);
    const image = readFileSync(new URL('../public' + photo.source, import.meta.url));
    assert.equal(image.toString('ascii', 8, 12), 'WEBP');
    assert.equal(image.length, photo.bytes);
    assert.ok(photo.style && photo.lighting && photo.credit.width && photo.credit.height);
    hashes.add(createHash('sha256').update(image).digest('hex'));
    size += image.length;
  }
  assert.equal(hashes.size, 3000);
  assert.ok(size < 160 * 1024 * 1024);
});

test('全场景推荐不重不漏，按场景下载覆盖全部主题', () => {
  assert.equal(scenes.length, 14);
  assert.equal(inspiration.length, 3000);
  assert.equal(new Set(inspiration.map((p) => p.id)).size, 3000);
  assert.deepEqual(
    inspiration.slice(0, scenes.length).map((p) => p.subject),
    scenes,
  );
  for (const scene of scenes) {
    const pack = explorePhotos(scene, '', 0);
    assert.ok(pack.length > 25, scene);
    assert.ok(pack.every((p) => p.subject === scene && p.position && p.composition && p.light));
    assert.ok(pack.reduce((sum, p) => sum + p.bytes, 0) < 32 * 1024 * 1024);
  }
  for (const query of [
    '海边日落',
    '咖啡馆拍照',
    '引导线',
    '三分法',
    '对称',
    '雨天街道',
    '雪景',
    '夜景',
    '猫咪',
    '城市街拍',
    '花草',
    '黑白',
    '旅行',
  ])
    assert.ok(searchPhotos(photographs, query).length > 0, query);
});
test('实拍按拍摄主题分组，每组有多张照片和完整拍摄提示', () => {
  assert.equal(topicsFor('美食').length + topicsFor('人像').length, 19);
  for (const [subject, count] of [
    ['美食', 192],
    ['人像', 168],
  ]) {
    const photos = explorePhotos(subject, '', 0);
    assert.equal(photos.length, count);
    assert.equal(new Set(photos.map((p) => p.id)).size, count);
    const topics = topicsFor(subject);
    assert.equal(new Set(photos.slice(0, topics.length).map((p) => p.label)).size, topics.length);
    for (const topic of topics) {
      const group = explorePhotos(subject, topic, 0);
      assert.ok(group.length >= 15);
      assert.ok(
        group.every(
          (p) =>
            p.label === topic && p.subject === subject && p.position && p.composition && p.light,
        ),
      );
    }
  }
  assert.deepEqual(explorePhotos('我的参考', '', 0), []);
  assert.deepEqual(explorePhotos('人像', '轮廓模板', 0), []);
});

test('换一批会轮换照片，浏览到末尾后从头接续', () => {
  for (const topic of ['', ...topicsFor('美食')]) {
    const list = explorePhotos('美食', topic, 0);
    assert.deepEqual(explorePhotos('美食', topic, 8), [...list.slice(8), ...list.slice(0, 8)]);
    assert.deepEqual(explorePhotos('美食', topic, list.length), list);
  }
});

test('拍照搜索支持多词组合、主题、常用说法和英文摄影师', () => {
  assert.equal(searchPhotos(photographs, '   '), photographs);
  const cakes = searchPhotos(photographs, '  蛋糕   特写 ');
  assert.ok(cakes.length >= 2);
  assert.ok(cakes.every((photo) => photo.title.includes('蛋糕') && photo.label === '细节特写'));
  assert.ok(searchPhotos(photographs, '人像 靠窗').some((photo) => photo.title === '窗边托腮'));
  assert.ok(searchPhotos(photographs, '人像 背影').some((photo) => photo.title === '登顶背影'));
  assert.ok(
    searchPhotos(photographs, 'ＨＵＭＰＨＲＥＹ 俯拍').some(
      (photo) => photo.title === '莓果华夫饼',
    ),
  );
  assert.equal(searchPhotos(photographs, '美食 坐姿').length, 0);
  assert.equal(searchPhotos(photographs, '没有这样的参考照片').length, 0);
});

test('可查找轮廓模板、导入图片的文件名与资料信息，跳过已删除资料', () => {
  const doc = {
    id: 'doc',
    category: '拍照参考',
    title: '周末野餐',
    description: '山顶日落',
    tags: ['露营'],
    attachments: [{ id: 'file', name: 'SunSet.JPG', type: 'image/jpeg' }],
  };
  const guides = [
    ...photographs,
    ...presets,
    ...referenceGuides([doc, { ...doc, id: 'old', deletedAt: 1 }]),
  ];
  assert.deepEqual(
    searchPhotos(guides, '野餐 sunset 日落 露营').map((item) => item.id),
    ['ref:file'],
  );
  assert.deepEqual(
    searchPhotos(guides, '轮廓模板 窗边').map((item) => item.id),
    ['sit'],
  );
  assert.equal(searchPhotos(guides, '实拍').length, 3000);
});

test('批量整理跳过超限及未变化的记录，不截断原标签', () => {
  const full = Array.from({ length: 12 }, (_, i) => '标签' + i);
  const records = [
    { id: 'full', category: '常用', tags: full },
    { id: 'same', category: '常用', tags: ['新增'] },
    { id: 'ok', category: '常用', tags: full.slice(0, 11) },
  ];
  assert.equal(parseTags([...full, '新增'].join('，')).length, 13);
  const plan = planOrganization(records, undefined, ['新增']);
  assert.deepEqual(
    plan.map((entry) => entry.original.id),
    ['ok'],
  );
  assert.equal(plan[0].updated.tags.length, 12);
  assert.equal(plan[0].updated.tags.at(-1), '新增');
  assert.deepEqual(records[0].tags, full);
  assert.equal(planOrganization(records, '其他', []).length, 3);
});

function offlineInstall({
  failures = 0,
  version = 'current',
  brokenImage = false,
  slowImage = false,
  stalled = 0,
  reuse = false,
  stalePage = false,
  staleBuild = false,
  fingerprints,
  sizes,
} = {}) {
  const events = {};
  const requests = [];
  const messages = [];
  const stores = new Map();
  let attempts = 0;
  const self = {
    location: { href: 'https://localhost/service-worker.js?v=current' },
    clients: {
      matchAll: async () => [{ postMessage: (data) => messages.push(data) }],
      claim: async () => {},
    },
    registration: reuse
      ? { active: { scriptURL: 'https://localhost/service-worker.js?v=old' } }
      : {},
    addEventListener: (name, cb) => (events[name] = cb),
  };
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    match: async (path, options) => {
      assert.equal(options.cacheName, 'life-manual-old');
      if (fingerprints?.[path])
        return new Response('image', { headers: { 'content-type': 'image/webp' } });
      if (path === '/assets/pdf.js')
        return new Response('pdf()', { headers: { 'content-type': 'application/javascript' } });
      if (path === '/assets/styles.css')
        return new Response('cached', { headers: { 'content-type': 'text/css' } });
    },
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const data = stores.get(name);
      return {
        keys: async () =>
          [...data.keys()].map((path) => ({ url: new URL(path, 'https://localhost').href })),
        put: async (path, res) => data.set(path, res),
        match: async (path) => data.get(path)?.clone(),
      };
    },
  };
  const fetch = async (url, { signal } = {}) => {
    requests.push(url);
    const path = url.split('?')[0];
    if (slowImage && path.startsWith('/studio/')) {
      return new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(Error('timeout'))),
      );
    }
    if (path === '/offline-assets.json')
      return Response.json({
        version,
        versionedShell: staleBuild,
        fingerprints,
        entry: '/assets/main.js',
        sizes,
        reader: ['/assets/pdf.js'],
        icons: ['/icons/cat.png'],
        deferred: ['/assets/PhotoPage.js', '/assets/photo-index.js'],
        gallery: ['/gallery/1.webp'],
      });
    if (stalePage && url === '/') return new Response('<script src="/assets/old.js"></script>');
    if (path === '/')
      return new Response(
        '<script src="/assets/main.js"></script><link href="/assets/styles.css">',
      );
    if (path === '/assets/main.js') {
      if (++attempts <= stalled)
        return new Promise((_, reject) =>
          signal.addEventListener('abort', () => reject(Error('aborted'))),
        );
      if (attempts <= failures) return new Response('offline', { status: 503 });
      return new Response('app()', { headers: { 'content-type': 'application/javascript' } });
    }
    if (path.endsWith('.js'))
      return new Response('gallery()', { headers: { 'content-type': 'application/javascript' } });
    if (path.endsWith('.css'))
      return new Response('body{}', { headers: { 'content-type': 'text/css' } });
    if (brokenImage && path.startsWith('/gallery/'))
      return new Response('missing', { status: 404 });
    return new Response('image', { headers: { 'content-type': 'image/webp' } });
  };
  const worker = readFileSync(new URL('../public/service-worker.js', import.meta.url), 'utf8');
  runInNewContext(worker, {
    URL,
    Response,
    self,
    crypto: globalThis.crypto,
    caches,
    fetch,
    AbortController,
    clearTimeout,
    setTimeout: (callback) => setTimeout(callback, 0),
  });
  let pending;
  events.install({ waitUntil: (promise) => (pending = promise) });
  const extras = () => {
    let task;
    events.message({ data: { type: 'CACHE_EXTRAS' }, waitUntil: (promise) => (task = promise) });
    return task;
  };
  const activate = () => {
    let task;
    events.activate({ waitUntil: (promise) => (task = promise) });
    return task;
  };
  return { pending, stores, attempts: () => attempts, requests, messages, extras, activate };
}

test('主程序暂时下载失败会重试，安装不预下载任何实拍', async () => {
  const install = offlineInstall({ failures: 1, brokenImage: true });
  await install.pending;
  assert.equal(install.attempts(), 2);
  const cache = install.stores.get('life-manual-current');
  assert.ok(cache.has('/') && cache.has('/assets/main.js') && cache.has('/assets/styles.css'));
  assert.ok(cache.has('/assets/PhotoPage.js') && cache.has('/assets/photo-index.js'));
  assert.ok(!install.stores.has('life-manual-gallery-v1'));
});

test('安装不等待图标、插画和 PDF，新版启动后再补齐可选资源', async () => {
  const install = offlineInstall({ slowImage: true });
  await install.pending;
  const cache = install.stores.get('life-manual-current');
  assert.ok(cache.has('/') && cache.has('/offline-assets.json'));
  assert.equal(
    install.requests.some((url) => /studio|icons|pdf/.test(url)),
    false,
  );
  await install.extras();
  assert.ok(cache.has('/icons/cat.png') && cache.has('/assets/pdf.js'));
  assert.ok(install.requests.includes('/studio/recipe.webp'));
  assert.equal(cache.has('/studio/recipe.webp'), false);
});

test('新旧页面短暂不一致会重新取清单和首页，复用不变的静态文件', async () => {
  const install = offlineInstall({ stalePage: true, reuse: true });
  await install.pending;
  assert.ok(install.requests.includes('/?build=current'));
  assert.ok(install.requests.includes('/offline-assets.json?build=current'));
  assert.equal(install.requests.includes('/assets/styles.css'), false);
  assert.equal(
    await install.stores.get('life-manual-current').get('/assets/styles.css').text(),
    'cached',
  );
});

test('单个请求卡住后中止并重试，核心资源齐全才报告完成', async () => {
  const install = offlineInstall({ stalled: 1 });
  await install.pending;
  assert.equal(install.attempts(), 2);
  assert.deepEqual(
    install.messages.filter((m) => !m.shell && !m.retryFile).map(({ done }) => done),
    [0, 1, 2, 3, 4],
  );
  assert.equal(install.messages.at(-1).total, 4);
  assert.equal(install.messages.at(-1).fileRetries, 1);
  assert.equal(install.messages.find((m) => m.retryFile)?.retryFile, '/assets/main.js');
  assert.equal(install.messages.at(-1).active.length, 0);
});

test('按待下载的字节数计算进度，排除已复用的缓存，重试不重复计数', async () => {
  const install = offlineInstall({
    reuse: true,
    failures: 1,
    sizes: {
      '/assets/main.js': 5,
      '/assets/styles.css': 999,
      '/assets/PhotoPage.js': 9,
      '/assets/photo-index.js': 9,
    },
  });
  await install.pending;
  const start = install.messages.find((m) => m.total);
  assert.equal(start.reused, 1);
  assert.equal(start.size, 23);
  assert.equal(start.bytes, 0);
  assert.ok(
    start.active.includes('/assets/main.js') && !start.active.includes('/assets/styles.css'),
  );
  assert.equal(install.messages.at(-1).bytes, 23);
  assert.equal(install.messages.at(-1).done, 4);
  assert.equal(install.attempts(), 2);
});

test('持续超时不会切换版本，保留成功下载的文件供重试', async () => {
  const install = offlineInstall({ stalled: 3 });
  await assert.rejects(install.pending, /下载超时/);
  assert.equal(install.messages.at(-1).reason, 'timeout');
  const cache = install.stores.get('life-manual-current');
  assert.ok(!cache.has('/') && cache.has('/assets/styles.css'));
});

test('核心脚本持续失败时拒绝安装，避免用不完整的版本替代旧缓存', async () => {
  const install = offlineInstall({ failures: 10 });
  await assert.rejects(install.pending, /资源不可用/);
  assert.equal(install.attempts(), 3);
  assert.equal(install.stores.get('life-manual-current').has('/'), false);
});
test('不同发布版本的离线清单与页面不可混用', async () => {
  const install = offlineInstall({ version: 'future' });
  await assert.rejects(install.pending, /版本不匹配/);
  assert.equal(install.attempts(), 0);
});

test('即使入口脚本同名，也不能将上一版首页和新版清单混用', async () => {
  const install = offlineInstall({ staleBuild: true });
  await assert.rejects(install.pending, /版本不匹配/);
  assert.equal(install.messages.filter((m) => m.shell).at(-1).fileRetries, 2);
  assert.equal(install.attempts(), 0);
});

test('激活时按实际内容复用插画和带指纹的 PDF 组件，已改动的资源仍重新获取', async () => {
  const install = offlineInstall({
    reuse: true,
    fingerprints: {
      '/studio/recipe.webp': createHash('sha256').update('image').digest('hex'),
      '/icons/cat.png': createHash('sha256').update('changed').digest('hex'),
    },
  });
  await install.pending;
  await install.activate();
  await install.extras();
  const cache = install.stores.get('life-manual-current');
  assert.ok(cache.has('/studio/recipe.webp') && cache.has('/assets/pdf.js'));
  assert.ok(!install.requests.includes('/studio/recipe.webp'));
  assert.ok(!install.requests.includes('/assets/pdf.js'));
  assert.ok(install.requests.includes('/icons/cat.png'));
});

test('主屏幕首次备份提前到第七天，此后仍为三十天', () => {
  const start = Date.UTC(2026, 0, 1);
  const due = start + 7 * 86400000;
  assert.equal(isBackupOverdue(start, due - 1, true), false);
  assert.equal(isBackupOverdue(start, due, true), true);
  assert.equal(isBackupOverdue(start, due), false);
});
test('缩略图与 3000 张实拍对应，浏览时不需要整套原图', () => {
  let total = 0;
  for (const photo of photographs) {
    const preview = readFileSync(
      new URL(
        '../public' + photo.source.replace('/gallery/', '/gallery-preview/'),
        import.meta.url,
      ),
    );
    assert.equal(preview.toString('ascii', 8, 12), 'WEBP');
    assert.ok(preview.length <= photo.bytes);
    total += preview.length;
  }
  assert.ok(total < 35 * 1048576);
});
test('瀑布流保留全部高度，远距离滚动只挂载邻近卡片并保留焦点', () => {
  const { rows, height } = layoutColumn(inspiration, 168, 73, 12);
  assert.equal(rows.length, 3000);
  assert.equal(height, rows.at(-1).bottom);
  for (const row of [rows[0], rows[1250], rows.at(-1)]) {
    const selected = visibleCards(rows, row.top - 800, row.top + 1600, rows[2].photo.id);
    assert.ok(selected.length < 32 && selected.includes(row) && selected.includes(rows[2]));
    assert.ok(
      selected.every(
        (r) => r === rows[2] || (r.bottom >= row.top - 800 && r.top <= row.top + 1600),
      ),
    );
  }
  const rotated = layoutColumn(inspiration, 250, 75, 18);
  assert.ok(rotated.height > height);
  assert.deepEqual(layoutColumn([], 168, 73, 12), { rows: [], height: 0 });
});

const legacyDoc = {
  id: 'doc1',
  category: '发票与保修',
  description: '',
  important: false,
  title: '冰箱发票',
  date: '今天',
  createdAt: 42,
};
test('旧分类保留原值，快捷分类可切换，参考图只在搜索或指定分类下出现', () => {
  assert.equal(folderFor(legacyDoc), '发票票据');
  assert.equal(folderFor({ ...legacyDoc, expiryDate: '2028-02-28' }), '保修说明');
  assert.equal(folderFor({ ...legacyDoc, title: '冰箱说明书' }), '保修说明');
  assert.equal(legacyDoc.category, '发票与保修');
  assert.deepEqual(toggleFilter(['cabinet:证件资料', 'saved'], 'category:拍照参考'), [
    'saved',
    'category:拍照参考',
  ]);
  const photo = { ...legacyDoc, category: '拍照参考' };
  assert.equal(inCabinet(photo, [], ' '), false);
  assert.equal(inCabinet(photo, ['category:拍照参考'], ''), true);
  assert.equal(inCabinet(photo, [], '冰箱'), true);
});

test('购买信息在旧备份中可选，支持检索并校验金额和日期', () => {
  const warranty = cleanWarranty({
    price: ' 123.50 ',
    model: ' abc ',
    serial: ' ',
    purchasedOn: '2024-02-29',
  });
  assert.deepEqual(warranty, { purchasedOn: '2024-02-29', price: '123.50', model: 'abc' });
  assert.equal(warrantyEnd(warranty.purchasedOn, 12), '2025-02-28');
  assert.equal(warrantyEnd('2024-01-31', 1), '2024-02-29');
  assert.equal(validWarranty({ price: '-1' }), false);
  assert.equal(validWarranty({ purchasedOn: '2025-02-29' }), false);
  const updated = { ...legacyDoc, pinned: true, masked: false, warranty };
  const restore = (doc) => parseBackup({ ...oldBackup, documents: [doc] }).documents[0];
  assert.deepEqual(restore(legacyDoc), legacyDoc);
  assert.deepEqual(restore(updated), updated);
  assert.throws(() => restore({ ...updated, masked: 'false' }));
  assert.throws(() => restore({ ...updated, warranty: { price: '3.333' } }));
  assert.equal(
    searchHits({ kind: 'document', item: updated }, ['abc'])[0].target,
    'warranty:model',
  );
});

test('遮挡资料只按标题与分类检索，缩略图和摄影参考均不泄露', () => {
  const item = {
    ...legacyDoc,
    masked: true,
    category: '拍照参考',
    ocrText: '号码',
    tags: ['标签'],
    description: '说明',
    warranty: { model: '产品' },
    attachments: [{ id: 'i', name: '私人照片', type: 'image/png' }],
  };
  const record = { kind: 'document', item };
  assert.equal(recordText(record), '冰箱发票 拍照参考');
  assert.equal(recordSummary(record), '预览已隐藏');
  assert.equal(recordImage(record), undefined);
  assert.deepEqual(referenceGuides([item]), []);
});
test('识别文字可提取编号、地址和电话并去重', () => {
  assert.deepEqual(
    copyableFields('发 票 号 码：00123\n地址： 南 京 路 21 号\n电话 13800000000\n号码：00123'),
    [
      { label: '发票号码', value: '00123' },
      { label: '地址', value: '南京路 21 号' },
      { label: '电话', value: '13800000000' },
    ],
  );
});
test('扫描 PDF 可按输入顺序读取多页和横竖方向', async () => {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const jpeg = new Blob([new Uint8Array([255, 216, 255, 217])]);
  assert.throws(() => makePdf([]));
  const pdf = makePdf([
    { jpeg, width: 20, height: 10 },
    { jpeg, width: 10, height: 20 },
  ]);
  assert.equal(pdf.type, 'application/pdf');
  const task = getDocument({ data: new Uint8Array(await pdf.arrayBuffer()) });
  try {
    const doc = await task.promise;
    assert.equal(doc.numPages, 2);
    assert.deepEqual((await doc.getPage(1)).view, [0, 0, 842, 595]);
    assert.deepEqual((await doc.getPage(2)).view, [0, 0, 595, 842]);
  } finally {
    await task.destroy();
  }
});

test('跨分类继续新资料草稿时，分类和遮挡状态不会被新入口覆盖', () => {
  const base = { category: '证件资料', masked: true, title: '' };
  const value = { ...base, title: '护照' };
  const draft = { base, value, revision: '{}' };
  assert.deepEqual(
    restoreDraft(draft, '{}', { category: '其他', masked: false, title: '' }).value,
    value,
  );
});
test('涉及隐私资料的备份冲突不展示任一版本的正文、附件名与保修字段', () => {
  const local = {
    ...legacyDoc,
    masked: true,
    description: '私密正文',
    warranty: { model: '秘密型号' },
    attachments: [{ id: 'pic', name: '私人图片', type: 'image/jpeg' }],
  };
  const backup = {
    ...local,
    masked: false,
    description: '历史原文',
    warranty: { model: '旧型号' },
  };
  const changes = conflictChanges(local, backup, new Set(['pic']));
  assert.ok(changes.some((c) => c.label === '隐私遮挡'));
  assert.doesNotMatch(JSON.stringify(changes), /私密正文|秘密型号|私人图片|历史原文|旧型号/);
});

const dayNote = {
  id: 'sun',
  title: '踏青',
  mood: '开心',
  content: '上午散步',
  createdAt: new Date(2026, 3, 1, 11).getTime(),
  entryDate: '2024-02-29',
  place: '杭州',
  weather: '晴',
  favorite: true,
  tags: ['旅行', '生活'],
};
test('补记按选定日期归档，旧随记仍按本机原日期排列', () => {
  const old = {
    ...dayNote,
    id: 'old',
    entryDate: undefined,
    createdAt: new Date(2025, 0, 1, 9).getTime(),
  };
  assert.equal(noteDay(old), '2025-01-01');
  assert.equal(dayLabel('2024-02-29', '2024-03-01'), '昨天 · 2月29日');
  assert.deepEqual([dayNote, old].sort(compareNotes), [old, dayNote]);
  assert.equal(journalMatch(dayNote, 'anniversary', '2028-02-29'), true);
  assert.equal(journalMatch(dayNote, 'day:2024-02-29', '2026-04-01'), true);
  assert.deepEqual(journalMonths([old, dayNote]), [
    ['2025-01', 1],
    ['2024-02', 1],
  ]);
  assert.deepEqual(toggleFilter(['day:2024-02-29', 'voice'], 'month:2024-02'), [
    'voice',
    'month:2024-02',
  ]);
  assert.deepEqual(toggleFilter(['anniversary', 'starred'], 'day:2024-02-29'), [
    'starred',
    'day:2024-02-29',
  ]);
});
test('心情日历按周一开头，处理闰月、跨年和同日多条图文录音', () => {
  const days = calendarDays('2024-02');
  assert.equal(days[3], '2024-02-01');
  assert.equal(days.at(-1), '2024-02-29');
  assert.equal(calendarDays('2025-02').at(-1), '2025-02-28');
  assert.equal(shiftMonth('2025-12', 1), '2026-01');
  assert.equal(shiftMonth('2025-01', -1), '2024-12');
  const second = {
    ...dayNote,
    id: 'b',
    mood: '平静',
    audio: { id: 'a' },
    photos: [{ id: 'p1' }, { id: 'p2' }],
  };
  const stats = monthStats([dayNote, second, { ...dayNote, entryDate: '2024-03-01' }], '2024-02');
  assert.equal(stats.days.size, 1);
  assert.equal(stats.entries, 2);
  assert.equal(stats.photos, 2);
  assert.equal(stats.audio, 1);
  assert.equal(stats.counts.get('开心'), 1);
  assert.equal(stats.counts.get('平静'), 1);
  assert.ok(journalMatch(second, 'voice', ''));
  assert.ok(journalMatch(dayNote, 'starred', ''));
  assert.ok(!journalMatch(dayNote, 'voice', ''));
});
test('随记地点、天气、日期和标签可搜索，完整备份保留可选字段', () => {
  const hits = recordText({ kind: 'note', item: dayNote });
  for (const query of ['杭州', '晴', '2024-02-29', '#旅行']) assert.ok(hits.includes(query));
  const restore = (note) => parseBackup({ ...oldBackup, version: 4, notes: [note] }).notes[0];
  assert.deepEqual(restore(dayNote), dayNote);
  for (const bad of [
    { entryDate: '2025-02-29' },
    { favorite: 1 },
    { tags: [null] },
    { place: 1 },
    { weather: {} },
  ]) {
    assert.throws(() => restore({ ...dayNote, ...bad }));
  }
});
test('恢复跨天随记草稿保留原先选择的日期', () => {
  const base = { entryDate: '2024-04-08', content: '' };
  const value = { ...base, content: '还没写完' };
  assert.deepEqual(
    restoreDraft({ base, value, revision: 'null' }, 'null', { ...base, entryDate: '2024-04-10' })
      .value,
    value,
  );
});

test('所有场景与主题都有新手跟拍，换一组不重复，离线只选可用图片', () => {
  assert.deepEqual(
    exercises.map((e) => e.field),
    ['position', 'composition', 'light'],
  );
  for (const scene of scenes) {
    assert.ok(practiceTips[scene]);
    for (const topic of ['', ...topicsFor(scene)]) {
      const a = practiceSet(inspiration, scene, topic, 0),
        b = practiceSet(inspiration, scene, topic, 1);
      assert.equal(a.length, 3);
      assert.equal(new Set([...a, ...b].map((item) => item.id)).size, 6);
      a.forEach((photo, i) => {
        assert.equal(photo.subject, scene);
        if (topic) assert.equal(photo.label, topic);
        assert.ok(photo[exercises[i].field]);
      });
    }
  }
  assert.deepEqual(practiceSet([], '人像', '', 0), []);
  assert.deepEqual(practiceSet([presets[0]], '美食', '', 4), [presets[0]]);
});
test('想拍清单标记已拍、重新练习与移除互不影响，浏览历史去重且不超过 20 张', () => {
  const first = changePlan([], 'a', 'toggle');
  const list = changePlan(first, 'b', 'toggle');
  const done = changePlan(list, 'a', 'complete');
  assert.deepEqual(done, [
    { id: 'a', done: true },
    { id: 'b', done: false },
  ]);
  assert.deepEqual(changePlan(done, 'a', 'resume'), list);
  assert.deepEqual(changePlan(done, 'b', 'toggle'), [{ id: 'a', done: true }]);
  assert.deepEqual(changePlan(done, 'x', 'complete'), done);
  let recent = [];
  for (let i = 0; i < 25; i++) recent = recentPhotos(recent, String(i));
  assert.equal(recent.length, 20);
  const reordered = recentPhotos(recent, '10');
  assert.equal(reordered[0], '10');
  assert.equal(reordered[1], '24');
  assert.equal(new Set(reordered).size, 20);
  assert.equal(reordered.length, 20);
});
test('横幅、方形和竖幅使用居中裁切，取景与成片比例一致', () => {
  assert.deepEqual(frameCrop(960, 720, '4:3'), { x: 0, y: 0, w: 960, h: 720 });
  assert.deepEqual(frameCrop(960, 720, '1:1'), { x: 120, y: 0, w: 720, h: 720 });
  assert.deepEqual(frameCrop(720, 960, '4:3'), { x: 0, y: 210, w: 720, h: 540 });
  for (const [width, height] of [
    [1920, 1080],
    [1080, 1920],
    [641, 477],
  ]) {
    for (const [ratio, r] of [
      ['4:3', 4 / 3],
      ['1:1', 1],
      ['3:4', 3 / 4],
    ]) {
      const { x, y, w, h } = frameCrop(width, height, ratio);
      assert.ok(Math.abs(w / h - r) < 1e-8);
      assert.ok(x >= 0 && y >= 0);
      assert.ok(Math.abs(2 * x + w - width) < 1e-8);
      assert.ok(Math.abs(2 * y + h - height) < 1e-8);
    }
  }
});

const { installScrollBoundary } = await vite.ssrLoadModule('/src/scrollBoundary.ts');

test('支持原生防回弹时不拦截触摸，兼容模式只阻止当前滚动区域向外拖动', () => {
  const handlers = {};
  class Area {
    constructor(scrollTop = 0) {
      this.scrollTop = scrollTop;
      this.scrollHeight = 600;
      this.clientHeight = 400;
    }
    closest() {
      return null;
    }
  }
  const root = new Area(100);
  const install = (native) =>
    runInNewContext('(' + installScrollBoundary.toString() + ')()', {
      CSS: { supports: () => native },
      document: {
        scrollingElement: root,
        addEventListener: (name, handler) => {
          handlers[name] = handler;
        },
      },
      Element: Area,
      getComputedStyle: () => ({ overflowY: 'auto' }),
      window: { visualViewport: { scale: 1 } },
    });
  install(true);
  assert.deepEqual(handlers, {});
  install(false);
  const panel = new Area();
  const start = () =>
    handlers.touchstart({ target: panel, touches: [{ clientX: 0, clientY: 100 }] });
  const move = (clientY, clientX = 0, count = 1) => {
    let blocked = false;
    handlers.touchmove({
      cancelable: true,
      touches: Array(count).fill({ clientX, clientY }),
      preventDefault: () => {
        blocked = true;
      },
    });
    return blocked;
  };
  start();
  assert.equal(move(140), true);
  assert.equal(move(120), false);
  panel.scrollTop = 200;
  assert.equal(move(80), true);
  assert.equal(move(95), false);
  assert.equal(move(90, 45), false);
  assert.equal(move(60, 45, 2), false);
  handlers.touchcancel();
  assert.equal(move(30), false);
  panel.scrollHeight = panel.clientHeight;
  root.scrollTop = 0;
  start();
  assert.equal(move(135), true);
  root.scrollTop = 100;
  assert.equal(move(160), false);
});
