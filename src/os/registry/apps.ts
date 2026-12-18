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
    subtitle: '가상 파일 시스템 & 로컬 드라이브',
    defaultWidth: 880,
    defaultHeight: 560,
    minWidth: 560,
    minHeight: 380,
    accentBg: 'linear-gradient(145deg, #0284c7, #0369a1)',
    singleton: false,
  },
  editor: {
    id: 'editor',
    name: 'CodePad',
    subtitle: '코드 & 마크다운 스튜디오',
    defaultWidth: 920,
    defaultHeight: 600,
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
    subtitle: '테마, 배경화면 & ZIP 백업',
    defaultWidth: 780,
    defaultHeight: 540,
    minWidth: 560,
    minHeight: 400,
    accentBg: 'linear-gradient(145deg, #334155, #1e293b)',
    singleton: true,
  },
};

export const DOCK_APPS: AppId[] = [
  'files',
  'editor',
  'terminal',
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
