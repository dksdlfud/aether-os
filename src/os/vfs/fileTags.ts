import type { FileTagId } from '../types';

export interface FileTagMeta {
  id: FileTagId;
  label: string;
  color: string;
}

export const FILE_TAGS: readonly FileTagMeta[] = [
  { id: 'important', label: '중요', color: '#ff453a' },
  { id: 'work', label: '업무', color: '#0a84ff' },
  { id: 'personal', label: '개인', color: '#30d158' },
  { id: 'idea', label: '아이디어', color: '#ffd60a' },
] as const;

export const FILE_TAG_MAP: Record<FileTagId, FileTagMeta> = {
  important: FILE_TAGS[0],
  work: FILE_TAGS[1],
  personal: FILE_TAGS[2],
  idea: FILE_TAGS[3],
};
