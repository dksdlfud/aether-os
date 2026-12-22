import {
  CheckSquare,
  GripHorizontal,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Timer,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import { playUiClick } from '../../os/vfs/audioSynth';
import { isImageNode } from '../../os/vfs/pathUtils';

function SonomaCalendarWidget({ now, onClick }: { now: Date; onClick: () => void }) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const today = now.getDate();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <button
      type="button"
      className="sonoma-widget-card sonoma-cal-widget lg-reactive"
      onClick={onClick}
      title="캘린더 열기"
    >
      <div className="sonoma-cal-month">{month + 1}월</div>
      <div className="sonoma-cal-grid sonoma-cal-weekdays">
        {['일', '월', '화', '수', '목', '금', '토'].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="sonoma-cal-grid sonoma-cal-days">
        {cells.map((day, idx) => (
          <span
            key={idx}
            className={day === today ? 'sonoma-cal-today' : undefined}
          >
            {day ?? ''}
          </span>
        ))}
      </div>
    </button>
  );
}

function SonomaAnalogClockWidget({ now }: { now: Date }) {
  const sec = now.getSeconds();
  const min = now.getMinutes() + sec / 60;
  const hour = (now.getHours() % 12) + min / 60;

  const secDeg = sec * 6;
  const minDeg = min * 6;
  const hourDeg = hour * 30;

  return (
    <div className="sonoma-widget-card sonoma-clock-widget lg-reactive" aria-label="아날로그 시계">
      <svg viewBox="0 0 140 140" width="138" height="138" aria-hidden="true">
        <defs>
          <linearGradient id="lg-clock-face" x1="0" y1="0" x2="0" y2="140" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="rgba(255,255,255,0.62)" />
            <stop offset="48%" stopColor="rgba(255,255,255,0.28)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.42)" />
          </linearGradient>
          <linearGradient id="lg-clock-rim" x1="20" y1="8" x2="120" y2="132" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="rgba(255,255,255,0.9)" />
            <stop offset="50%" stopColor="rgba(255,255,255,0.22)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.65)" />
          </linearGradient>
        </defs>
        <circle cx="70" cy="70" r="64" fill="url(#lg-clock-face)" stroke="url(#lg-clock-rim)" strokeWidth="1.6" />
        {/* Optical upper glass specular arc */}
        <path
          d="M 22 46 A 56 56 0 0 1 118 46 A 70 42 0 0 0 22 46 Z"
          fill="rgba(255,255,255,0.26)"
        />
        {/* 60 minute ticks */}
        {Array.from({ length: 60 }, (_, i) => {
          const isHour = i % 5 === 0;
          return (
            <line
              key={i}
              x1="70"
              y1={isHour ? '11' : '12.5'}
              x2="70"
              y2={isHour ? '17' : '15.5'}
              stroke={isHour ? 'rgba(15,23,42,0.88)' : 'rgba(15,23,42,0.38)'}
              strokeWidth={isHour ? '1.8' : '1'}
              transform={`rotate(${i * 6} 70 70)`}
            />
          );
        })}
        {/* Hour numbers 1-12 */}
        {Array.from({ length: 12 }, (_, idx) => {
          const num = idx + 1;
          const angle = ((num * 30 - 90) * Math.PI) / 180;
          const x = 70 + Math.cos(angle) * 44;
          const y = 70 + Math.sin(angle) * 44 + 4.5;
          return (
            <text
              key={num}
              x={x}
              y={y}
              textAnchor="middle"
              fill="#0f172a"
              fontSize="13.5"
              fontWeight="700"
              fontFamily="var(--font-sans)"
            >
              {num}
            </text>
          );
        })}
        {/* Hour hand */}
        <line
          x1="70"
          y1="70"
          x2="70"
          y2="38"
          stroke="#0f172a"
          strokeWidth="4.2"
          strokeLinecap="round"
          transform={`rotate(${hourDeg} 70 70)`}
        />
        {/* Minute hand */}
        <line
          x1="70"
          y1="70"
          x2="70"
          y2="23"
          stroke="#0f172a"
          strokeWidth="3.1"
          strokeLinecap="round"
          transform={`rotate(${minDeg} 70 70)`}
        />
        {/* Luminous orange second hand */}
        <line
          x1="70"
          y1="82"
          x2="70"
          y2="18"
          stroke="#ff6b00"
          strokeWidth="1.6"
          strokeLinecap="round"
          transform={`rotate(${secDeg} 70 70)`}
        />
        <circle cx="70" cy="70" r="3.8" fill="#ff6b00" />
        <circle cx="70" cy="70" r="1.4" fill="#ffffff" />
      </svg>
    </div>
  );
}

