import FullCalendar, {
  type DateSelectInfo,
  type EventClickInfo,
  type EventDropInfo,
  type EventResizeDoneInfo,
} from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import koLocale from '@fullcalendar/react/locales/ko';
import '@fullcalendar/react/skeleton.css';
import classicTheme from '@fullcalendar/react/themes/classic';
import '@fullcalendar/react/themes/classic/palette.css';
import '@fullcalendar/react/themes/classic/theme.css';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import { Plus, Trash2, X } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';

const CALENDAR_VFS_PATH = '/Documents/aether-calendar.json';

interface CalendarEventItem {
  id: string;
  title: string;
  start: string;
  end?: string;
  allDay?: boolean;
  color: string;
  memo?: string;
}

const EVENT_COLORS = [
  { label: '블루', value: '#2563eb' },
  { label: '에메랄드', value: '#059669' },
  { label: '앰버', value: '#d97706' },
  { label: '로즈', value: '#e11d48' },
  { label: '슬레이트', value: '#475569' },
];

export default function CalendarApp() {
  const theme = useSystemStore((s) => s.theme);
  const notify = useSystemStore((s) => s.notify);
  const calendarNode = useVfsStore((s) => s.nodes[CALENDAR_VFS_PATH]);
  const writeFile = useVfsStore((s) => s.writeFile);

  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const hydratedRef = useRef(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [allDay, setAllDay] = useState(true);
  const [color, setColor] = useState(EVENT_COLORS[0].value);
  const [memo, setMemo] = useState('');

  // Load from VFS (including after Google Drive sync)
  useEffect(() => {
    if (calendarNode?.content) {
      try {
        const parsed = JSON.parse(calendarNode.content) as CalendarEventItem[];
        if (Array.isArray(parsed)) {
          setEvents(parsed);
          hydratedRef.current = true;
          return;
        }
      } catch {
        // Ignore malformed JSON
      }
    }
    hydratedRef.current = true;
  }, [calendarNode]);

  const persistEvents = useCallback(
    async (next: CalendarEventItem[]) => {
      setEvents(next);
      try {
        await writeFile(CALENDAR_VFS_PATH, JSON.stringify(next, null, 2), 'application/json');
      } catch (err) {
        notify('일정 저장 실패', err instanceof Error ? err.message : 'VFS 저장 오류', 'warning');
      }
    },
    [notify, writeFile]
  );

  const openNewModal = useCallback((defaultStart?: string, defaultEnd?: string, isAllDay = true) => {
    const today = new Date().toISOString().slice(0, 10);
    setEditingId(null);
    setTitle('');
    setStart((defaultStart ?? today).slice(0, isAllDay ? 10 : 16));
    setEnd(defaultEnd ? defaultEnd.slice(0, isAllDay ? 10 : 16) : '');
    setAllDay(isAllDay);
    setColor(EVENT_COLORS[0].value);
    setMemo('');
    setModalOpen(true);
  }, []);

  const handleDateSelect = useCallback(
    (arg: DateSelectInfo) => {
      openNewModal(arg.startStr, arg.endStr, arg.allDay);
    },
    [openNewModal]
  );

  const handleEventClick = useCallback(
    (arg: EventClickInfo) => {
      const found = events.find((e) => e.id === arg.event.id);
      if (!found) return;
      setEditingId(found.id);
      setTitle(found.title);
      setStart(found.start.slice(0, found.allDay ? 10 : 16));
      setEnd(found.end ? found.end.slice(0, found.allDay ? 10 : 16) : '');
      setAllDay(Boolean(found.allDay));
      setColor(found.color || EVENT_COLORS[0].value);
      setMemo(found.memo || '');
      setModalOpen(true);
    },
    [events]
  );

  const handleEventDropOrResize = useCallback(
    (arg: EventDropInfo | EventResizeDoneInfo) => {
      const next = events.map((ev) =>
        ev.id === arg.event.id
          ? {
              ...ev,
              start: arg.event.startStr,
              end: arg.event.endStr || undefined,
              allDay: arg.event.allDay,
            }
          : ev
      );
      void persistEvents(next);
    },
    [events, persistEvents]
  );

  const handleSaveEvent = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = title.trim();
      if (!trimmed || !start) return;
      const item: CalendarEventItem = {
        id: editingId ?? `ev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: trimmed,
        start,
        end: end || undefined,
        allDay,
        color,
        memo: memo.trim() || undefined,
      };
      const next = editingId
        ? events.map((ev) => (ev.id === editingId ? item : ev))
        : [...events, item];
      void persistEvents(next);
      setModalOpen(false);
    },
    [allDay, color, editingId, end, events, memo, persistEvents, start, title]
  );

  const handleDeleteEvent = useCallback(() => {
    if (!editingId) return;
    const next = events.filter((ev) => ev.id !== editingId);
    void persistEvents(next);
    setModalOpen(false);
  }, [editingId, events, persistEvents]);

  return (
    <div
      className="aether-calendar"
      data-theme={theme}
      data-color-scheme={theme}
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        background: 'var(--surface-window)',
        color: 'var(--text-primary)',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 12px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--surface-titlebar)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="os-btn os-btn-primary"
            style={{ height: 26, fontSize: 11.5 }}
            onClick={() => openNewModal()}
          >
            <Plus size={13} />
            <span>새 일정</span>
          </button>
          <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
            총 {events.length}개 · 날짜를 드래그해 바로 추가
          </span>
        </div>
        <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
          {CALENDAR_VFS_PATH} (Drive 자동 동기화)
        </span>
      </div>

      <div style={{ flex: 1, minHeight: 0, padding: 12, overflow: 'hidden' }}>
        <FullCalendar
          plugins={[classicTheme, dayGridPlugin, timeGridPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          locale={koLocale}
          height="100%"
          headerToolbar={{
            left: 'prev,next today',
            center: 'title',
            right: 'dayGridMonth,timeGridWeek,timeGridDay',
          }}
          selectable={true}
          editable={true}
          dayMaxEvents={true}
          events={events.map((ev) => ({
            id: ev.id,
            title: ev.title,
            start: ev.start,
            end: ev.end,
            allDay: ev.allDay,
            backgroundColor: ev.color,
            borderColor: ev.color,
          }))}
          select={handleDateSelect}
          eventClick={handleEventClick}
          eventDrop={handleEventDropOrResize}
          eventResize={handleEventDropOrResize}
        />
      </div>

      {modalOpen && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 30,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSaveEvent}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 340,
              maxWidth: '100%',
              background: 'var(--surface-panel)',
              border: '1px solid var(--border-strong)',
              borderRadius: 12,
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: 13.5 }}>{editingId ? '일정 수정' : '새 일정 추가'}</strong>
              <button
                type="button"
                className="os-btn"
                style={{ width: 24, height: 24, padding: 0, justifyContent: 'center' }}
                onClick={() => setModalOpen(false)}
              >
                <X size={13} />
              </button>
            </div>

            <input
              className="os-input"
              placeholder="일정 제목"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              required
            />

            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setAllDay(checked);
                  if (checked) {
                    setStart(start.slice(0, 10));
                    setEnd(end ? end.slice(0, 10) : '');
                  } else {
                    setStart(start.length === 10 ? `${start}T09:00` : start);
                    setEnd(end && end.length === 10 ? `${end}T10:00` : '');
                  }
                }}
              />
              종일 일정
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                시작
                <input
                  className="os-input"
                  type={allDay ? 'date' : 'datetime-local'}
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  required
                />
              </label>
              <label style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                종료 (선택)
                <input
                  className="os-input"
                  type={allDay ? 'date' : 'datetime-local'}
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>색상</span>
              {EVENT_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onClick={() => setColor(c.value)}
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    background: c.value,
                    border: color === c.value ? '2px solid var(--text-primary)' : '2px solid transparent',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </div>

            <textarea
              className="os-input"
              placeholder="메모 (선택)"
              rows={2}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              style={{ resize: 'vertical', fontFamily: 'inherit', fontSize: 12 }}
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
              {editingId ? (
                <button
                  type="button"
                  className="os-btn"
                  style={{ color: '#f43f5e' }}
                  onClick={handleDeleteEvent}
                >
                  <Trash2 size={13} />
                  <span>삭제</span>
                </button>
              ) : (
                <span />
              )}
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="os-btn" onClick={() => setModalOpen(false)}>
                  취소
                </button>
                <button type="submit" className="os-btn os-btn-primary">
                  저장
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
