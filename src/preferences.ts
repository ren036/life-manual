export const searchKeys = {
  records: 'life-manual:recent-records',
  photos: 'life-manual:recent-photos',
};
export const recentDocumentKey = 'life-manual:recent-documents';
export const favoritePhotoKey = 'life-manual:favorite-photos';
export const photoPlanKey = 'life-manual:photo-plan';
export const recentPhotoKey = 'life-manual:recent-photos-viewed';
export function clearPersonalPreferences() {
  for (const key of [
    ...Object.values(searchKeys),
    favoritePhotoKey,
    recentDocumentKey,
    photoPlanKey,
    recentPhotoKey,
  ])
    localStorage.removeItem(key);
}
