import type { ColumnId, PriorityId, SubtaskItem } from '../types';

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function nowLocalIsoDateTime(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function addDaysIso(days: number): string {
  const now = new Date();
  now.setDate(now.getDate() + days);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidDueValue(value: string): boolean {
  return value === '' || /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(value);
}

export function splitDueDateTime(value: string): { date: string; time: string } {
  if (!value) return { date: '', time: '' };
  const [datePart, timePart] = value.split('T');
  return {
    date: datePart && /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : '',
    time: timePart && /^\d{2}:\d{2}$/.test(timePart) ? timePart : '',
  };
}

export function combineDueDateTime(date: string, time: string): string {
  const cleanDate = date.trim();
  const cleanTime = time.trim();
  if (!cleanDate && !cleanTime) return '';
  const effectiveDate = cleanDate || todayIsoDate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) return '';
  if (cleanTime && /^\d{2}:\d{2}$/.test(cleanTime)) {
    return `${effectiveDate}T${cleanTime}`;
  }
  return effectiveDate;
}

export function isTaskOverdue(dueDate: string, now: Date = new Date()): boolean {
  if (!dueDate) return false;
  const { date, time } = splitDueDateTime(dueDate);
  if (!date) return false;
  const [y, m, d] = date.split('-').map(Number);

  if (time) {
    const [hh, mm] = time.split(':').map(Number);
    const dueDt = new Date(y, m - 1, d, hh, mm, 0, 0);
    return now.getTime() > dueDt.getTime();
  }

  // Date-only: overdue once the entire local calendar day has passed
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const dueDay = new Date(y, m - 1, d, 0, 0, 0, 0);
  return dueDay.getTime() < today.getTime();
}

export function computeSubtaskProgress(subtasks: SubtaskItem[]): number {
  if (!subtasks || subtasks.length === 0) return 0;
  const done = subtasks.filter((s) => s.done).length;
  return Math.round((done / subtasks.length) * 100);
}

/**
 * Automatic stage routing rule:
 * - 100% done => completed
 * - Otherwise if overdue by date or time => backlog
 * - Otherwise if between 1% and 99% => in_progress
 * - Otherwise (0%) => todo
 */
export function resolveAutoColumn(
  progress: number,
  dueDate: string,
  now: Date = new Date(),
): ColumnId {
  if (progress >= 100) return 'completed';
  if (isTaskOverdue(dueDate, now)) return 'backlog';
  if (progress > 0 && progress < 100) return 'in_progress';
  return 'todo';
}

export function formatDueDate(
  dueDate: string,
  now: Date = new Date(),
): { label: string; isToday: boolean; isOverdue: boolean } | null {
  if (!dueDate) return null;
  const { date, time } = splitDueDateTime(dueDate);
  if (!date) return null;

  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const isToday = date === today;
  const isOverdue = isTaskOverdue(dueDate, now);

  let timeLabel = '';
  if (time) {
    const [hh, mm] = time.split(':').map(Number);
    const tdt = new Date(y, m - 1, d, hh, mm);
    timeLabel = tdt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }

  const dayLabel = isToday
    ? 'Today'
    : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  return {
    label: timeLabel ? `${dayLabel}, ${timeLabel}` : dayLabel,
    isToday,
    isOverdue,
  };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function generateShortId(length = 12): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const arr = new Uint8Array(length);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => chars[b % chars.length]).join('');
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const arr = new Uint8Array(8);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => chars[b % chars.length]).join('');
}

export function priorityWeight(priority: PriorityId): number {
  if (priority === 'high') return 3;
  if (priority === 'medium') return 2;
  return 1;
}

export const MAX_TASK_TITLE_WORDS = 100;
export const MAX_SUBTASK_WORDS = 250;
export const MAX_TASK_TITLE_CHARS = 1500;
export const MAX_SUBTASK_CHARS = 4000;

export function countWords(value: string): number {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function clampWords(value: string, maxWords: number, maxChars: number): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const words = trimmed.split(/\s+/);
  const limited = words.length > maxWords ? words.slice(0, maxWords).join(' ') : trimmed;
  return limited.slice(0, maxChars).trim();
}

export function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand for restricted iframe clipboard contexts
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getAvatarHue(seed: string): string {
  const hues = [
    'bg-teal-600 text-white',
    'bg-amber-500 text-slate-950',
    'bg-indigo-500 text-white',
    'bg-rose-500 text-white',
    'bg-emerald-600 text-white',
    'bg-sky-600 text-white',
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hues[hash % hues.length];
}
