import type { StudySession } from './types';

// Validation constants mirrored verbatim from firebase-blueprint.json
export const SCHEMA_LIMITS = {
  DISPLAY_NAME_MAX: 80,
  SPACE_NAME_MAX: 80,
  PARTNER_NAME_MAX: 40,
  SUBJECT_NAME_MAX: 60,
  CATEGORY_MAX: 40,
  NOTES_MAX: 300,
  GOAL_WEEKLY_MIN: 60,
  GOAL_WEEKLY_MAX: 6000,
  SUBJECT_GOAL_MAX: 3000,
  SESSION_DURATION_MIN: 1,
  SESSION_DURATION_MAX: 720,
  TIMER_ACCUMULATED_MAX: 86400,
  INVITE_CODE_REGEX: /^[A-Z0-9]{6,12}$/,
  HEX_COLOR_REGEX: /^#[0-9A-Fa-f]{6}$/,
  DATE_KEY_REGEX: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  ID_REGEX: /^[a-zA-Z0-9_-]{1,128}$/,
} as const;

export const SUBJECT_CATEGORIES = [
  'Exatas',
  'Humanas',
  'Biológicas',
  'Idiomas',
  'Tecnologia',
  'Concursos',
  'Direito',
  'Saúde',
  'Outro',
] as const;

export const SUBJECT_COLORS = [
  '#7F2232', // Burgundy
  '#C81D77', // Berry Rose
  '#2D5A7B', // Steel Blue
  '#2E6F5E', // Forest Teal
  '#B45309', // Warm Ochre
  '#4A4E69', // Slate Indigo
  '#6B4F4F', // Espresso
  '#3F6212', // Olive Moss
] as const;

export const DEFAULT_PARTNER1_COLOR = '#7F2232';
export const DEFAULT_PARTNER2_COLOR = '#C81D77';

export const PARTNER_COLOR_PALETTE = [
  '#7F2232', // Vinho
  '#C81D77', // Rosa berry
  '#1D4ED8', // Azul royal
  '#0F766E', // Verde petróleo
  '#15803D', // Verde mata
  '#B45309', // Âmbar escuro
  '#6D28D9', // Violeta
  '#BE123C', // Carmim
  '#334155', // Grafite
  '#0E7490', // Ciano escuro
] as const;

export function resolvePartnerColor(value: string | undefined, fallback: string): string {
  if (value && SCHEMA_LIMITS.HEX_COLOR_REGEX.test(value)) {
    return value.toUpperCase();
  }
  return fallback;
}

export function generateSafeId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${random}`.slice(0, 64);
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  const values = new Uint32Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(values);
    for (let i = 0; i < 8; i++) {
      result += chars[values[i] % chars.length];
    }
  } else {
    for (let i = 0; i < 8; i++) {
      result += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return result;
}

export function clampText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function clampInt(value: number, min: number, max: number): number {
  const rounded = Math.round(Number.isFinite(value) ? value : min);
  return Math.max(min, Math.min(max, rounded));
}

export function getTodayDateKey(): string {
  return toDateKey(new Date());
}

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Returns Monday–Sunday date keys for the current week */
export function getCurrentWeekDays(referenceDate = new Date()): { dateKey: string; label: string; shortDate: string; date: Date }[] {
  const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const day = d.getDay(); // 0=Sun, 1=Mon...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);

  const weekdayLabels = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  return weekdayLabels.map((label, idx) => {
    const current = new Date(monday);
    current.setDate(monday.getDate() + idx);
    return {
      dateKey: toDateKey(current),
      label,
      shortDate: `${String(current.getDate()).padStart(2, '0')}/${String(current.getMonth() + 1).padStart(2, '0')}`,
      date: current,
    };
  });
}

export function formatWeekRangeLabel(referenceDate = new Date()): string {
  const days = getCurrentWeekDays(referenceDate);
  const first = days[0].date;
  const last = days[6].date;
  const fmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' });
  return `${fmt.format(first).replace('.', '')} – ${fmt.format(last).replace('.', '')}`;
}

export function formatDateKeyLabel(dateKey: string): string {
  const today = getTodayDateKey();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = toDateKey(yesterdayDate);

  if (dateKey === today) return 'Hoje';
  if (dateKey === yesterday) return 'Ontem';

  const date = parseDateKey(dateKey);
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
  })
    .format(date)
    .replace('.', '');
}

export function formatMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins}min`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

export function formatMinutesCompact(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${hours}:${String(mins).padStart(2, '0')}`;
}

export function formatSecondsClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function calculateStreak(sessions: StudySession[], partnerKey: 'partner1' | 'partner2'): number {
  const dates = new Set(
    sessions.filter((s) => s.partnerKey === partnerKey && s.durationMinutes > 0).map((s) => s.dateKey)
  );
  if (dates.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  const todayKey = toDateKey(cursor);
  if (!dates.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!dates.has(toDateKey(cursor))) return 0;
  }

  while (dates.has(toDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
