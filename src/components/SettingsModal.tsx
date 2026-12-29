import { useEffect, useState } from 'react';
import { Check, Keyboard, Laptop, Moon, Palette, Sun, User as UserIcon, X } from 'lucide-react';
import { Avatar, AVATAR_PRESETS } from './Avatar';
import { useTheme } from '../contexts/ThemeContext';
import { isValidHttpUrl } from '../lib/utils';
import type { ThemePreference } from '../types';

interface SettingsModalProps {
  open: boolean;
  displayName: string;
  email: string;
  googlePhotoUrl: string;
  currentAvatarUrl: string;
  onClose: () => void;
  onSaveAvatar: (nextUrl: string) => Promise<void>;
  onToast: (text: string, kind?: 'info' | 'success' | 'error') => void;
}

type SettingsTab = 'avatar' | 'theme' | 'shortcuts';

const SHORTCUTS = [
  { label: 'New board', keys: ['Ctrl', 'Shift', 'O'] },
  { label: 'Search board', keys: ['Ctrl', 'Shift', 'L'] },
  { label: 'Open or close sidebar', keys: ['Ctrl', '\\'] },
];

const THEME_OPTIONS: { id: ThemePreference; label: string; description: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', description: 'Pastel daylight workspace', icon: Sun },
  { id: 'dark', label: 'Dark', description: 'Calm low-glare slate', icon: Moon },
  { id: 'system', label: 'System', description: 'Match your device setting', icon: Laptop },
];

export function SettingsModal({
  open,
  displayName,
  email,
  googlePhotoUrl,
  currentAvatarUrl,
  onClose,
  onSaveAvatar,
  onToast,
}: SettingsModalProps) {
  const { preference, setPreference } = useTheme();
  const [tab, setTab] = useState<SettingsTab>('avatar');
  const [customUrl, setCustomUrl] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCustomUrl(currentAvatarUrl.startsWith('http') ? currentAvatarUrl : '');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, currentAvatarUrl, onClose]);

  if (!open) return null;

  const applyAvatar = async (nextUrl: string, successLabel: string) => {
    if (saving) return;
    setSaving(true);
    try {
      await onSaveAvatar(nextUrl);
      onToast(successLabel, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update avatar.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customUrl.trim();
    if (!trimmed) return;
    if (trimmed.length > 500 || !isValidHttpUrl(trimmed)) {
      onToast('Enter a valid http(s) image URL under 500 characters.', 'error');
      return;
    }
    void applyAvatar(trimmed, 'Avatar updated.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30 dark:bg-black/60 backdrop-blur-[1px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="relative w-full max-w-lg rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden animate-fade-up"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Settings</h2>
            <p className="text-xs text-[var(--text-muted)]">Customize your profile, theme, and shortcuts.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 flex items-center gap-1 border-b border-[var(--border-subtle)]">
          {(
            [
              { id: 'avatar', label: 'Avatar', icon: UserIcon },
              { id: 'theme', label: 'Theme', icon: Palette },
              { id: 'shortcuts', label: 'Keyboard shortcuts', icon: Keyboard },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-[#0D9488] dark:border-[#2DD4BF] text-[var(--text-primary)] font-semibold'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="p-5 min-h-[260px]">
          {tab === 'avatar' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={displayName || email} photoURL={currentAvatarUrl} size="lg" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {displayName || 'Account'}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] truncate">{email}</div>
                  </div>
                </div>
                {googlePhotoUrl && currentAvatarUrl !== googlePhotoUrl && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void applyAvatar(googlePhotoUrl, 'Restored Google profile photo.')}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    Use Google photo
                  </button>
                )}
              </div>

              <div>
                <div className="text-xs font-medium text-[var(--text-secondary)] mb-2">
                  Choose a style
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
                  {AVATAR_PRESETS.map((preset) => {
                    const selected = currentAvatarUrl === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={saving}
                        aria-label={`${preset.label} avatar`}
                        title={preset.label}
                        onClick={() => void applyAvatar(preset.id, `Switched avatar to ${preset.label}.`)}
                        className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-transform cursor-pointer mx-auto disabled:opacity-50 ${
                          preset.className
                        } ${
                          selected
                            ? 'ring-2 ring-offset-2 ring-[#0D9488] dark:ring-[#2DD4BF] ring-offset-[var(--bg-surface)] scale-105'
                            : 'hover:scale-105 opacity-90 hover:opacity-100'
                        }`}
                      >
                        {selected && <Check className="w-4 h-4 drop-shadow" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <form onSubmit={handleApplyUrl} className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Or use an image URL
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    maxLength={500}
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    placeholder="https://example.com/photo.jpg"
                    className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/35"
                  />
                  <button
                    type="submit"
                    disabled={saving || !customUrl.trim()}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#0D9488] dark:bg-[#2DD4BF] text-white dark:text-[#0D1114] hover:opacity-90 disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    {saving ? 'Saving…' : 'Apply'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {tab === 'theme' && (
            <div className="space-y-3">
              <p className="text-xs text-[var(--text-muted)]">
                Choose how Cadence looks across all of your boards.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                {THEME_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = preference === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreference(opt.id)}
                      className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[#0D9488] dark:border-[#2DD4BF] bg-[#0D9488]/5 dark:bg-[#2DD4BF]/10'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <Icon className={`w-4 h-4 ${active ? 'text-[#0D9488] dark:text-[#2DD4BF]' : 'text-[var(--text-secondary)]'}`} />
                        {active && <Check className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF]" />}
                      </div>
                      <div className="text-sm font-semibold text-[var(--text-primary)]">{opt.label}</div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{opt.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'shortcuts' && (
            <div className="space-y-2.5">
              <p className="text-xs text-[var(--text-muted)] mb-3">
                Navigate your workspace faster with keyboard shortcuts.
              </p>
              <div className="rounded-xl border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                {SHORTCUTS.map((sc) => (
                  <div
                    key={sc.label}
                    className="flex items-center justify-between gap-3 px-4 py-3 bg-[var(--bg-subtle)]/40"
                  >
                    <span className="text-xs font-medium text-[var(--text-primary)]">{sc.label}</span>
                    <div className="flex items-center gap-1">
                      {sc.keys.map((key, idx) => (
                        <span key={`${sc.label}-${key}`} className="inline-flex items-center gap-1">
                          {idx > 0 && <span className="text-[10px] text-[var(--text-muted)]">+</span>}
                          <kbd className="min-w-[26px] px-1.5 py-0.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-center font-mono text-[11px] font-medium text-[var(--text-primary)] shadow-2xs">
                            {key}
                          </kbd>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
