import type { AppId } from '../types';

export interface AppDefinition {
  id: AppId;
  name: string;
  subtitle: string;
  defaultWidth: number;
  defaultHeight: number;
  minWidth: number;
  minHeight: number;
  accentBg: string;
  singleton?: boolean;
}

export const APP_DEFINITIONS: Record<AppId, AppDefinition> = {
  files: {
    id: 'files',
    name: '파일 탐색기',
    subtitle: '가상 파일 시스템 & AES 암호화 금고',
    defaultWidth: 900,
    defaultHeight: 570,
    minWidth: 560,
    minHeight: 380,
    accentBg: 'linear-gradient(145deg, #0284c7, #0369a1)',
    singleton: false,
  },
  hwp: {
    id: 'hwp',
    name: '한글 (rhwp)',
    subtitle: 'Rust+WASM HWP/HWPX 문서 편집기',
    defaultWidth: 1120,
    defaultHeight: 680,
    minWidth: 640,
    minHeight: 420,
    accentBg: 'linear-gradient(145deg, #2563eb, #1d4ed8)',
    singleton: true,
  },
  editor: {
    id: 'editor',
    name: 'CodePad',
    subtitle: '코드·마크다운 & 버전 히스토리',
    defaultWidth: 940,
    defaultHeight: 610,
    minWidth: 540,
    minHeight: 380,
    accentBg: 'linear-gradient(145deg, #1e293b, #0f172a)',
    singleton: true,
  },
  terminal: {
    id: 'terminal',
    name: '터미널',
    subtitle: 'AetherShell 가상 명령어 환경',
    defaultWidth: 740,
    defaultHeight: 470,
    minWidth: 460,
    minHeight: 300,
    accentBg: 'linear-gradient(145deg, #111827, #030712)',
    singleton: false,
  },
  kanban: {
    id: 'kanban',
    name: '칸반 보드',
    subtitle: '드래그 앤 드롭 프로젝트 & 작업 보드',
    defaultWidth: 960,
    defaultHeight: 590,
    minWidth: 580,
    minHeight: 380,
    accentBg: 'linear-gradient(145deg, #0ea5e9, #0f766e)',
    singleton: true,
  },
  viewer: {
    id: 'viewer',
    name: '데이터 & PDF 뷰어',
    subtitle: 'PDF 열람 · CSV 표 편집 · JSON 트리',
    defaultWidth: 900,
    defaultHeight: 580,
    minWidth: 520,
    minHeight: 360,
    accentBg: 'linear-gradient(145deg, #059669, #047857)',
    singleton: true,
  },
  whiteboard: {
    id: 'whiteboard',
    name: '화이트보드',
    subtitle: '스케치 드로잉 & PNG 즉시 저장',
    defaultWidth: 880,
    defaultHeight: 570,
    minWidth: 520,
    minHeight: 380,
    accentBg: 'linear-gradient(145deg, #ea580c, #c2410c)',
    singleton: true,
  },
  media: {
    id: 'media',
    name: '미디어 스튜디오',
    subtitle: '갤러리 & 오디오 플레이어',
    defaultWidth: 820,
    defaultHeight: 540,
    minWidth: 500,
    minHeight: 380,
    accentBg: 'linear-gradient(145deg, #0d9488, #0f766e)',
    singleton: true,
  },
  notes: {
    id: 'notes',
    name: '노트 & 할 일',
    subtitle: '빠른 메모장 & 체크리스트',
    defaultWidth: 680,
    defaultHeight: 500,
    minWidth: 440,
    minHeight: 340,
    accentBg: 'linear-gradient(145deg, #d97706, #b45309)',
    singleton: true,
  },
  calculator: {
    id: 'calculator',
    name: '계산기',
    subtitle: '정밀 수식 & 단위 연산',
    defaultWidth: 340,
    defaultHeight: 490,
    minWidth: 310,
    minHeight: 450,
    accentBg: 'linear-gradient(145deg, #475569, #334155)',
    singleton: true,
  },
  settings: {
    id: 'settings',
    name: '시스템 설정',
    subtitle: '테마, 위젯, Drive 동기화 & 백업',
    defaultWidth: 800,
    defaultHeight: 560,
    minWidth: 560,
    minHeight: 400,
    accentBg: 'linear-gradient(145deg, #334155, #1e293b)',
    singleton: true,
  },
};

export const DOCK_APPS: AppId[] = [
  'files',
  'hwp',
  'editor',
  'terminal',
  'kanban',
  'viewer',
  'whiteboard',
  'media',
  'notes',
  'calculator',
  'settings',
];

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
