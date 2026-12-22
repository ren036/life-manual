import type { RelatedRecordRef } from './types';

export function relatedRecordKey(reference: RelatedRecordRef): string {
  return `${reference.kind}:${reference.id}`;
}
