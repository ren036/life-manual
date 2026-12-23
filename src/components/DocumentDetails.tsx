import { ActionIcon, Button } from '@mantine/core';
import { Copy, Phone } from 'lucide-react';
import { copyableFields, warrantyEntries } from '../documentCabinet';
import type { DocumentItem } from '../types';
import { Highlight } from './SearchMatches';
import { toast, errorToast } from '../toast';
import { joinChineseWords } from '../recognizedText';

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast('已复制');
  } catch {
    errorToast('无法写入剪贴板，请长按文字复制');
  }
}

export function CopyText({ text }: { text: string }) {
  return (
    <Button
      variant="subtle"
      size="xs"
      w="fit-content"
      leftSection={<Copy size={15} />}
      onClick={() => copy(joinChineseWords(text))}
    >
      复制识别文字
    </Button>
  );
}

export function DocumentDetails({ item }: { item: DocumentItem }) {
  const warranty = warrantyEntries(item.warranty);
  const fields = copyableFields([item.description, item.ocrText].join('\n')).filter(
    (f) => !warranty.some((w) => w.text === f.value),
  );
  function row(label: string, text: string, key: string, field?: string) {
    const phone =
      label.includes('电话') && /^\+?[0-9\s()-]{5,24}$/.test(text)
        ? text.replace(/[\s()-]/g, '')
        : '';
    return (
      <div key={key} className="document-fact">
        <dt>{label === '购买价格（元）' ? '购买价格' : label}</dt>
        <dd>
          {field === 'warranty:price' ? '¥ ' : null}
          {field ? <Highlight text={text} field={field} /> : text}
        </dd>
        {phone && (
          <ActionIcon
            variant="subtle"
            component="a"
            aria-label={'拨打' + label}
            href={'tel:' + phone}
            size={40}
          >
            <Phone size={17} />
          </ActionIcon>
        )}
        <ActionIcon
          variant="subtle"
          size={40}
          aria-label={'复制' + label}
          onClick={() => copy(text)}
        >
          <Copy size={17} />
        </ActionIcon>
      </div>
    );
  }
  return (
    <>
      {!!warranty.length && (
        <section className="doc-facts">
          <h3>购买与保修</h3>
          <dl>
            {warranty.map(({ key, label, text }) => row(label, text, key, 'warranty:' + key))}
          </dl>
        </section>
      )}
      {!!fields.length && (
        <section className="doc-facts">
          <h3>快捷复制</h3>
          <dl>{fields.map(({ label, value }) => row(label, value, value))}</dl>
        </section>
      )}
    </>
  );
}
