import { ko } from '@betteroffice/docx-i18n/ko';
import { DocxEditor, type DocxEditorRef } from '@betteroffice/docx-react';
import '@betteroffice/docx-react/styles.css';
import { useCallback, useMemo, useRef } from 'react';
import { getCachedBetterOfficeFonts } from '../../os/fonts/fontManager';
import { useVfsStore } from '../../os/store/useVfsStore';
import type { WindowInstance } from '../../os/types';
import { isDocxNode } from '../../os/vfs/pathUtils';
import { OfficeShell } from './OfficeShell';
import { createBlankDocx } from './ooxmlTemplates';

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

export default function WordApp({ win }: { win: WindowInstance }) {
  const editorRef = useRef<DocxEditorRef | null>(null);
  const fontsVersion = useVfsStore((s) => s.fontsVersion);
  const { fonts, fontFamilies } = useMemo(
    () => getCachedBetterOfficeFonts(fontsVersion, useVfsStore.getState().nodes),
    [fontsVersion]
  );

  const requestSave = useCallback(async () => {
    const api = editorRef.current;
    if (!api) return null;
    return api.save();
  }, []);

  return (
    <OfficeShell
      win={win}
      format="docx"
      appLabel="워드 (DOCX)"
      defaultStem="새 문서"
      accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      accentColor="#1d4ed8"
      matchesNode={isDocxNode}
      createBlank={createBlankDocx}
      requestSave={requestSave}
    >
      {({ docKey, bytes, fileName, currentPath, onSaveBytes, onSaveStateText, onReady, onError }) => (
        <div className="oox-root" style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
          <DocxEditor
            key={docKey}
            ref={editorRef}
            documentBuffer={bytes}
            fileName={fileName}
            author="AetherOS User"
            fonts={fonts.length > 0 ? fonts : undefined}
            fontFamilies={fontFamilies}
            showToolbar={true}
            showRuler={true}
            showZoomControl={true}
            downloadOnSave={false}
            autosave={Boolean(currentPath)}
            i18n={ko}
            onReady={() => {
              onReady();
            }}
            onSave={(buffer) => {
              void onSaveBytes(buffer);
            }}
            onSaveState={(state) => {
              onSaveStateText(formatSaveState(state));
            }}
            onError={(err) => {
              onError(err instanceof Error ? err.message : String(err));
            }}
          />
        </div>
      )}
    </OfficeShell>
  );
}
