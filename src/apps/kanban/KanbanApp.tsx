import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  FileDown,
  Plus,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import React, { useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import type { KanbanColumnId, KanbanPriority } from '../../os/types';

const COLUMNS: { id: KanbanColumnId; label: string; dotColor: string }[] = [
  { id: 'todo', label: '할 일', dotColor: '#38bdf8' },
  { id: 'in_progress', label: '진행 중', dotColor: '#f59e0b' },
  { id: 'review', label: '검토 / 대기', dotColor: '#14b8a6' },
  { id: 'done', label: '완료', dotColor: '#34d399' },
];

const PRIORITY_STYLE: Record<KanbanPriority, { label: string; bg: string; fg: string }> = {
  high: { label: '높음', bg: 'rgba(244, 63, 94, 0.16)', fg: '#fb7185' },
  medium: { label: '보통', bg: 'rgba(245, 158, 11, 0.16)', fg: '#fbbf24' },
  low: { label: '낮음', bg: 'rgba(16, 185, 129, 0.16)', fg: '#34d399' },
};

export function KanbanApp() {
  const cards = useSystemStore((s) => s.kanbanCards);
  const addKanbanCard = useSystemStore((s) => s.addKanbanCard);
  const moveKanbanCard = useSystemStore((s) => s.moveKanbanCard);
  const deleteKanbanCard = useSystemStore((s) => s.deleteKanbanCard);
  const notify = useSystemStore((s) => s.notify);
  const writeFile = useVfsStore((s) => s.writeFile);

  const [filter, setFilter] = useState('');
  const [addingCol, setAddingCol] = useState<KanbanColumnId | null>(null);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [tag, setTag] = useState('작업');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<KanbanPriority>('medium');
  const [dragOverCol, setDragOverCol] = useState<KanbanColumnId | null>(null);

  const filteredCards = cards.filter((c) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q) ||
      c.tag.toLowerCase().includes(q)
    );
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingCol || !title.trim()) return;
    addKanbanCard({
      column: addingCol,
      title: title.trim(),
      description: desc.trim(),
      priority,
      tag: tag.trim() || '일반',
      dueDate: dueDate.trim() || undefined,
    });
    setTitle('');
    setDesc('');
    setDueDate('');
    setAddingCol(null);
  };

  const exportBoardToMarkdown = async () => {
    const lines: string[] = ['# AetherOS 칸반 프로젝트 보드\n'];
    for (const col of COLUMNS) {
      lines.push(`## ${col.label}`);
      const colCards = cards.filter((c) => c.column === col.id);
      if (colCards.length === 0) {
        lines.push('- _(항목 없음)_');
      } else {
        for (const c of colCards) {
          const mark = col.id === 'done' ? 'x' : ' ';
          lines.push(
            `- [${mark}] **[${PRIORITY_STYLE[c.priority].label}] ${c.title}** (${c.tag})${
              c.dueDate ? ` — 기한: ${c.dueDate}` : ''
            }`
          );
          if (c.description) lines.push(`  - ${c.description}`);
        }
      }
      lines.push('');
    }
    await writeFile('/Documents/칸반-보드.md', lines.join('\n'), 'text/markdown');
    notify('마크다운 저장 완료', "'/Documents/칸반-보드.md'에 보드가 저장되었습니다.", 'success');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div className="app-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="os-btn os-btn-primary"
            onClick={() => setAddingCol('todo')}
          >
            <Plus size={14} />
            <span>새 작업 카드</span>
          </button>
          <button
            type="button"
            className="os-btn"
            onClick={() => void exportBoardToMarkdown()}
          >
            <FileDown size={13.5} />
            <span>VFS 마크다운 저장</span>
          </button>
        </div>

        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Search
            size={13}
            style={{ position: 'absolute', left: 9, opacity: 0.5, pointerEvents: 'none' }}
          />
          <input
            className="os-input"
            placeholder="카드·태그 검색..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            style={{ width: 175, paddingLeft: 28 }}
          />
        </div>
      </div>

      {/* Add Card Inline Bar */}
      {addingCol && (
        <form
          onSubmit={handleCreate}
          style={{
            padding: '12px 14px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--surface-panel)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            alignItems: 'center',
          }}
        >
          <select
            className="os-input"
            value={addingCol}
            onChange={(e) => setAddingCol(e.target.value as KanbanColumnId)}
          >
            {COLUMNS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            autoFocus
            className="os-input"
            style={{ flex: '1 1 180px' }}
            placeholder="작업 제목 입력..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <input
            className="os-input"
            style={{ flex: '1 1 180px' }}
            placeholder="세부 설명 (선택)"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />
          <input
            className="os-input"
            style={{ width: 88 }}
            placeholder="태그"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
          />
          <input
            className="os-input"
            style={{ width: 105 }}
            placeholder="기한 (예: 금요일)"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <select
            className="os-input"
            value={priority}
            onChange={(e) => setPriority(e.target.value as KanbanPriority)}
          >
            <option value="high">우선순위: 높음</option>
            <option value="medium">우선순위: 보통</option>
            <option value="low">우선순위: 낮음</option>
          </select>
          <button type="submit" className="os-btn os-btn-primary">
            추가
          </button>
          <button
            type="button"
            className="os-btn"
            onClick={() => setAddingCol(null)}
          >
            취소
          </button>
        </form>
      )}

      {/* 4-Column Board */}
      <div
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(210px, 1fr))',
          gap: 12,
          padding: 14,
          overflowX: 'auto',
          overflowY: 'hidden',
        }}
      >
        {COLUMNS.map((col, colIdx) => {
          const colCards = filteredCards.filter((c) => c.column === col.id);
          const isDropTarget = dragOverCol === col.id;

          return (
            <div
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol(col.id);
              }}
              onDragLeave={() => setDragOverCol(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverCol(null);
                const cardId = e.dataTransfer.getData('text/kanban-card-id');
                if (cardId) moveKanbanCard(cardId, col.id);
              }}
              style={{
                display: 'flex',
                flexDirection: 'column',
                minHeight: 0,
                borderRadius: 12,
                background: isDropTarget ? 'var(--accent-soft)' : 'var(--surface-sidebar)',
                border: isDropTarget
                  ? '1.5px dashed var(--accent)'
                  : '1px solid var(--border-subtle)',
                padding: 10,
                transition: 'background 0.14s ease',
              }}
            >
              {/* Column Header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '2px 4px 10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 13 }}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: col.dotColor,
                    }}
                  />
                  <span>{col.label}</span>
                  <span
                    style={{
                      fontSize: 11,
                      padding: '1px 7px',
                      borderRadius: 99,
                      background: 'var(--surface-panel-active)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {colCards.length}
                  </span>
                </div>
                <button
                  type="button"
                  className="win-tool-btn"
                  title={`${col.label}에 카드 추가`}
                  onClick={() => setAddingCol(col.id)}
                >
                  <Plus size={14} />
                </button>
              </div>

              {/* Cards Stack */}
              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                {colCards.map((card) => {
                  const pStyle = PRIORITY_STYLE[card.priority];
                  return (
                    <div
                      key={card.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/kanban-card-id', card.id);
                      }}
                      style={{
                        padding: 11,
                        borderRadius: 10,
                        background: 'var(--surface-window)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 7,
                        cursor: 'grab',
                        boxShadow: '0 3px 10px rgba(0,0,0,0.12)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 99,
                            background: pStyle.bg,
                            color: pStyle.fg,
                          }}
                        >
                          {pStyle.label}
                        </span>
                        <span
                          style={{
                            fontSize: 11,
                            color: 'var(--text-secondary)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <Tag size={10.5} />
                          {card.tag}
                        </span>
                      </div>

                      <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.38 }}>
                        {card.title}
                      </div>

                      {card.description && (
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.48 }}>
                          {card.description}
                        </div>
                      )}

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginTop: 2,
                          paddingTop: 6,
                          borderTop: '1px solid var(--border-subtle)',
                        }}
                      >
                        <span
                          style={{
                            fontSize: 11,
                            color: 'var(--text-muted)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          {card.dueDate && (
                            <>
                              <Calendar size={11} />
                              {card.dueDate}
                            </>
                          )}
                        </span>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                          {colIdx > 0 && (
                            <button
                              type="button"
                              className="win-tool-btn"
                              style={{ width: 22, height: 22 }}
                              title="이전 단계로 이동"
                              onClick={() => moveKanbanCard(card.id, COLUMNS[colIdx - 1].id)}
                            >
                              <ArrowLeft size={12} />
                            </button>
                          )}
                          {colIdx < COLUMNS.length - 1 && (
                            <button
                              type="button"
                              className="win-tool-btn"
                              style={{ width: 22, height: 22 }}
                              title="다음 단계로 이동"
                              onClick={() => moveKanbanCard(card.id, COLUMNS[colIdx + 1].id)}
                            >
                              <ArrowRight size={12} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="win-tool-btn"
                            style={{ width: 22, height: 22, color: '#fb7185' }}
                            title="카드 삭제"
                            onClick={() => deleteKanbanCard(card.id)}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