function DraggableWidgetCard({
  title,
  icon,
  pos,
  defaultX = 24,
  defaultY = 396,
  width = 256,
  onMoveEnd,
  onClose,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  pos: { x: number; y: number };
  defaultX?: number;
  defaultY?: number;
  width?: number;
  onMoveEnd: (nextPos: { x: number; y: number }) => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const resolvedX =
    pos.x < 0
      ? defaultX
      : Math.min(pos.x, Math.max(16, (typeof window !== 'undefined' ? window.innerWidth : 1280) - width - 12));
  const resolvedY = Math.max(40, pos.y || defaultY);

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
      const nx = Math.max(12, Math.min(window.innerWidth - width - 12, origX + (ev.clientX - startX)));
      const ny = Math.max(36, Math.min(window.innerHeight - 130, origY + (ev.clientY - startY)));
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
        borderRadius: 22,
        padding: '14px 16px 16px',
        zIndex: 8,
        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.24)',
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
  const openApp = useWindowStore((s) => s.openApp);
  const nodes = useVfsStore((s) => s.nodes);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const photoUrl = useMemo(() => {
    const userImg = Object.values(nodes).find(
      (n) =>
        n.type === 'file' &&
        n.path.startsWith('/Pictures/') &&
        !n.name.toLowerCase().includes('alpine') &&
        !n.name.toLowerCase().includes('sample') &&
        isImageNode(n) &&
        n.content
    );
    return userImg?.content || `${import.meta.env.BASE_URL}wallpapers/sonoma-arch.jpg`;
  }, [nodes]);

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
          }
          notify('휴식 종료!', '다시 집중 세션을 시작할 준비가 되었습니다.', 'info');
          setPomoMode('focus');
          return 25 * 60;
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
      {/* macOS Sonoma Top-Left Widget Cluster: Calendar + Analog Clock + Photo */}
      {widgets.showClock && (
        <div
          className="sonoma-widgets-cluster"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="sonoma-widgets-row">
            <SonomaCalendarWidget now={now} onClick={() => openApp('calendar')} />
            <SonomaAnalogClockWidget now={now} />
          </div>
          <button
            type="button"
            className="sonoma-widget-card sonoma-photo-widget lg-reactive"
            onClick={() => openApp('media')}
            title="미디어 스튜디오 열기"
          >
            <img src={photoUrl} alt="추천 사진" draggable={false} />
          </button>
        </div>
      )}

      {widgets.showPomodoro && (
        <DraggableWidgetCard
          title="뽀모도로 집중 타이머"
          icon={<Timer size={13} color="#34d399" />}
          pos={widgets.pomodoroPos}
          defaultX={24}
          defaultY={396}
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
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 30, fontWeight: 700, fontFamily: 'var(--font-mono)', letterSpacing: '-0.03em' }}>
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
          <div style={{ height: 5, borderRadius: 99, background: 'var(--surface-panel-active)', overflow: 'hidden' }}>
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
          title="빠른 할 일"
          icon={<CheckSquare size={13} color="#fbbf24" />}
          pos={widgets.todoPos}
          defaultX={292}
          defaultY={396}
          onMoveEnd={(todoPos) => updateWidgets({ todoPos })}
          onClose={() => updateWidgets({ showTodo: false })}
        >
          <form
            style={{ display: 'flex', gap: 6, marginBottom: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              const text = quickTodo.trim();
              if (!text) return;
              const targetId = primaryNote?.id ?? addNote();
              const current = primaryNote?.todos ?? [];
              updateNote(targetId, {
                todos: [...current, { id: `td-${Date.now()}`, text, done: false }],
              });
              setQuickTodo('');
            }}
          >
            <input
              className="os-input"
              style={{ flex: 1, height: 28, fontSize: 12 }}
              placeholder="할 일 입력..."
              value={quickTodo}
              onChange={(e) => setQuickTodo(e.target.value)}
            />
            <button type="submit" className="os-btn os-btn-primary" style={{ height: 28, padding: '0 8px' }}>
              <Plus size={13} />
            </button>
          </form>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 150, overflowY: 'auto' }}>
            {(primaryNote?.todos ?? []).slice(0, 6).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (!primaryNote) return;
                  updateNote(primaryNote.id, {
                    todos: primaryNote.todos.map((item) =>
                      item.id === t.id ? { ...item, done: !item.done } : item
                    ),
                  });
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  padding: '4px 6px',
                  border: 'none',
                  borderRadius: 6,
                  background: 'transparent',
                  color: t.done ? 'var(--text-muted)' : 'var(--text-primary)',
                  textDecoration: t.done ? 'line-through' : 'none',
                  fontSize: 12,
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                {t.done ? <CheckSquare size={13} color="var(--accent)" /> : <Square size={13} />}
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.text}</span>
              </button>
            ))}
          </div>
        </DraggableWidgetCard>
      )}
    </>
  );
}
