import {
  CheckSquare,
  Clock,
  GripHorizontal,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Timer,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { playUiClick } from '../../os/vfs/audioSynth';

function DraggableWidgetCard({
  title,
  icon,
  pos,
  defaultRightOffset = 20,
  defaultY = 54,
  width = 256,
  onMoveEnd,
  onClose,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  pos: { x: number; y: number };
  defaultRightOffset?: number;
  defaultY?: number;
  width?: number;
  onMoveEnd: (nextPos: { x: number; y: number }) => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const resolvedX =
    pos.x < 0
      ? Math.max(16, (typeof window !== 'undefined' ? window.innerWidth : 1280) - width - defaultRightOffset)
      : Math.min(pos.x, Math.max(16, (typeof window !== 'undefined' ? window.innerWidth : 1280) - width - 12));
  const resolvedY = Math.max(44, pos.y || defaultY);

  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);

  const handleHeaderMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = resolvedX;
    const origY = resolvedY;
    let latest = { x: origX, y: origY };

    const onMove = (ev: MouseEvent) => {
      const nx = Math.max(10, Math.min(window.innerWidth - width - 10, origX + (ev.clientX - startX)));
      const ny = Math.max(42, Math.min(window.innerHeight - 120, origY + (ev.clientY - startY)));
      latest = { x: nx, y: ny };
      setDragPos(latest);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setDragPos(null);
      onMoveEnd(latest);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const activeX = dragPos ? dragPos.x : resolvedX;
  const activeY = dragPos ? dragPos.y : resolvedY;

  return (
    <div
      className="os-glass"
      onMouseDown={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        left: activeX,
        top: activeY,
        width,
        borderRadius: 16,
        padding: '11px 13px 13px',
        zIndex: 8,
        boxShadow: '0 14px 34px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(255,255,255,0.12)',
        color: 'var(--text-primary)',
      }}
    >
      <div
        onMouseDown={handleHeaderMouseDown}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 8,
          cursor: 'grab',
          fontSize: 11.5,
          fontWeight: 600,
          color: 'var(--text-secondary)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {icon}
          <span>{title}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <GripHorizontal size={13} style={{ opacity: 0.45 }} />
          <button
            type="button"
            className="win-tool-btn"
            style={{ width: 20, height: 20 }}
            onClick={onClose}
            title="위젯 숨기기"
          >
            <X size={12} />
          </button>
        </div>
      </div>
      {children}
    </div>
  );
}

export function DesktopWidgets() {
  const widgets = useSystemStore((s) => s.widgets);
  const updateWidgets = useSystemStore((s) => s.updateWidgets);
  const notes = useSystemStore((s) => s.notes);
  const updateNote = useSystemStore((s) => s.updateNote);
  const addNote = useSystemStore((s) => s.addNote);
  const notify = useSystemStore((s) => s.notify);
  const soundEnabled = useSystemStore((s) => s.soundEnabled);

  // Clock state
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // Pomodoro state
  const [pomoMode, setPomoMode] = useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);

  useEffect(() => {
    if (!pomoRunning) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setPomoRunning(false);
          playUiClick(soundEnabled, 'open');
          if (pomoMode === 'focus') {
            notify('뽀모도로 집중 완료!', '25분 집중 세션이 끝났습니다. 5분간 휴식하세요.', 'success');
            setPomoMode('break');
            return 5 * 60;
          } else {
            notify('휴식 종료!', '다시 집중 세션을 시작할 준비가 되었습니다.', 'info');
            setPomoMode('focus');
            return 25 * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [pomoRunning, pomoMode, notify, soundEnabled]);

  const [quickTodo, setQuickTodo] = useState('');
  const primaryNote = notes[0];

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const totalSec = pomoMode === 'focus' ? 25 * 60 : 5 * 60;
  const progressPct = Math.round(((totalSec - secondsLeft) / totalSec) * 100);

  return (
    <>
      {widgets.showClock && (
        <DraggableWidgetCard
          title="시스템 시계"
          icon={<Clock size={13} color="var(--accent)" />}
          pos={widgets.clockPos}
          defaultY={54}
          onMoveEnd={(clockPos) => updateWidgets({ clockPos })}
          onClose={() => updateWidgets({ showClock: false })}
        >
          <div
            style={{
              fontSize: 34,
              fontWeight: 700,
              letterSpacing: '-0.04em',
              fontFamily: 'var(--font-mono)',
              lineHeight: 1.08,
            }}
          >
            {now.toLocaleTimeString('ko-KR', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: false,
            })}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 6 }}>
            {now.toLocaleDateString('ko-KR', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
              weekday: 'long',
            })}
          </div>
        </DraggableWidgetCard>
      )}

      {widgets.showPomodoro && (
        <DraggableWidgetCard
          title="뽀모도로 집중 타이머"
          icon={<Timer size={13} color="#34d399" />}
          pos={widgets.pomodoroPos}
          defaultY={190}
          onMoveEnd={(pomodoroPos) => updateWidgets({ pomodoroPos })}
          onClose={() => updateWidgets({ showPomodoro: false })}
        >
          <div style={{ display: 'flex', gap: 5, marginBottom: 10 }}>
            <button
              type="button"
              className={`os-btn ${pomoMode === 'focus' ? 'os-btn-primary' : ''}`}
              style={{ flex: 1, height: 26, fontSize: 11.5 }}
              onClick={() => {
                setPomoRunning(false);
                setPomoMode('focus');
                setSecondsLeft(25 * 60);
              }}
            >
              집중 25분
            </button>
            <button
              type="button"
              className={`os-btn ${pomoMode === 'break' ? 'os-btn-primary' : ''}`}
              style={{ flex: 1, height: 26, fontSize: 11.5 }}
              onClick={() => {
                setPomoRunning(false);
                setPomoMode('break');
                setSecondsLeft(5 * 60);
              }}
            >
              휴식 5분
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 8,
            }}
          >
            <span
              style={{
                fontSize: 30,
                fontWeight: 700,
                fontFamily: 'var(--font-mono)',
                letterSpacing: '-0.03em',
              }}
            >
              {mm}:{ss}
            </span>
            <div style={{ display: 'flex', gap: 5 }}>
              <button
                type="button"
                className="os-btn os-btn-primary"
                style={{ height: 30, padding: '0 10px' }}
                onClick={() => setPomoRunning((r) => !r)}
              >
                {pomoRunning ? <Pause size={13} /> : <Play size={13} />}
                <span>{pomoRunning ? '일시정지' : '시작'}</span>
              </button>
              <button
                type="button"
                className="os-btn"
                style={{ height: 30, padding: '0 8px' }}
                title="초기화"
                onClick={() => {
                  setPomoRunning(false);
                  setSecondsLeft(pomoMode === 'focus' ? 25 * 60 : 5 * 60);
                }}
              >
                <RotateCcw size={13} />
              </button>
            </div>
          </div>

          <div
            style={{
              height: 5,
              borderRadius: 99,
              background: 'var(--surface-panel-active)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${progressPct}%`,
                height: '100%',
                background: pomoMode === 'focus' ? 'var(--accent)' : '#34d399',
                transition: 'width 0.4s ease',
              }}
            />
          </div>
        </DraggableWidgetCard>
      )}

      {widgets.showTodo && (
        <DraggableWidgetCard
          title="오늘의 빠른 할 일"
          icon={<CheckSquare size={13} color="#fbbf24" />}
          pos={widgets.todoPos}
          defaultY={365}
          onMoveEnd={(todoPos) => updateWidgets({ todoPos })}
          onClose={() => updateWidgets({ showTodo: false })}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!quickTodo.trim()) return;
              if (!primaryNote) {
                const id = addNote();
                updateNote(id, {
                  title: '오늘의 할 일',
                  todos: [{ id: `td-${Date.now()}`, text: quickTodo.trim(), done: false }],
                });
              } else {
                updateNote(primaryNote.id, {
                  todos: [
                    ...primaryNote.todos,
                    { id: `td-${Date.now()}`, text: quickTodo.trim(), done: false },
                  ],
                });
              }
              setQuickTodo('');
            }}
            style={{ display: 'flex', gap: 5, marginBottom: 8 }}
          >
            <input
              className="os-input"
              style={{ flex: 1, height: 27, fontSize: 12 }}
              placeholder="할 일 빠른 추가..."
              value={quickTodo}
              onChange={(e) => setQuickTodo(e.target.value)}
            />
            <button type="submit" className="os-btn os-btn-primary" style={{ height: 27, padding: '0 8px' }}>
              <Plus size={13} />
            </button>
          </form>

          <div style={{ maxHeight: 145, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {!primaryNote || primaryNote.todos.length === 0 ? (
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '8px 0', textAlign: 'center' }}>
                등록된 할 일이 없습니다
              </div>
            ) : (
              primaryNote.todos.slice(0, 6).map((todo) => (
                <button
                  key={todo.id}
                  type="button"
                  onClick={() =>
                    updateNote(primaryNote.id, {
                      todos: primaryNote.todos.map((t) =>
                        t.id === todo.id ? { ...t, done: !t.done } : t
                      ),
                    })
                  }
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '5px 6px',
                    borderRadius: 6,
                    border: 'none',
                    background: 'var(--surface-panel)',
                    color: 'var(--text-primary)',
                    fontSize: 12,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  {todo.done ? (
                    <CheckSquare size={13.5} color="var(--accent)" />
                  ) : (
                    <Square size={13.5} style={{ opacity: 0.5 }} />
                  )}
                  <span
                    style={{
                      textDecoration: todo.done ? 'line-through' : 'none',
                      opacity: todo.done ? 0.55 : 1,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {todo.text}
                  </span>
                </button>
              ))
            )}
          </div>
        </DraggableWidgetCard>
      )}
    </>
  );
}
