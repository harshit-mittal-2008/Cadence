import { useState } from 'react';
import { getAvatarHue, getInitials } from '../lib/utils';

export interface AvatarPreset {
  id: string;
  label: string;
  className: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'preset:teal', label: 'Teal', className: 'bg-gradient-to-br from-teal-400 to-emerald-600 text-white' },
  { id: 'preset:amber', label: 'Amber', className: 'bg-gradient-to-br from-amber-300 to-orange-500 text-amber-950' },
  { id: 'preset:indigo', label: 'Indigo', className: 'bg-gradient-to-br from-indigo-400 to-violet-600 text-white' },
  { id: 'preset:rose', label: 'Rose', className: 'bg-gradient-to-br from-pink-400 to-rose-600 text-white' },
  { id: 'preset:sky', label: 'Sky', className: 'bg-gradient-to-br from-sky-400 to-blue-600 text-white' },
  { id: 'preset:lime', label: 'Mint', className: 'bg-gradient-to-br from-lime-300 to-emerald-500 text-emerald-950' },
  { id: 'preset:fuchsia', label: 'Berry', className: 'bg-gradient-to-br from-fuchsia-400 to-purple-600 text-white' },
  { id: 'preset:slate', label: 'Graphite', className: 'bg-gradient-to-br from-slate-500 to-slate-800 text-white' },
];

const PRESET_MAP = new Map(AVATAR_PRESETS.map((p) => [p.id, p.className]));

interface AvatarProps {
  name: string;
  photoURL?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  title?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-5 h-5 text-[10px]',
  sm: 'w-6 h-6 text-[10px]',
  md: 'w-8 h-8 text-xs',
  lg: 'w-14 h-14 text-lg',
};

export function Avatar({ name, photoURL, size = 'sm', title }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const label = title || name || 'Member';
  const presetClass = photoURL ? PRESET_MAP.get(photoURL) : undefined;
  const isImageUrl = Boolean(photoURL) && !presetClass && failedSrc !== photoURL;

  if (isImageUrl) {
    return (
      <img
        src={photoURL}
        alt={label}
        title={label}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(photoURL || null)}
        className={`${SIZE_CLASSES[size]} rounded-full object-cover shrink-0 ring-2 ring-[var(--bg-surface)]`}
      />
    );
  }

  return (
    <span
      title={label}
      aria-label={label}
      className={`${SIZE_CLASSES[size]} ${presetClass || getAvatarHue(name || 'U')} inline-flex items-center justify-center rounded-full font-semibold shrink-0 ring-2 ring-[var(--bg-surface)] select-none`}
    >
      {getInitials(name || 'U')}
    </span>
  );
}
