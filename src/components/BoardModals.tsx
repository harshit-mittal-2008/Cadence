import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Link2,
  LogOut,
  Pin,
  RefreshCw,
  Search,
  Trash2,
  UserMinus,
  Users,
  Lock,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { copyTextToClipboard } from '../lib/utils';
import { COLUMN_LABEL_MAP, type Board, type BoardAccent, type BoardMember, type BoardTask, type BoardType, type UserBoardRef } from '../types';

const ACCENTS: { id: BoardAccent; label: string; dot: string }[] = [
  { id: 'teal', label: 'Teal', dot: 'bg-[#0D9488]' },
  { id: 'amber', label: 'Amber', dot: 'bg-[#F5C451]' },
  { id: 'lavender', label: 'Lavender', dot: 'bg-[#6D5AE6]' },
  { id: 'rose', label: 'Rose', dot: 'bg-[#D9468F]' },
];

export function CreateBoardModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (data: { title: string; description: string; type: BoardType; accentColor: BoardAccent }) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [accent, setAccent] = useState<BoardAccent>('teal');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onCreate({ title: title.trim(), description: description.trim(), type: 'personal', accentColor: accent });
      setTitle('');
      setDescription('');
      setAccent('teal');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30 dark:bg-black/60 backdrop-blur-[1px]" onClick={onClose} />
      <form
        onSubmit={(e) => void submit(e)}
        className="relative w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl p-6 space-y-4 animate-fade-up"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">New board</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="block">
          <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Board name</span>
          <input
            autoFocus
            required
            type="text"
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Q1 Roadmap or Personal Goals"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/40"
          />
        </label>

        <label className="block">
          <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Description (optional)</span>
          <input
            type="text"
            maxLength={400}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short note about what lives on this board"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/40"
          />
        </label>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-0.5" />
          <div className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Starts as a <span className="font-semibold text-[var(--text-primary)]">Personal board</span>. It switches to a shared team board automatically when you enable an invite code or copy a share link.
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Board accent</span>
          <div className="flex items-center gap-2">
            {ACCENTS.map((a) => (
              <button
                key={a.id}
                type="button"
                aria-label={a.label}
                onClick={() => setAccent(a.id)}
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform cursor-pointer ${a.dot} ${
                  accent === a.id ? 'ring-2 ring-offset-2 ring-[#111827] dark:ring-[#F1F5F9] ring-offset-[var(--bg-surface)] scale-105' : 'opacity-75 hover:opacity-100'
                }`}
              >
                {accent === a.id && <Check className="w-3.5 h-3.5 text-white" />}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!title.trim() || submitting}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0D9488] dark:bg-[#2DD4BF] text-white dark:text-[#0D1114] hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Creating…' : 'Create board'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ShareBoardModal({
  open,
  targetBoardId,
  board,
  members,
  currentUserId,
  isOwner,
  onClose,
  onGenerateCode,
  onRevokeCode,
  onRemoveMember,
  onLeaveBoard,
  onDeleteBoard,
  onToast,
}: {
  open: boolean;
  targetBoardId: string | null;
  board: Board | null;
  members: BoardMember[];
  currentUserId: string;
  isOwner: boolean;
  onClose: () => void;
  onGenerateCode: () => Promise<string | null>;
  onRevokeCode: () => Promise<void>;
  onRemoveMember: (uid: string) => Promise<void>;
  onLeaveBoard: () => Promise<void>;
  onDeleteBoard: () => Promise<void>;
  onToast: (text: string, kind?: 'info' | 'success' | 'error') => void;
}) {
  const [busy, setBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  if (!open) return null;

  const isLoadingTarget = !board || (targetBoardId && board.id !== targetBoardId);

  if (isLoadingTarget) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/30 dark:bg-black/60 backdrop-blur-[1px]" onClick={onClose} />
        <div className="relative w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl p-6 text-center text-sm text-[var(--text-muted)] animate-fade-up">
          Loading board sharing settings…
        </div>
      </div>
    );
  }

  const buildShareUrl = (code?: string) => {
    const base = `${window.location.origin}${window.location.pathname}`;
    const params = new URLSearchParams({ board: board.id });
    if (code) params.set('invite', code);
    return `${base}?${params.toString()}`;
  };

  const shareUrl = buildShareUrl(board.inviteCode || undefined);

  const copyCode = async () => {
    if (!board.inviteCode) return;
    const ok = await copyTextToClipboard(board.inviteCode);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
      onToast('Invite code copied.', 'success');
    } else {
      onToast('Could not copy automatically. Select and copy the code.', 'error');
    }
  };

  const copyBoardLink = async () => {
    if (busy) return;
    setBusy(true);
    try {
      let code = board.inviteCode;
      if (!code && isOwner) {
        const generated = await onGenerateCode();
        if (!generated) return;
        code = generated;
      }
      const url = buildShareUrl(code || undefined);
      const ok = await copyTextToClipboard(url);
      if (ok) {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
        onToast(
          code
            ? 'Share link copied. Anyone opening it joins this exact board.'
            : 'Board link copied for existing members.',
          'success',
        );
      } else {
        onToast('Could not copy link automatically. Select the URL and copy it.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30 dark:bg-black/60 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl p-6 space-y-5 animate-fade-up">
        <div className="flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Share & members</h2>
            <p className="text-xs text-[var(--text-muted)] truncate">{board.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Shareable Board Link Section */}
        <div className="rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <Link2 className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF]" />
            Board link
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Shareable board link"
              className="flex-1 min-w-0 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-2 font-mono text-[11px] text-[var(--text-secondary)] focus:outline-none select-all"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void copyBoardLink()}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#0D9488] dark:bg-[#2DD4BF] text-white dark:text-[#0D1114] inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50 shrink-0 whitespace-nowrap"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLink ? 'Copied' : 'Copy link'}
            </button>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
            {board.inviteCode
              ? 'Anyone who opens this link and signs in lands on this exact board with all tasks unchanged.'
              : isOwner
                ? 'Clicking Copy link automatically enables sharing and creates a direct link to this exact board.'
                : 'Existing members can open this link. Ask the board owner to enable an invite link for new members.'}
          </p>
        </div>

        {/* Invite Code Section */}
        {isOwner && (
          <div className="rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <KeyRound className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF]" />
              Team invite code
            </div>
            {board.inviteCode ? (
              <>
                <div className="flex items-center gap-2">
                  <code className="flex-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] px-3 py-2 font-mono text-sm font-semibold tracking-widest text-center text-[var(--text-primary)] select-all">
                    {board.inviteCode}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyCode()}
                    className="px-3 py-2 rounded-lg text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCode ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run(onGenerateCode)}
                    className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Rotate link & code
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run(onRevokeCode)}
                    className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    Disable link & code
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-[var(--text-muted)]">
                  Generate a shareable link and code so teammates can sign in and collaborate on this board.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(onGenerateCode)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Generating…' : 'Enable invite code'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Members List */}
        <div>
          <div className="text-xs font-semibold text-[var(--text-primary)] mb-2">
            Members ({members.length})
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto cadence-scroll">
            {members.map((m) => (
              <div key={m.uid} className="flex items-center justify-between gap-2 py-1">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={m.displayName} photoURL={m.photoURL} size="md" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {m.displayName}
                      {m.uid === currentUserId ? ' (you)' : ''}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] capitalize">{m.role}</div>
                  </div>
                </div>
                {isOwner && m.role !== 'owner' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run(() => onRemoveMember(m.uid))}
                    aria-label={`Remove ${m.displayName}`}
                    className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Footer Danger Action */}
        <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between">
          {isOwner ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(onDeleteBoard)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete board
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(onLeaveBoard)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              Leave board
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

export function JoinBoardModal({
  open,
  onClose,
  onJoin,
}: {
  open: boolean;
  onClose: () => void;
  onJoin: (code: string) => Promise<void>;
}) {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onJoin(code.trim());
      setCode('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30 dark:bg-black/60 backdrop-blur-[1px]" onClick={onClose} />
      <form
        onSubmit={(e) => void submit(e)}
        className="relative w-full max-w-sm rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl p-6 space-y-4 animate-fade-up"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Join a team board</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Paste the 8-character invite code shared by your teammate.
        </p>
        <input
          autoFocus
          required
          type="text"
          maxLength={32}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="ABCD2345"
          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2.5 text-center font-mono text-base font-semibold tracking-widest text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/40"
        />
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!code.trim() || submitting}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0D9488] dark:bg-[#2DD4BF] text-white dark:text-[#0D1114] hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Joining…' : 'Join board'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function CommandSearchModal({
  open,
  tasks,
  onClose,
  onSelectTask,
}: {
  open: boolean;
  tasks: BoardTask[];
  onClose: () => void;
  onSelectTask: (task: BoardTask) => void;
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matches = tasks
    .filter((t) => !q || t.title.toLowerCase().startsWith(q))
    .slice(0, 12);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] p-4">
      <div className="absolute inset-0 bg-black/30 dark:bg-black/60 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative w-full max-w-lg rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden animate-fade-up">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
            }}
            placeholder="Search tasks by starting letters…"
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] font-mono text-[var(--text-muted)] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] cursor-pointer"
          >
            Esc
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto cadence-scroll divide-y divide-[var(--border-subtle)]">
          {matches.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
              No tasks start with &ldquo;{query}&rdquo;.
            </div>
          ) : (
            matches.map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => {
                  onSelectTask(task);
                  onClose();
                }}
                className="w-full px-4 py-2.5 text-left hover:bg-[var(--bg-hover)] flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                    {task.title}
                  </div>
                  {task.description && (
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      {task.description}
                    </div>
                  )}
                </div>
                <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap shrink-0">
                  {COLUMN_LABEL_MAP[task.column]}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function SearchBoardModal({
  open,
  boards,
  activeBoardId,
  onClose,
  onSelectBoard,
}: {
  open: boolean;
  boards: UserBoardRef[];
  activeBoardId: string | null;
  onClose: () => void;
  onSelectBoard: (boardId: string) => void;
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const sorted = [...boards].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  const matches = sorted.filter((b) => !q || b.title.toLowerCase().includes(q));

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] p-4">
      <div className="absolute inset-0 bg-black/30 dark:bg-black/60 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden animate-fade-up">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && matches.length > 0) {
                onSelectBoard(matches[0].boardId);
                onClose();
              }
            }}
            placeholder="Search board…"
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] font-mono text-[var(--text-muted)] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] cursor-pointer"
          >
            Esc
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto cadence-scroll divide-y divide-[var(--border-subtle)]">
          {matches.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
              No boards match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            matches.map((b) => {
              const isActive = b.boardId === activeBoardId;
              return (
                <button
                  key={b.boardId}
                  type="button"
                  onClick={() => {
                    onSelectBoard(b.boardId);
                    onClose();
                  }}
                  className={`w-full px-4 py-2.5 text-left hover:bg-[var(--bg-hover)] flex items-center justify-between gap-3 cursor-pointer ${
                    isActive ? 'bg-[var(--bg-subtle)]' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {b.type === 'team' ? (
                      <Users className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                    )}
                    <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {b.title}
                    </span>
                    {b.pinned && <Pin className="w-3 h-3 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />}
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)] capitalize whitespace-nowrap shrink-0">
                    {b.type === 'team' ? 'Shared' : 'Private'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
