import { compareCookingDates } from './recipes';
import type { Attachment, DocumentItem, Recipe, NoteEntry } from './types';

export function recordAttachments(item: Recipe | DocumentItem): Attachment[] {
  return (
    item.attachments ??
    (item.hasFile
      ? [
          {
            id: item.id,
            name: item.attachmentName || '附件',
            type: 'ingredients' in item || item.isImage ? 'image/*' : '',
          },
        ]
      : [])
  );
}

export function allAttachments(item: Recipe | DocumentItem | NoteEntry): Attachment[] {
  if ('content' in item) return noteAttachments(item);
  return [
    ...recordAttachments(item),
    ...(item.steps || []).flatMap((step) => step.attachments),
    ...('ingredients' in item
      ? (item.cookingRecords || []).flatMap((record) => record.attachments)
      : []),
  ];
}
export function attachmentIds(item: Recipe | DocumentItem): string[] {
  return allAttachments(item).map((file) => file.id);
}

export function recipeCoverPhoto(item: Recipe): Attachment | undefined {
  const photos = recordAttachments(item).filter((file) => file.type.startsWith('image/'));
  const pinned = item.coverId && photos.find((file) => file.id === item.coverId);
  const latest = item.cookingRecords
    ?.filter((record) => record.attachments.some((file) => file.type.startsWith('image/')))
    .sort(compareCookingDates)[0];
  return pinned || latest?.attachments.find((file) => file.type.startsWith('image/')) || photos[0];
}

export function recipeCover(item: Recipe): { id: string; available: boolean } {
  const cover = recipeCoverPhoto(item);
  return {
    id: cover?.id || item.id,
    available: !!cover,
  };
}

export function noteAttachments(note: NoteEntry): Attachment[] {
  return [...(note.photos ?? []), ...(note.audio ? [note.audio] : [])];
}

export function isPdf(file: Attachment) {
  return file.type.split(';')[0].toLowerCase() === 'application/pdf' || /\.pdf$/i.test(file.name);
}

export function galleryPhotos(item: Recipe | DocumentItem | NoteEntry) {
  if ('content' in item) return item.photos ?? [];
  const recipe = 'ingredients' in item ? item : undefined;
  const cover = recipe && recipeCoverPhoto(recipe);
  const photos = [
    ...(cover ? [cover] : []),
    ...recordAttachments(item),
    ...(item.steps ?? []).flatMap((step) => step.attachments),
    ...[...(recipe?.cookingRecords ?? [])]
      .sort(compareCookingDates)
      .flatMap((entry) => entry.attachments),
  ].filter((f) => f.type.startsWith('image/') && !isPdf(f));
  return [...new Map(photos.map((f) => [f.id, f])).values()];
}
