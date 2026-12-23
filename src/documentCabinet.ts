import type { DocumentItem, Warranty } from './types';
import { daysFromDate, renewalDate } from './dueDates';
import { joinChineseWords } from './recognizedText';
import { referenceCategory } from './photoGuides';

export const folders = [
  ['证件资料', '证件卡片'],
  ['发票票据', '发票票据'],
  ['家庭与房屋', '家庭资料'],
  ['保修说明', '保修说明'],
  ['医疗健康', '医疗健康'],
  ['合同文件', '合同文件'],
] as const;

export function folderFor(doc: DocumentItem) {
  // Older records used one shared category. Do not rewrite their stored value.
  if (doc.category === '发票与保修')
    return doc.warranty || doc.expiryDate || /保修|说明书|售后/.test(doc.title)
      ? '保修说明'
      : '发票票据';
  return doc.category;
}

export function inCabinet(doc: DocumentItem, active: string[], query: string) {
  if (doc.category !== referenceCategory) return true;
  return !!query.trim() || active.includes('category:' + referenceCategory);
}

export const warrantyLabels = {
  purchasedOn: '购买日期',
  price: '购买价格（元）',
  model: '产品型号',
  serial: '序列号',
  servicePhone: '售后电话',
  seller: '购买渠道',
} satisfies Record<keyof Warranty, string>;

export function warrantyEntries(value?: Warranty) {
  return (Object.keys(warrantyLabels) as (keyof Warranty)[]).flatMap((key) => {
    const text = value?.[key]?.trim();
    return text ? [{ key, label: warrantyLabels[key], text }] : [];
  });
}
export function cleanWarranty(value: Warranty) {
  const entries = warrantyEntries(value);
  if (!entries.length) return undefined;
  return Object.fromEntries(entries.map((e) => [e.key, e.text])) as Warranty;
}
export function validWarranty(value: unknown) {
  if (value === undefined) return true;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value).every(
    ([key, v]) =>
      Object.hasOwn(warrantyLabels, key) &&
      typeof v === 'string' &&
      (key !== 'price' || /^\d{1,12}(?:\.\d{1,2})?$/.test(v)) &&
      (key !== 'purchasedOn' || daysFromDate(v) !== undefined),
  );
}
export function warrantyEnd(start: string, months: number) {
  return daysFromDate(start) !== undefined && Number.isInteger(months) && months > 0
    ? renewalDate(start, months, start)
    : '';
}

export function copyableFields(text: string) {
  const fields: { label: string; value: string }[] = [];
  const seen = new Set<string>();
  function add(label: string, value: string) {
    const clean = value.trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    fields.push({ label, value: clean });
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = joinChineseWords(raw).trim();
    const pair = line.match(/^([^：:]{1,14})[：:]\s*(.+)$/);
    if (pair && !/^https?$/i.test(pair[1])) add(pair[1], pair[2]);
    if (!pair) {
      const match = raw
        .trim()
        .match(
          /^(发票号码|发票代码|发票号|证件号码|身份证号|订单号|合同编号|保单号|序列号|编号|联系电话|售后电话|电话|地址|住址|收件地址|型号)\s+(.+)$/,
        );
      if (match) add(match[1], joinChineseWords(match[2]));
    }
    for (const m of line.matchAll(
      /(?:^|[^\w])(1[3-9]\d{9}|0\d{2,3}-\d{7,8}|400-\d{3}-\d{4})(?!\d)/g,
    ))
      add('电话', m[1]);
    if (fields.length >= 12) break;
  }
  return fields.slice(0, 12);
}
