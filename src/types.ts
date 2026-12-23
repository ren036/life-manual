export type AppTab =
  'camera' | 'home' | 'records' | 'tasks' | 'profile' | 'notes' | 'recipes' | 'documents';
export type AddMode = 'recipes' | 'documents';

export interface Attachment {
  id: string;
  name: string;
  type: string;
}

export interface DraftAttachment extends Attachment {
  file?: File;
}
export interface PendingAttachment extends Attachment {
  file: File;
}

interface RecordStep {
  id: string;
  text: string;
  attachments: Attachment[];
}

interface RecordContent {
  tags?: string[];
  attachments?: Attachment[];
  steps?: RecordStep[];
}

export interface CookingRecord {
  id: string;
  date: string;
  notes: string;
  attachments: Attachment[];
  createdAt: number;
}

export interface Recipe extends RecordContent {
  id: string;
  title: string;
  notes: string;
  ingredients: string[];
  category: string;
  favorite?: boolean;
  coverId?: string;
  date: string;
  createdAt: number;
  attachmentName?: string;
  hasFile?: boolean;
  cookingRecords?: CookingRecord[];
  deletedAt?: number;
}

export interface Warranty {
  purchasedOn?: string;
  price?: string;
  model?: string;
  serial?: string;
  servicePhone?: string;
  seller?: string;
}

export interface DocumentItem extends RecordContent {
  id: string;
  title: string;
  description: string;
  category: string;
  important: boolean;
  pinned?: boolean;
  masked?: boolean;
  warranty?: Warranty;
  date: string;
  expiryDate?: string;
  ocrText?: string;
  createdAt: number;
  attachmentName?: string;
  hasFile?: boolean;
  isImage?: boolean;
  deletedAt?: number;
}

export type TaskPriority = '普通' | '重要' | '紧急';
export type TaskRepeat = '不重复' | '每天' | '每周' | '每月' | '自定义';
export type TaskRepeatUnit = '天' | '周' | '月';
export type TaskOverduePolicy = '按原计划顺延' | '从完成日期顺延';

export interface RelatedRecordRef {
  kind: 'recipe' | 'document';
  id: string;
}

export interface TaskItem {
  id: string;
  title: string;
  notes: string;
  category: string;
  tags?: string[];
  dueDate?: string;
  priority: TaskPriority;
  repeat?: TaskRepeat;
  repeatInterval?: number;
  repeatUnit?: TaskRepeatUnit;
  repeatWeekdays?: number[];
  repeatMonthDay?: number;
  repeatEndDate?: string;
  repeatAnchorDate?: string;
  overduePolicy?: TaskOverduePolicy;
  completed: boolean;
  createdAt: number;
  completedAt?: number;
  skipped?: boolean;
  generatedFromTaskId?: string;
  relatedRecord?: RelatedRecordRef;
  deletedAt?: number;
}

export type Mood = '开心' | '平静' | '低落' | '焦虑' | '生气';

export interface NoteEntry {
  id: string;
  title: string;
  content: string;
  mood: Mood;
  entryDate?: string;
  place?: string;
  weather?: string;
  tags?: string[];
  favorite?: boolean;
  audio?: Attachment & { seconds?: number };
  photos?: Attachment[];
  createdAt: number;
  updatedAt?: number;
  deletedAt?: number;
}

export type TrashEntry =
  | { kind: 'recipe'; item: Recipe & { deletedAt: number } }
  | { kind: 'document'; item: DocumentItem & { deletedAt: number } }
  | { kind: 'task'; item: TaskItem & { deletedAt: number } }
  | { kind: 'note'; item: NoteEntry & { deletedAt: number } };

export interface AppData {
  recipes: Recipe[];
  documents: DocumentItem[];
  tasks: TaskItem[];
  notes: NoteEntry[];
}
