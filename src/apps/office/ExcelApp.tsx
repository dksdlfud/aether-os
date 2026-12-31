import { ko } from '@betteroffice/xlsx-i18n/ko';
import { type XlsxAsyncEditorApi, XlsxEditor } from '@betteroffice/xlsx-react';
import { useCallback, useMemo, useRef } from 'react';
import { getCachedBetterOfficeFonts } from '../../os/fonts/fontManager';
import { useVfsStore } from '../../os/store/useVfsStore';
import type { WindowInstance } from '../../os/types';
import { isXlsxNode } from '../../os/vfs/pathUtils';
import { OfficeShell } from './OfficeShell';
import { createBlankXlsx } from './ooxmlTemplates';

function formatSaveState(state: string): string | null {
  switch (state) {
    case 'dirty':
      return '수정됨 (저장 대기)';
    case 'saving':
      return '자동 저장 중...';
    case 'saved':
      return '저장됨';
    case 'error':
      return '자동 저장 실패';
    default:
      return null;
  }
}

export default function ExcelApp({ win }: { win: WindowInstance }) {
  const apiRef = useRef<XlsxAsyncEditorApi | null>(null);
  const fontsVersion = useVfsStore((s) => s.fontsVersion);
  const { fonts, fontFamilies } = useMemo(
    () => getCachedBetterOfficeFonts(fontsVersion, useVfsStore.getState().nodes),
    [fontsVersion]
  );

  const requestSave = useCallback(async () => {
    const api = apiRef.current;
    if (!api) return null;
    return api.save();
  }, []);

  return (
    <OfficeShell
      win={win}
      format="xlsx"
      appLabel="엑셀 (XLSX)"
      defaultStem="새 통합 문서"
      accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      accentColor="#15803d"
      matchesNode={isXlsxNode}
      createBlank={createBlankXlsx}
      requestSave={requestSave}
    >
      {({ docKey, bytes, fileName, currentPath, onSaveBytes, onSaveStateText, onReady, onError }) => (
        <XlsxEditor
          key={docKey}
          file={bytes}
          fileName={fileName}
          fonts={fonts.length > 0 ? fonts : undefined}
          fontFamilies={fontFamilies}
          downloadOnSave={false}
          autosave={Boolean(currentPath)}
          i18n={ko}
          style={{ width: '100%', height: '100%' }}
          onReady={(api) => {
            apiRef.current = api as XlsxAsyncEditorApi;
            onReady();
          }}
          onSave={(savedBytes) => {
            void onSaveBytes(savedBytes);
          }}
          onSaveState={(state) => {
            onSaveStateText(formatSaveState(state));
          }}
          onError={(err) => {
            onError(err instanceof Error ? err.message : String(err));
          }}
        />
      )}
    </OfficeShell>
  );
}
