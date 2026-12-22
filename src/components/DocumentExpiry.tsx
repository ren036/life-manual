import { Button, Group, Stack, Text, TextInput } from '@mantine/core';
import { CalendarClock } from 'lucide-react';
import { useState } from 'react';
import { daysFromDate, dueLabel, expiryGroup, renewalDate, dueSoon } from '../dueDates';
import type { DocumentItem } from '../types';
import { Drawer } from './BackLayers';

export function DocumentExpiry({
  item,
  today,
  onUpdate,
}: {
  item: DocumentItem;
  today: string;
  onUpdate: (date: string | undefined) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const original = item.expiryDate;
  function edit() {
    setValue(original ?? '');
    setError('');
    setOpen(true);
  }
  async function save() {
    if (saving || value === (original ?? '') || (value && daysFromDate(value, today) === undefined))
      return;
    setSaving(true);
    try {
      await onUpdate(value || undefined);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新失败，请稍后重试');
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      {original ? (
        <div
          className="document-expiry"
          data-expiry={expiryGroup(original, today)}
          data-urgent={dueSoon(original, today) || undefined}
        >
          <CalendarClock size={22} aria-hidden="true" />
          <div>
            <span>到期或保修日期</span>
            <time dateTime={original}>{original}</time>
          </div>
          <strong>{dueLabel(original, today)}</strong>
          <Button size="compact-sm" mih={38} variant="subtle" onClick={edit}>
            续期或修改
          </Button>
        </div>
      ) : (
        <Button
          variant="subtle"
          size="compact-sm"
          w="fit-content"
          mb="md"
          leftSection={<CalendarClock size={16} />}
          onClick={edit}
        >
          设置到期日
        </Button>
      )}
      <Drawer
        opened={open}
        onClose={() => {
          if (!saving) setOpen(false);
        }}
        title={original ? '续期或修改到期日' : '设置到期日'}
        position="bottom"
        radius="lg"
        size="min(85dvh,420px)"
        closeButtonProps={{ disabled: saving, 'aria-label': '关闭到期日设置' }}
      >
        <Stack maw={500} mx="auto" gap="md">
          <Text size="sm" c="dimmed" truncate>
            {item.title}
            {original ? ' · 原到期日 ' + original : ''}
          </Text>
          <TextInput
            label="新的到期日"
            type="date"
            disabled={saving}
            value={value}
            onChange={(e) => setValue(e.currentTarget.value)}
          />
          <Text size="xs" c="dimmed">
            从{original && (daysFromDate(original, today) ?? -1) >= 0 ? '原到期日' : '今天'}起延长
          </Text>
          <Group gap="xs">
            {[1, 6, 12].map((months) => (
              <Button
                key={months}
                disabled={saving}
                variant="light"
                size="compact-sm"
                mih={38}
                onClick={() => setValue(renewalDate(original, months, today))}
              >
                {months === 12 ? '一年' : months + ' 个月'}
              </Button>
            ))}
            {original && (
              <Button
                size="compact-sm"
                mih={38}
                variant="subtle"
                color="gray"
                disabled={saving}
                onClick={() => setValue('')}
              >
                移除日期
              </Button>
            )}
          </Group>
          {error && (
            <Text size="sm" c="red" role="alert">
              {error}
            </Text>
          )}
          <Button
            loading={saving}
            disabled={
              value === (original ?? '') || (!!value && daysFromDate(value, today) === undefined)
            }
            onClick={() => void save()}
          >
            {value ? '保存到期日' : '确认移除到期日'}
          </Button>
        </Stack>
      </Drawer>
    </>
  );
}
