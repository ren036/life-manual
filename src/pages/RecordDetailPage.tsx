import { CopyText, DocumentDetails } from '../components/DocumentDetails';
import { Highlight } from '../components/SearchMatches';
import { joinChineseWords } from '../recognizedText';
import { RecipeIntro } from '../components/RecipeIntro';
import { DetailAttachment } from '../components/DetailAttachment';
import { ShareRecord } from '../components/ShareRecord';
import { compareCookingDates, unfinishedCooking } from '../recipes';
import { DocumentExpiry } from '../components/DocumentExpiry';
import { ActionIcon, Badge, Button, Group, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { Camera, Pencil, Trash2, Pin, PinOff } from 'lucide-react';
import { ReactNode } from 'react';
import { recordAttachments, recipeCoverPhoto } from '../attachments';
import type { CookingRecord, DocumentItem, Recipe } from '../types';
function DetailSection({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <section className="detail-section">
      <Group justify="space-between" mb="md">
        <Title order={3}>{title}</Title>
        {aside && (
          <Text c="dimmed" size="xs">
            {aside}
          </Text>
        )}
      </Group>
      {children}
    </section>
  );
}
export function RecordDetailPage({
  item,
  today,
  onRenew,
  onPin,
  onOpenRecipe,
  onToggleFavorite,
  onCookedToday,
  onAddCookingRecord,
  onEditCookingRecord,
  onDeleteCookingRecord,
}: {
  item: Recipe | DocumentItem;
  today: string;
  onOpenRecipe: (id: string) => boolean;
  onPin: (item: DocumentItem) => Promise<void>;
  onRenew: (item: DocumentItem, date?: string) => Promise<void>;
  onCookedToday: (item: Recipe) => Promise<void>;
  onToggleFavorite?: (item: Recipe) => void;
  onAddCookingRecord?: (item: Recipe) => void;
  onEditCookingRecord?: (item: Recipe, record: CookingRecord) => void;
  onDeleteCookingRecord?: (item: Recipe, record: CookingRecord) => void;
}) {
  const isRecipe = 'ingredients' in item;
  const attachments = recordAttachments(item);
  const steps = item.steps || [];
  const cookingRecords = isRecipe ? [...(item.cookingRecords || [])].sort(compareCookingDates) : [];
  const description = isRecipe ? item.notes : item.description;
  const pending = unfinishedCooking(cookingRecords);
  const lastCooking = cookingRecords[0];
  const showAttachmentsFirst =
    !isRecipe || (!item.ingredients.length && !steps.length && !description?.trim());
  const photo = isRecipe ? recipeCoverPhoto(item) : undefined;
  // Keep screenshot-only recipes uncropped in their original reading order.
  const cover = showAttachmentsFirst ? undefined : photo;
  const remaining = cover ? attachments.filter((file) => file.id !== cover.id) : attachments;
  const attachmentSection = remaining.length ? (
    <DetailSection title={isRecipe ? '照片与截图' : '图片与附件'} aside={`${remaining.length} 个`}>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        {remaining.map((attachment) => (
          <DetailAttachment key={attachment.id} attachment={attachment} />
        ))}
      </SimpleGrid>
    </DetailSection>
  ) : null;
  return (
    <Stack className="record-detail" gap={0}>
      {isRecipe ? (
        <RecipeIntro
          recipe={item}
          onOpenRecipe={onOpenRecipe}
          cover={cover}
          hasImage={attachments.some((file) => file.type.startsWith('image/'))}
          lastDate={lastCooking?.date}
          onToggleFavorite={onToggleFavorite}
          onCookedToday={onCookedToday}
          pending={!!pending}
          onFinish={(extra) =>
            pending && !extra ? onEditCookingRecord?.(item, pending) : onAddCookingRecord?.(item)
          }
        />
      ) : (
        <Stack component="header" className="record-detail-header" gap="sm">
          <Group gap="xs" className="detail-metadata">
            <Text size="sm" c="dimmed">
              <Highlight field="category" text={item.category} />
            </Text>
            {item.important && (
              <Badge variant="light" color="orange">
                重要资料
              </Badge>
            )}
            {item.tags?.map((tag) => (
              <Text size="sm" c="dimmed" key={tag}>
                #<Highlight field="tag" text={tag} />
              </Text>
            ))}
          </Group>
          <Title order={1}>
            <Highlight field="title" text={item.title} />
          </Title>
          <Group justify="space-between">
            <Text c="dimmed" size="xs">
              {new Date(item.createdAt).toLocaleDateString('zh-CN')}
            </Text>
            <Group gap={4}>
              {!isRecipe && (
                <Button
                  variant="subtle"
                  size="compact-sm"
                  mih={40}
                  leftSection={item.pinned ? <PinOff size={16} /> : <Pin size={16} />}
                  onClick={() => void onPin(item)}
                >
                  {item.pinned ? '取消置顶' : '置顶'}
                </Button>
              )}
              <ShareRecord item={item} />
            </Group>
          </Group>
        </Stack>
      )}
      {!isRecipe && (
        <DocumentExpiry
          key={item.id}
          item={item}
          today={today}
          onUpdate={(date) => onRenew(item, date)}
        />
      )}
      {!isRecipe && <DocumentDetails item={item} />}
      {item.attachmentName && !attachments.some((a) => a.name === item.attachmentName) && (
        <Text size="sm" c="dimmed">
          <Highlight field="legacy" text={item.attachmentName} />
        </Text>
      )}
      {showAttachmentsFirst && attachmentSection}
      {isRecipe && item.ingredients.length > 0 && (
        <DetailSection title="食材" aside={item.ingredients.length + ' 种'}>
          <ul className="recipe-ingredients">
            {item.ingredients.map((ingredient, index) => (
              <li key={index}>
                <Highlight field="ingredient" text={ingredient} />
              </li>
            ))}
          </ul>
        </DetailSection>
      )}
      {!!steps.length && (
        <DetailSection title={isRecipe ? '制作步骤' : '操作步骤'} aside={`${steps.length} 步`}>
          <ol className="detail-steps">
            {steps.map((step, index) => (
              <li key={step.id}>
                <span aria-hidden="true">{index + 1}</span>
                <div>
                  {step.text && (
                    <p>
                      <Highlight field={'step:' + step.id} text={step.text} />
                    </p>
                  )}
                  {!!step.attachments.length && (
                    <SimpleGrid cols={{ base: 1, sm: 2 }}>
                      {step.attachments.map((file) => (
                        <DetailAttachment key={file.id} attachment={file} />
                      ))}
                    </SimpleGrid>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </DetailSection>
      )}
      {description && (
        <DetailSection title={isRecipe ? '心得与备注' : '说明'}>
          <Stack gap={4}>
            {description.split('\n').map((line, index) => (
              <Text key={index}>
                <Highlight field="body" text={line || '\u00a0'} />
              </Text>
            ))}
          </Stack>
        </DetailSection>
      )}
      {!isRecipe && item.ocrText && (
        <details className="editor-options detail-section">
          <summary>{item.masked ? '识别文字' : '识别文字（可用于搜索）'}</summary>
          <CopyText text={item.ocrText} />
          <Stack gap={4}>
            {item.ocrText.split('\n').map((line, index) => (
              <Text key={index}>
                <Highlight field="ocr" text={joinChineseWords(line) || '\u00a0'} />
              </Text>
            ))}
          </Stack>
        </details>
      )}
      {!showAttachmentsFirst && attachmentSection}
      {isRecipe && (
        <DetailSection
          title="下厨记录"
          aside={cookingRecords.length ? `已做 ${cookingRecords.length} 次` : undefined}
        >
          <Stack gap="lg">
            <Button
              variant="subtle"
              leftSection={<Camera size={18} />}
              onClick={() =>
                pending ? onEditCookingRecord?.(item, pending) : onAddCookingRecord?.(item)
              }
            >
              {pending ? '补充本次心得或照片' : '写下厨心得'}
            </Button>
            {pending && (
              <Button variant="subtle" color="gray" onClick={() => onAddCookingRecord?.(item)}>
                另记一次下厨
              </Button>
            )}
            {cookingRecords.map((record, index) => (
              <Stack key={record.id} gap="sm">
                <Group justify="space-between">
                  <Text fw={700}>第 {cookingRecords.length - index} 次</Text>
                  <Group gap={3} wrap="nowrap">
                    <Text c="dimmed" size="sm">
                      {new Date(`${record.date}T00:00:00`).toLocaleDateString('zh-CN')}
                    </Text>
                    <ActionIcon
                      variant="subtle"
                      color="gray"
                      size={44}
                      onClick={() => onEditCookingRecord?.(item, record)}
                      aria-label={`编辑第 ${cookingRecords.length - index} 次下厨记录`}
                    >
                      <Pencil size={14} />
                    </ActionIcon>
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      size={44}
                      onClick={() => onDeleteCookingRecord?.(item, record)}
                      aria-label={`删除第 ${cookingRecords.length - index} 次下厨记录`}
                    >
                      <Trash2 size={14} />
                    </ActionIcon>
                  </Group>
                </Group>
                {record.notes && (
                  <Text>
                    <Highlight field={'cook:' + record.id} text={record.notes} />
                  </Text>
                )}
                <SimpleGrid cols={{ base: 2, sm: 3 }}>
                  {record.attachments.map((attachment) => (
                    <DetailAttachment key={attachment.id} attachment={attachment} />
                  ))}
                </SimpleGrid>
              </Stack>
            ))}
          </Stack>
        </DetailSection>
      )}
    </Stack>
  );
}
