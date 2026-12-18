import type { AppId } from '../types';

export type AppCategoryId = 'office' | 'productivity' | 'creative' | 'system';

export interface AppCategory {
  id: AppCategoryId;
  label: string;
  description: string;
}

export const APP_CATEGORIES: AppCategory[] = [
  { id: 'office', label: '문서 & 오피스', description: '한글 · 워드 · 엑셀 · 파워포인트 · 코드 · PDF' },
  { id: 'productivity', label: '생산성 & 일정', description: '칸반 · 노트 · 계산기' },
  { id: 'creative', label: '창작 & 미디어', description: '화이트보드 · 갤러리' },
  { id: 'system', label: '시스템 & 도구', description: '탐색기 · 터미널 · 설정' },
];

export interface AppDefinition {
  id: AppId;
  name: string;
  shortName: string;
  subtitle: string;
  category: AppCategoryId;
  defaultWidth: number;
  defaultHeight: number;
  minWidth: number;
  minHeight: number;
  /** Calm Material 3 tonal container color */
  accentBg: string;
  /** Foreground glyph color */
  accentFg: string;
  singleton?: boolean;
}

export const APP_DEFINITIONS: Record<AppId, AppDefinition> = {
  files: {
    id: 'files',
    name: '파일 탐색기',
    shortName: '파일',
    subtitle: '가상 파일 시스템 & AES 암호화 금고',
    category: 'system',
    defaultWidth: 920,
    defaultHeight: 580,
    minWidth: 560,
    minHeight: 380,
    accentBg: '#1e3a5f',
    accentFg: '#93c5fd',
    singleton: false,
  },
  hwp: {
    id: 'hwp',
    name: '한글 (rhwp)',
    shortName: '한글',
    subtitle: 'Rust+WASM HWP/HWPX 문서 편집기',
    category: 'office',
    defaultWidth: 1120,
    defaultHeight: 680,
    minWidth: 640,
    minHeight: 420,
    accentBg: '#1d4ed8',
    accentFg: '#ffffff',
    singleton: true,
  },
  word: {
    id: 'word',
    name: '워드 (DOCX)',
    shortName: '워드',
    subtitle: 'BetterOffice Rust+WASM 워드 편집기',
    category: 'office',
    defaultWidth: 1120,
    defaultHeight: 680,
    minWidth: 640,
    minHeight: 420,
    accentBg: '#1e40af',
    accentFg: '#dbeafe',
    singleton: true,
  },
  excel: {
    id: 'excel',
    name: '엑셀 (XLSX)',
    shortName: '엑셀',
    subtitle: 'BetterOffice Rust+WASM 스프레드시트',
    category: 'office',
    defaultWidth: 1140,
    defaultHeight: 680,
    minWidth: 640,
    minHeight: 420,
    accentBg: '#166534',
    accentFg: '#dcfce7',
    singleton: true,
  },
  powerpoint: {
    id: 'powerpoint',
    name: '파워포인트 (PPTX)',
    shortName: '파워포인트',
    subtitle: 'BetterOffice Rust+WASM 프레젠테이션',
    category: 'office',
    defaultWidth: 1140,
    defaultHeight: 680,
    minWidth: 640,
    minHeight: 420,
    accentBg: '#9a3412',
    accentFg: '#ffedd5',
    singleton: true,
  },
  editor: {
    id: 'editor',
    name: 'CodePad',
    shortName: 'CodePad',
    subtitle: '코드·마크다운 & 버전 히스토리',
    category: 'office',
    defaultWidth: 940,
    defaultHeight: 610,
    minWidth: 540,
    minHeight: 380,
    accentBg: '#1f2937',
    accentFg: '#7dd3fc',
    singleton: true,
  },
  viewer: {
    id: 'viewer',
    name: '데이터 & PDF 뷰어',
    shortName: 'PDF·표',
    subtitle: 'PDF 열람 · CSV 표 편집 · JSON 트리',
    category: 'office',
    defaultWidth: 900,
    defaultHeight: 580,
    minWidth: 520,
    minHeight: 360,
    accentBg: '#14453d',
    accentFg: '#6ee7b7',
    singleton: true,
  },
  kanban: {
    id: 'kanban',
    name: '칸반 보드',
    shortName: '칸반',
    subtitle: '드래그 앤 드롭 프로젝트 & 작업 보드',
    category: 'productivity',
    defaultWidth: 960,
    defaultHeight: 590,
    minWidth: 580,
    minHeight: 380,
    accentBg: '#164e63',
    accentFg: '#67e8f9',
    singleton: true,
  },
  notes: {
    id: 'notes',
    name: '노트 & 할 일',
    shortName: '노트',
    subtitle: '빠른 메모장 & 체크리스트',
    category: 'productivity',
    defaultWidth: 680,
    defaultHeight: 500,
    minWidth: 440,
    minHeight: 340,
    accentBg: '#4c3818',
    accentFg: '#fcd34d',
    singleton: true,
  },
  calculator: {
    id: 'calculator',
    name: '계산기',
    shortName: '계산기',
    subtitle: '정밀 수식 & 단위 연산',
    category: 'productivity',
    defaultWidth: 340,
    defaultHeight: 490,
    minWidth: 310,
    minHeight: 450,
    accentBg: '#2b3340',
    accentFg: '#cbd5e1',
    singleton: true,
  },
  whiteboard: {
    id: 'whiteboard',
    name: '화이트보드',
    shortName: '화이트보드',
    subtitle: '스케치 드로잉 & PNG 즉시 저장',
    category: 'creative',
    defaultWidth: 880,
    defaultHeight: 570,
    minWidth: 520,
    minHeight: 380,
    accentBg: '#4d2c1e',
    accentFg: '#fdba74',
    singleton: true,
  },
  media: {
    id: 'media',
    name: '미디어 스튜디오',
    shortName: '미디어',
    subtitle: '갤러리 & 오디오 플레이어',
    category: 'creative',
    defaultWidth: 820,
    defaultHeight: 540,
    minWidth: 500,
    minHeight: 380,
    accentBg: '#134e4a',
    accentFg: '#5eead4',
    singleton: true,
  },
  terminal: {
    id: 'terminal',
    name: '터미널',
    shortName: '터미널',
    subtitle: 'AetherShell 가상 명령어 환경',
    category: 'system',
    defaultWidth: 740,
    defaultHeight: 470,
    minWidth: 460,
    minHeight: 300,
    accentBg: '#181c24',
    accentFg: '#a7f3d0',
    singleton: false,
  },
  settings: {
    id: 'settings',
    name: '시스템 설정',
    shortName: '설정',
    subtitle: '테마, 위젯, Drive 동기화 & 백업',
    category: 'system',
    defaultWidth: 820,
    defaultHeight: 560,
    minWidth: 560,
    minHeight: 400,
    accentBg: '#272c36',
    accentFg: '#cbd5e1',
    singleton: true,
  },
};

export const ALL_APPS: AppId[] = [
  'hwp',
  'word',
  'excel',
  'powerpoint',
  'editor',
  'viewer',
  'kanban',
  'notes',
  'calculator',
  'whiteboard',
  'media',
  'files',
  'terminal',
  'settings',
];

/** Backwards-compatible alias used by Spotlight & search */
export const DOCK_APPS: AppId[] = ALL_APPS;

/** Only essential apps stay pinned on the clean Windows 11 + M3 taskbar; other apps appear only while running */
export const PINNED_TASKBAR_APPS: AppId[] = ['files', 'hwp', 'editor', 'kanban'];

const BASE = import.meta.env.BASE_URL;

export const WALLPAPER_PRESETS = [
  {
    id: 'alpine-fjord',
    name: '알파인 피오르 새벽',
    url: `${BASE}wallpapers/alpine-fjord.jpg`,
  },
  {
    id: 'coastal-mist',
    name: '에메랄드 해안 안개',
    url: `${BASE}wallpapers/coastal-mist.jpg`,
  },
  {
    id: 'desert-dunes',
    name: '사막 해안의 오후',
    url: `${BASE}wallpapers/desert-dunes.jpg`,
  },
];
