import { useLocalStorage } from '@mantine/hooks';
import { photoPlanKey, recentPhotoKey } from '../preferences';
import { changePlan, recentPhotos, type PlanItem } from '../photoPractice';

export function usePhotoPlan() {
  const [items, setItems] = useLocalStorage<PlanItem[]>({
    key: photoPlanKey,
    defaultValue: [],
    getInitialValueInEffect: false,
  });
  return {
    items,
    togglePlan: (id: string) => setItems((list) => changePlan(list, id, 'toggle')),
    setDone: (id: string, done: boolean) =>
      setItems((list) => changePlan(list, id, done ? 'complete' : 'resume')),
  };
}

export function useRecentPhotos() {
  const [recent, setRecent] = useLocalStorage<string[]>({
    key: recentPhotoKey,
    defaultValue: [],
    getInitialValueInEffect: false,
  });
  function remember(id: string) {
    setRecent((current) => recentPhotos(current, id));
  }
  return { recent, remember, clear: () => setRecent([]) };
}
