import { createContext } from 'react';
import type { DocumentItem } from '../types';

export const PhotoDocuments = createContext<DocumentItem[]>([]);
