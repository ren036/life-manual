import { Button, Group, Stack, TextInput, Text } from '@mantine/core';
import { warrantyLabels, warrantyEnd } from '../documentCabinet';
import type { Warranty } from '../types';

export function WarrantyFields({
  category,
  value,
  onChange,
  date,
  onDate,
}: {
  category: string;
  value: Warranty;
  onChange: (next: Warranty) => void;
  date: string;
  onDate: (date: string) => void;
}) {
  const show =
    category === '保修说明' || category === '发票与保修' || Object.keys(value).length > 0;
  return (
    <>
      <details className="editor-options" open={show}>
        <summary>购买与保修信息</summary>
        <Stack gap="sm">
          <Text size="sm" c="dimmed">
            商品照片、发票和说明书都可以放在上方的「图片或文件」中。
          </Text>
          {(Object.keys(warrantyLabels) as (keyof Warranty)[]).map((key) => (
            <TextInput
              key={key}
              label={warrantyLabels[key]}
              value={value[key] ?? ''}
              type={key === 'purchasedOn' ? 'date' : key === 'servicePhone' ? 'tel' : 'text'}
              inputMode={key === 'price' ? 'decimal' : undefined}
              onChange={(e) => onChange({ ...value, [key]: e.currentTarget.value })}
            />
          ))}
          {value.purchasedOn && (
            <Group gap="xs">
              <Text size="sm">从购买日起保修</Text>
              {[1, 2, 3, 5].map((year) => {
                const end = warrantyEnd(value.purchasedOn!, year * 12);
                return (
                  <Button
                    key={year}
                    variant={end && date === end ? 'filled' : 'light'}
                    disabled={!end}
                    size="compact-sm"
                    mih={36}
                    onClick={() => onDate(end)}
                  >
                    {year} 年
                  </Button>
                );
              })}
            </Group>
          )}
        </Stack>
      </details>
      <TextInput
        type="date"
        label={show ? '保修到期日（可手动调整）' : '到期日期（可选）'}
        value={date}
        onChange={(e) => onDate(e.currentTarget.value)}
      />
    </>
  );
}
