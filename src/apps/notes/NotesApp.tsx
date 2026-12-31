import { CheckSquare, FileDown, Plus, Square, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { listInstalledFonts } from '../../os/fonts/fontManager';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import type { StickyNoteItem } from '../../os/types';

const TONE_PALETTE: Record<StickyNoteItem['tone'], { label: string; dot: string }> = {
  sand: { label: '웜 샌드', dot: '#f59e0b' },
  sky: { label: '스카이 블루', dot: '#0ea5e9' },
  mint: { label: '민트 그린', dot: '#10b981' },
  rose: { label: '코랄 로즈', dot: '#f43f5e' },
};

export function NotesApp() {
  const notes = useSystemStore((s) => s.notes);
  const addNote = useSystemStore((s) => s.addNote);
  const updateNote = useSystemStore((s) => s.updateNote);
  const deleteNote = useSystemStore((s) => s.deleteNote);
  const notify = useSystemStore((s) => s.notify);

  const fontsVersion = useVfsStore((s) => s.fontsVersion);
  const createFile = useVfsStore((s) => s.createFile);

  const [activeId, setActiveId] = useState<string>(notes[0]?.id ?? '');
  const [newTodoText, setNewTodoText] = useState('');
  const [noteFont, setNoteFont] = useState('');

  const installedFonts = useMemo(() => {
    void fontsVersion;
    return listInstalledFonts(useVfsStore.getState().nodes);
  }, [fontsVersion]);
  const currentNote = notes.find((n) => n.id === activeId) ?? notes[0] ?? null;

  const handleExportToVfs = async () => {
    if (!currentNote) return;
    const todoLines = currentNote.todos
      .map((t) => `- [${t.done ? 'x' : ' '}] ${t.text}`)
      .join('\n');
    const mdBody = `# ${currentNote.title}\n\n${currentNote.content}\n\n${
      todoLines ? `## 체크리스트\n\n${todoLines}\n` : ''
    }`;
    const safeName = `${currentNote.title.replace(/[\\/]/g, '-') || '노트'}.md`;
    const saved = await createFile('/Documents', safeName, mdBody);
    notify('마크다운 내보내기 완료', `'${saved.path}'에 저장되었습니다.`, 'success');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div className="app-toolbar">
        <button
          type="button"
          className="os-btn os-btn-primary"
          onClick={() => {
            const id = addNote();
            setActiveId(id);
          }}
        >
          <Plus size={14} />
          <span>새 메모</span>
        </button>

        {currentNote && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {installedFonts.length > 0 && (
              <select
                className="os-input"
                aria-label="노트 서체 선택"
                style={{ height: 28, fontSize: 11.5, padding: '0 8px' }}
                value={noteFont}
                onChange={(e) => setNoteFont(e.target.value)}
              >
                <option value="">기본 서체</option>
                {installedFonts.map((f) => (
                  <option key={f.path} value={f.family}>
                    {f.family}
                  </option>
                ))}
              </select>
            )}
            {(Object.keys(TONE_PALETTE) as StickyNoteItem['tone'][]).map((tone) => (
              <button
                key={tone}
                type="button"
                title={TONE_PALETTE[tone].label}
                onClick={() => updateNote(currentNote.id, { tone })}
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: '50%',
                  border:
                    currentNote.tone === tone
                      ? '2px solid var(--text-primary)'
                      : '1px solid rgba(255,255,255,0.2)',
                  background: TONE_PALETTE[tone].dot,
                  cursor: 'pointer',
                }}
              />
            ))}
            <button
              type="button"
              className="os-btn"
              onClick={() => void handleExportToVfs()}
              title="문서 폴더(/Documents)로 마크다운 저장"
            >
              <FileDown size={13.5} />
              <span>VFS로 저장</span>
            </button>
            <button
              type="button"
              className="os-btn os-btn-danger"
              onClick={() => {
                deleteNote(currentNote.id);
              }}
            >
              <Trash2 size={13.5} />
            </button>
          </div>
        )}
      </div>

      <div className="app-split">
        <aside className="app-sidebar" style={{ width: 196, minWidth: 175 }}>
          <div className="sidebar-section-label">내 노트 ({notes.length})</div>
          {notes.map((n) => (
            <button
              key={n.id}
              type="button"
              className={`sidebar-nav-btn ${currentNote?.id === n.id ? 'is-active' : ''}`}
              onClick={() => setActiveId(n.id)}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: TONE_PALETTE[n.tone].dot,
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {n.title || '제목 없음'}
              </span>
            </button>
          ))}
        </aside>

        {currentNote ? (
          <div
            style={{
              flex: 1,
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              overflowY: 'auto',
            }}
          >
            <input
              value={currentNote.title}
              onChange={(e) => updateNote(currentNote.id, { title: e.target.value })}
              placeholder="노트 제목"
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--text-primary)',
                fontSize: 20,
                fontWeight: 700,
                outline: 'none',
              }}
            />

            <textarea
              value={currentNote.content}
              onChange={(e) => updateNote(currentNote.id, { content: e.target.value })}
              placeholder="자유롭게 메모를 작성하세요..."
              style={{
                minHeight: 120,
                resize: 'vertical',
                padding: 12,
                borderRadius: 10,
                border: '1px solid var(--border-subtle)',
                background: 'var(--surface-input)',
                color: 'var(--text-primary)',
                fontFamily: noteFont ? `"${noteFont}", var(--font-sans)` : 'var(--font-sans)',
                fontSize: 13.5,
                lineHeight: 1.6,
                outline: 'none',
              }}
            />

            {/* Checklist Section */}
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: 'var(--surface-panel)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 700 }}>할 일 체크리스트</div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newTodoText.trim()) return;
                  updateNote(currentNote.id, {
                    todos: [
                      ...currentNote.todos,
                      { id: `td-${Date.now()}`, text: newTodoText.trim(), done: false },
                    ],
                  });
                  setNewTodoText('');
                }}
                style={{ display: 'flex', gap: 6 }}
              >
                <input
                  className="os-input"
                  style={{ flex: 1 }}
                  placeholder="새 할 일 입력 후 Enter..."
                  value={newTodoText}
                  onChange={(e) => setNewTodoText(e.target.value)}
                />
                <button type="submit" className="os-btn os-btn-primary">
                  추가
                </button>
              </form>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 4 }}>
                {currentNote.todos.map((todo) => (
                  <div
                    key={todo.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 8px',
                      borderRadius: 7,
                      background: 'var(--surface-input)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        updateNote(currentNote.id, {
                          todos: currentNote.todos.map((t) =>
                            t.id === todo.id ? { ...t, done: !t.done } : t
                          ),
                        })
                      }
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontSize: 13,
                      }}
                    >
                      {todo.done ? (
                        <CheckSquare size={15} color="var(--accent)" />
                      ) : (
                        <Square size={15} opacity={0.55} />
                      )}
                      <span
                        style={{
                          textDecoration: todo.done ? 'line-through' : 'none',
                          opacity: todo.done ? 0.55 : 1,
                        }}
                      >
                        {todo.text}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        updateNote(currentNote.id, {
                          todos: currentNote.todos.filter((t) => t.id !== todo.id),
                        })
                      }
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              fontSize: 13,
            }}
          >
            상단의 [새 메모] 버튼을 눌러 노트를 추가하세요.
          </div>
        )}
      </div>
    </div>
  );
}
