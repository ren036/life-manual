import { favoritePhotoKey } from '../preferences';
import { useLocalStorage } from '@mantine/hooks';
import { photographs } from '../photoGallery';

const byId = new Map(photographs.map((photo) => [photo.id, photo]));
export function usePhotoFavorites() {
  const [ids, setIds] = useLocalStorage<string[]>({
    key: favoritePhotoKey,
    defaultValue: [],
    getInitialValueInEffect: false,
  });
  const likes = new Set(ids);
  function toggle(id: string) {
    setIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [id, ...current],
    );
  }
  return {
    likes,
    toggle,
    favorites: ids.flatMap((id) => byId.get(id) ?? []),
  };
}
