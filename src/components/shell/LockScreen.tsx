import { ArrowRight, LockOpen, User } from 'lucide-react';
import { useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';

export function LockScreen() {
  const isLocked = useSystemStore((s) => s.isLocked);
  const wallpaper = useSystemStore((s) => s.wallpaper);
  const username = useSystemStore((s) => s.username);
  const lockPasscode = useSystemStore((s) => s.lockPasscode);
  const unlockScreen = useSystemStore((s) => s.unlockScreen);

  const [code, setCode] = useState('');
  const [error, setError] = useState(false);

  if (!isLocked) return null;

  const now = new Date();
  const timeStr = now.toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const dateStr = now.toLocaleDateString('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  });

  const handleUnlock = (e?: React.FormEvent) => {
    e?.preventDefault();
    const ok = unlockScreen(code);
    if (ok) {
      setCode('');
      setError(false);
    } else {
      setError(true);
    }
  };

  return (
    <div
      className="lock-screen"
      style={{ backgroundImage: `url(${wallpaper})` }}
    >
      <div style={{ textAlign: 'center' }}>
        <div
          style={{
            fontSize: '4.4rem',
            fontWeight: 700,
            letterSpacing: '-0.04em',
            lineHeight: 1.05,
            textShadow: '0 4px 24px rgba(0,0,0,0.45)',
          }}
        >
          {timeStr}
        </div>
        <div style={{ fontSize: 16, opacity: 0.88, marginTop: 8, fontWeight: 500 }}>
          {dateStr}
        </div>
      </div>

      <form
        onSubmit={handleUnlock}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div
          style={{
            width: 68,
            height: 68,
            borderRadius: '50%',
            background: 'rgba(255,255,255,0.16)',
            border: '1.5px solid rgba(255,255,255,0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 10px 28px rgba(0,0,0,0.35)',
          }}
        >
          <User size={30} />
        </div>
        <div style={{ fontSize: 16, fontWeight: 600 }}>{username}</div>

        {lockPasscode ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              autoFocus
              type="password"
              placeholder="잠금 비밀번호 입력"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError(false);
              }}
              style={{
                height: 36,
                width: 190,
                padding: '0 14px',
                borderRadius: 99,
                border: error ? '1.5px solid #fb7185' : '1px solid rgba(255,255,255,0.3)',
                background: 'rgba(15, 23, 34, 0.65)',
                color: '#ffffff',
                outline: 'none',
                fontSize: 13,
              }}
            />
            <button
              type="submit"
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                border: 'none',
                background: 'var(--accent)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ArrowRight size={16} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleUnlock()}
            style={{
              height: 38,
              padding: '0 20px',
              borderRadius: 99,
              border: '1px solid rgba(255,255,255,0.32)',
              background: 'rgba(255,255,255,0.16)',
              color: '#ffffff',
              fontSize: 13,
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              cursor: 'pointer',
            }}
          >
            <LockOpen size={15} />
            <span>잠금 해제</span>
          </button>
        )}
        {error && (
          <div style={{ fontSize: 12, color: '#fda4af' }}>비밀번호가 일치하지 않습니다.</div>
        )}
      </form>
    </div>
  );
}
