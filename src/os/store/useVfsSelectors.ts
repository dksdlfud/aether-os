import { useShallow } from 'zustand/react/shallow';
import type { VfsNode } from '../types';
import { useVfsStore } from './useVfsStore';

const defaultUpdatedDesc = (a: VfsNode, b: VfsNode) => b.updatedAt - a.updatedAt;

/**
 * Granular VFS file list subscription backed by Zustand `useShallow`.
 * Because unchanged `VfsNode` objects keep referential identity across VFS writes,
 * the subscribing component ONLY re-renders when a file matching `predicate`
 * is added, removed, renamed, moved, or modified — never on unrelated file writes.
 */
export function useVfsFiles(
  predicate: (node: VfsNode) => boolean,
  sortFn: (a: VfsNode, b: VfsNode) => number = defaultUpdatedDesc
): VfsNode[] {
  return useVfsStore(
    useShallow((state) => {
      const result: VfsNode[] = [];
      for (const node of Object.values(state.nodes)) {
        if (predicate(node)) {
          result.push(node);
        }
      }
      result.sort(sortFn);
      return result;
    })
  );
}
