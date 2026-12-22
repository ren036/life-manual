export const searchKeys = {
  records: 'life-manual:recent-records',
  photos: 'life-manual:recent-photos',
};
export const favoritePhotoKey = 'life-manual:favorite-photos';
export function clearPersonalPreferences() {
  for (const key of [...Object.values(searchKeys), favoritePhotoKey]) localStorage.removeItem(key);
}
