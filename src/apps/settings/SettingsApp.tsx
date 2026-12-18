import {
  ArchiveRestore,
  Download,
  HardDrive,
  Image as ImageIcon,
  Lock,
  Palette,
  RotateCcw,
  Upload,
  User,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { WALLPAPER_PRESETS } from '../../os/registry/apps';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import type { AccentName, DockSize } from '../../os/types';
import { formatBytes } from '../../os/vfs/pathUtils';

const ACCENT_OPTIONS: { id: AccentName; label: string; color: string }[] = [
  { id: 'ocean', label: '오션 블루', color: 'hsl(203, 92%, 47%)' },
  { id: 'emerald', label: '에메랄드', color: 'hsl(162, 76%, 39%)' },
  { id: 'amber', label: '앰버 골드', color: 'hsl(36, 90%, 46%)' },
  { id: 'coral', label: '코랄 테라코타', color: 'hsl(10, 82%, 56%)' },
  { id: 'slate', label: '스틸 슬레이트', color: 'hsl(212, 28%, 48%)' },
];

export function SettingsApp() {
  const sys = useSystemStore();
  const vfs = useVfsStore();

  const [tab, setTab] = useState<'appearance' | 'wallpaper' | 'security' | 'backup'>('appearance');
  const [confirmReset, setConfirmReset] = useState(false);

  const wallpaperInputRef = useRef<HTMLInputElement>(null);
  const backupZipInputRef = useRef<HTMLInputElement>(null);

  const allNodes = Object.values(vfs.nodes);
  const fileCount = allNodes.filter((n) => n.type === 'file').length;
  const folderCount = allNodes.filter((n) => n.type === 'folder').length;
  const totalBytes = vfs.getTotalUsedBytes();

  return (
    <div className="app-split">
      <aside className="app-sidebar" style={{ width: 196, minWidth: 180 }}>
        <div className="sidebar-section-label">시스템 환경설정</div>
        <button
          type="button"
          className={`sidebar-nav-btn ${tab === 'appearance' ? 'is-active' : ''}`}
          onClick={() => setTab('appearance')}
        >
          <Palette size={15} />
          <span>테마 및 Dock</span>
        </button>
        <button
          type="button"
          className={`sidebar-nav-btn ${tab === 'wallpaper' ? 'is-active' : ''}`}
          onClick={() => setTab('wallpaper')}
        >
          <ImageIcon size={15} />
          <span>배경화면</span>
        </button>
        <button
          type="button"
          className={`sidebar-nav-btn ${tab === 'security' ? 'is-active' : ''}`}
          onClick={() => setTab('security')}
        >
          <User size={15} />
          <span>프로필 및 잠금화면</span>
        </button>
        <button
          type="button"
          className={`sidebar-nav-btn ${tab === 'backup' ? 'is-active' : ''}`}
          onClick={() => setTab('backup')}
        >
          <HardDrive size={15} />
          <span>저장소 및 ZIP 백업</span>
        </button>
      </aside>

      <div style={{ flex: 1, padding: 22, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {tab === 'appearance' && (
          <>
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>화면 모드 및 유리 효과</h3>
              <p style={{ margin: '0 0 14px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                작업 환경에 맞게 다크/라이트 테마와 포인트 색상을 조정합니다.
              </p>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className={`os-btn ${sys.theme === 'dark' ? 'os-btn-primary' : ''}`}
                  style={{ height: 38, padding: '0 18px' }}
                  onClick={() => sys.setTheme('dark')}
                >
                  다크 테마
                </button>
                <button
                  type="button"
                  className={`os-btn ${sys.theme === 'light' ? 'os-btn-primary' : ''}`}
                  style={{ height: 38, padding: '0 18px' }}
                  onClick={() => sys.setTheme('light')}
                >
                  라이트 테마
                </button>
              </div>
            </div>

            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>시스템 포인트 색상</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {ACCENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => sys.setAccent(opt.id)}
                    className="os-btn"
                    style={{
                      height: 36,
                      borderColor: sys.accent === opt.id ? opt.color : undefined,
                      background: sys.accent === opt.id ? 'var(--surface-panel-active)' : undefined,
                    }}
                  >
                    <span
                      style={{
                        width: 13,
                        height: 13,
                        borderRadius: '50%',
                        background: opt.color,
                      }}
                    />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>Dock 크기 및 인터페이스</div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                {(['compact', 'normal', 'large'] as DockSize[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    className={`os-btn ${sys.dockSize === sz ? 'os-btn-primary' : ''}`}
                    onClick={() => sys.setDockSize(sz)}
                  >
                    {sz === 'compact' ? '작게' : sz === 'normal' ? '기본' : '크게'}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className={`os-btn ${sys.glassBlur ? 'os-btn-primary' : ''}`}
                  onClick={() => sys.setGlassBlur(!sys.glassBlur)}
                >
                  반투명 유리 블러: {sys.glassBlur ? '켜짐' : '꺼짐'}
                </button>
                <button
                  type="button"
                  className={`os-btn ${sys.soundEnabled ? 'os-btn-primary' : ''}`}
                  onClick={() => sys.setSoundEnabled(!sys.soundEnabled)}
                >
                  시스템 효과음: {sys.soundEnabled ? '켜짐' : '꺼짐'}
                </button>
              </div>
            </div>
          </>
        )}

        {tab === 'wallpaper' && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <h3 style={{ margin: '0 0 4px', fontSize: 16 }}>바탕화면 배경</h3>
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  고해상도 기본 배경화면을 선택하거나 내 컴퓨터의 이미지를 직접 업로드하세요.
                </p>
              </div>
              <button
                type="button"
                className="os-btn os-btn-primary"
                onClick={() => wallpaperInputRef.current?.click()}
              >
                <Upload size={13.5} />
                <span>내 이미지 업로드</span>
              </button>
              <input
                ref={wallpaperInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    const dataUrl = String(reader.result);
                    sys.setWallpaper(dataUrl);
                    void vfs.writeFile(`/Pictures/${file.name}`, dataUrl, file.type);
                    sys.notify('배경화면 업로드 완료', `'${file.name}' 배경화면이 적용되었습니다.`, 'success');
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
                gap: 12,
              }}
            >
              {WALLPAPER_PRESETS.map((wp) => (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => sys.setWallpaper(wp.url)}
                  style={{
                    padding: 0,
                    borderRadius: 12,
                    overflow: 'hidden',
                    border:
                      sys.wallpaper === wp.url
                        ? '2.5px solid var(--accent)'
                        : '1px solid var(--border-subtle)',
                    background: 'var(--surface-panel)',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div
                    style={{
                      height: 112,
                      backgroundImage: `url(${wp.url})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }}
                  />
                  <div style={{ padding: '8px 10px', fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                    {wp.name}
                  </div>
                </button>
              ))}
            </div>
          </>
        )}

        {tab === 'security' && (
          <>
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>워크스페이스 프로필 & 로컬 잠금</h3>
              <p style={{ margin: '0 0 16px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                상단바와 잠금화면에 표시할 이름 및 로컬 잠금 비밀번호를 설정합니다.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 340 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <span>표시 이름</span>
                  <input
                    className="os-input"
                    value={sys.username}
                    onChange={(e) => sys.setUsername(e.target.value)}
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <span>잠금화면 비밀번호 (비워두면 클릭만으로 해제)</span>
                  <input
                    type="password"
                    className="os-input"
                    placeholder="비밀번호 설정 안 됨"
                    value={sys.lockPasscode}
                    onChange={(e) => sys.setLockPasscode(e.target.value)}
                  />
                </label>

                <button
                  type="button"
                  className="os-btn os-btn-primary"
                  style={{ alignSelf: 'flex-start', height: 34 }}
                  onClick={() => sys.lockScreen()}
                >
                  <Lock size={13.5} />
                  <span>지금 화면 잠그기</span>
                </button>
              </div>
            </div>
          </>
        )}

        {tab === 'backup' && (
          <>
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>IndexedDB 가상 파일 시스템 & ZIP 백업</h3>
              <p style={{ margin: '0 0 16px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                별도 서버 없이 모든 데이터는 브라우저 내부에 안전하게 보관됩니다. 언제든 전체 파일 시스템을{' '}
                <code>.zip</code> 파일 하나로 내보내거나 다른 기기에서 복원할 수 있습니다.
              </p>

              <div
                style={{
                  padding: 16,
                  borderRadius: 12,
                  background: 'var(--surface-panel)',
                  border: '1px solid var(--border-subtle)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: 12,
                  marginBottom: 18,
                }}
              >
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>총 사용 용량</div>
                  <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>
                    {formatBytes(totalBytes)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>파일 수</div>
                  <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{fileCount}개</div>
                </div>
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>폴더 수</div>
                  <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{folderCount}개</div>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  className="os-btn os-btn-primary"
                  style={{ height: 36, padding: '0 14px' }}
                  onClick={() => void vfs.exportFullBackupZip()}
                >
                  <Download size={14} />
                  <span>전체 VFS .ZIP 백업 다운로드</span>
                </button>

                <button
                  type="button"
                  className="os-btn"
                  style={{ height: 36, padding: '0 14px' }}
                  onClick={() => backupZipInputRef.current?.click()}
                >
                  <ArchiveRestore size={14} />
                  <span>.ZIP 백업 파일에서 복원</span>
                </button>

                <input
                  ref={backupZipInputRef}
                  type="file"
                  accept=".zip"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      void vfs.importFullBackupZip(file);
                      e.target.value = '';
                    }
                  }}
                />
              </div>
            </div>

            <div
              style={{
                marginTop: 12,
                paddingTop: 16,
                borderTop: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>초기화</div>
              {!confirmReset ? (
                <button
                  type="button"
                  className="os-btn os-btn-danger"
                  onClick={() => setConfirmReset(true)}
                >
                  <RotateCcw size={13.5} />
                  <span>가상 파일 시스템 초기 상태로 리셋</span>
                </button>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 12.5, color: '#fb7185' }}>
                    정말 모든 파일을 초기 상태로 되돌릴까요?
                  </span>
                  <button
                    type="button"
                    className="os-btn os-btn-danger"
                    onClick={async () => {
                      await vfs.factoryResetVfs();
                      setConfirmReset(false);
                    }}
                  >
                    확인 리셋
                  </button>
                  <button
                    type="button"
                    className="os-btn"
                    onClick={() => setConfirmReset(false)}
                  >
                    취소
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
