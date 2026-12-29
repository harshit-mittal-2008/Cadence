import { useEffect, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  CheckSquare,
  ExternalLink,
  Link2,
  Plus,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { addComment, createTask, deleteComment, updateTask } from '../lib/boardService';
import {
  clampWords,
  combineDueDateTime,
  computeSubtaskProgress,
  countWords,
  generateShortId,
  isValidHttpUrl,
  MAX_SUBTASK_CHARS,
  MAX_SUBTASK_WORDS,
  MAX_TASK_TITLE_CHARS,
  MAX_TASK_TITLE_WORDS,
  resolveAutoColumn,
  splitDueDateTime,
} from '../lib/utils';
import {
  COLUMN_LABEL_MAP,
  type BoardMember,
  type BoardTask,
  type BoardType,
  type PriorityId,
  type SubtaskItem,
  type TaskComment,
  type TaskLinkItem,
} from '../types';

interface TaskDetailDrawerProps {
  boardId: string;
  boardType: BoardType;
  task: BoardTask | null;
  isNew: boolean;
  members: BoardMember[];
  currentUserId: string;
  isBoardOwner: boolean;
  nextOrder?: number;
  onClose: () => void;
  onDelete: (task: BoardTask) => void;
  onToast: (text: string, kind?: 'info' | 'success' | 'error') => void;
}

export function TaskDetailDrawer({
  boardId,
  boardType,
  task,
  isNew,
  members,
  currentUserId,
  isBoardOwner,
  nextOrder = 100,
  onClose,
  onDelete,
  onToast,
}: TaskDetailDrawerProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<PriorityId>('medium');
  const [dueDatePart, setDueDatePart] = useState('');
  const [dueTimePart, setDueTimePart] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [subtasks, setSubtasks] = useState<SubtaskItem[]>([]);
  const [links, setLinks] = useState<TaskLinkItem[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const [comments, setComments] = useState<TaskComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const isOpen = isNew || Boolean(task);

  useEffect(() => {
    if (isNew) {
      setTitle('');
      setDescription('');
      setPriority('medium');
      setDueDatePart('');
      setDueTimePart('');
      setAssigneeId('');
      setSubtasks([]);
      setLinks([]);
      setNewSubtask('');
      setNewLinkLabel('');
      setNewLinkUrl('');
      return;
    }
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description);
    setPriority(task.priority);
    const { date, time } = splitDueDateTime(task.dueDate);
    setDueDatePart(date);
    setDueTimePart(time);
    setAssigneeId(task.assigneeId);
    setSubtasks(task.subtasks || []);
    setLinks(task.links || []);
    setNewSubtask('');
    setNewLinkLabel('');
    setNewLinkUrl('');
  }, [isNew, task?.id]);

  useEffect(() => {
    if (isNew || !task || !boardId) {
      setComments([]);
      return;
    }
    const path = `boards/${boardId}/tasks/${task.id}/comments`;
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setComments(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TaskComment, 'id'>),
          })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path),
    );
    return unsub;
  }, [isNew, boardId, task?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Progress strictly comes from subtasks; preserves 100% completed if an existing task had no subtasks and was 100%
  const computedProgress =
    subtasks.length > 0
      ? computeSubtaskProgress(subtasks)
      : !isNew && task && task.progress === 100
        ? 100
        : 0;

  const combinedDue = combineDueDateTime(dueDatePart, dueTimePart);
  const autoColumn = resolveAutoColumn(computedProgress, combinedDue);
  const isPrivateBoard = boardType === 'personal';

  const handleSave = async () => {
    if (saving) return;
    const finalTitle = title.trim() || 'Untitled task';
    setSaving(true);
    try {
      const matched = !isPrivateBoard ? members.find((m) => m.uid === assigneeId) || null : null;

      if (isNew) {
        await createTask(boardId, {
          title: finalTitle,
          description,
          column: autoColumn,
          priority,
          order: nextOrder,
          progress: computedProgress,
          dueDate: combinedDue,
          assignee: matched,
          subtasks,
          links,
        });
        onToast(`Added "${finalTitle}" to ${COLUMN_LABEL_MAP[autoColumn]}.`, 'success');
        onClose();
        return;
      }

      if (!task) return;
      await updateTask(boardId, task.id, {
        title: finalTitle,
        description,
        column: autoColumn,
        priority,
        dueDate: combinedDue,
        progress: computedProgress,
        assigneeId: isPrivateBoard ? task.assigneeId : matched ? matched.uid : '',
        assigneeName: isPrivateBoard ? task.assigneeName : matched ? matched.displayName : '',
        assigneePhoto: isPrivateBoard ? task.assigneePhoto : matched ? matched.photoURL : '',
        subtasks,
        links,
      });

      const movedNote =
        autoColumn !== task.column ? ` Moved to ${COLUMN_LABEL_MAP[autoColumn]}.` : '';
      onToast(`Task saved.${movedNote}`, 'success');
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save task.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTitleChange = (val: string) => {
    if (countWords(val) > MAX_TASK_TITLE_WORDS) {
      setTitle(clampWords(val, MAX_TASK_TITLE_WORDS, MAX_TASK_TITLE_CHARS));
      return;
    }
    setTitle(val.slice(0, MAX_TASK_TITLE_CHARS));
  };

  const handleNewSubtaskChange = (val: string) => {
    if (countWords(val) > MAX_SUBTASK_WORDS) {
      setNewSubtask(clampWords(val, MAX_SUBTASK_WORDS, MAX_SUBTASK_CHARS));
      return;
    }
    setNewSubtask(val.slice(0, MAX_SUBTASK_CHARS));
  };

  const handleAddSubtask = () => {
    const clean = clampWords(newSubtask, MAX_SUBTASK_WORDS, MAX_SUBTASK_CHARS);
    if (!clean || subtasks.length >= 20) return;
    setSubtasks([...subtasks, { id: generateShortId(8), title: clean, done: false }]);
    setNewSubtask('');
  };

  const handleToggleSubtask = (id: string) => {
    setSubtasks(subtasks.map((s) => (s.id === id ? { ...s, done: !s.done } : s)));
  };

  const handleAddLink = () => {
    const url = newLinkUrl.trim();
    if (!url || !isValidHttpUrl(url)) {
      onToast('Please enter a valid http(s) URL.', 'error');
      return;
    }
    if (links.length >= 10) return;
    const label = newLinkLabel.trim() || url.replace(/^https?:\/\//, '').slice(0, 60);
    setLinks([...links, { id: generateShortId(8), label, url }]);
    setNewLinkLabel('');
    setNewLinkUrl('');
  };

  const handlePostComment = async () => {
    if (!task) return;
    const clean = commentText.trim();
    if (!clean || postingComment) return;
    setPostingComment(true);
    try {
      await addComment(boardId, task.id, clean);
      setCommentText('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not post comment.', 'error');
    } finally {
      setPostingComment(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="absolute inset-0 bg-black/25 dark:bg-black/55 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <aside
        role="dialog"
        aria-label={isNew ? 'Create new task' : 'Edit task details'}
        className="relative w-full max-w-lg h-full bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] shadow-2xl flex flex-col animate-slide-in-right"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {isNew ? 'New task' : 'Task details'}
            </span>
            <span className="text-[11px] text-[var(--text-muted)] truncate">
              · {COLUMN_LABEL_MAP[autoColumn]}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {!isNew && task && (
              <button
                type="button"
                onClick={() => {
                  onDelete(task);
                  onClose();
                }}
                aria-label="Delete task"
                className="p-2 rounded-lg text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="p-2 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto cadence-scroll px-5 py-5 space-y-5">
          <div>
            <textarea
              autoFocus={isNew}
              rows={2}
              maxLength={MAX_TASK_TITLE_CHARS}
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                }
              }}
              placeholder="Task title (optional)"
              className="w-full font-display text-xl font-bold bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none resize-none leading-snug"
            />
            <div className="mt-1 flex justify-end">
              <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                {countWords(title)}/{MAX_TASK_TITLE_WORDS} words
              </span>
            </div>
          </div>

          {/* Core Controls Grid (Stage removed on creation; Assignee removed on private boards) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Priority
              </span>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityId)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] px-2.5 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#0D9488]/40"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>

            {!isPrivateBoard && (
              <label className="block">
                <span className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                  Assignee
                </span>
                <select
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] px-2.5 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#0D9488]/40"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block">
              <span className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Due date
              </span>
              <input
                type="date"
                value={dueDatePart}
                onChange={(e) => setDueDatePart(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#0D9488]/40"
              />
            </label>

            <label className="block">
              <div className="flex items-center justify-between mb-1">
                <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                  Due time
                </span>
                {(dueDatePart || dueTimePart) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDueDatePart('');
                      setDueTimePart('');
                    }}
                    className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <input
                type="time"
                value={dueTimePart}
                onChange={(e) => setDueTimePart(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#0D9488]/40"
              />
            </label>
          </div>

          {/* Read-Only Progress Bar (Subtasks-only) */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-[var(--text-secondary)]">Progress</span>
              <span className="font-mono tabular-nums text-[var(--text-primary)] font-medium">
                {computedProgress}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.09] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0D9488] dark:bg-[#2DD4BF] transition-[width] duration-200"
                style={{ width: `${computedProgress}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              {subtasks.length > 0
                ? `${subtasks.filter((s) => s.done).length} of ${subtasks.length} subtasks completed · auto-routed to ${COLUMN_LABEL_MAP[autoColumn]}`
                : `Add subtasks below to track progress · auto-routed to ${COLUMN_LABEL_MAP[autoColumn]}`}
            </p>
          </div>

          {/* Notes */}
          <label className="block">
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Notes</span>
            <textarea
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add context, links, or acceptance criteria…"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] p-3 resize-none focus:outline-none focus:ring-2 focus:ring-[#0D9488]/40"
            />
          </label>

          {/* Subtasks */}
          <div className="pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[var(--text-primary)]">Subtasks</span>
              <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                {subtasks.filter((s) => s.done).length}/{subtasks.length}
              </span>
            </div>

            <div className="space-y-1.5 mb-2.5">
              {subtasks.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center gap-2 group py-1 px-1.5 rounded-lg hover:bg-[var(--bg-hover)]"
                >
                  <button
                    type="button"
                    onClick={() => handleToggleSubtask(s.id)}
                    className="text-[#0D9488] dark:text-[#2DD4BF] cursor-pointer shrink-0"
                    aria-label={s.done ? 'Mark incomplete' : 'Mark complete'}
                  >
                    {s.done ? (
                      <CheckSquare className="w-4 h-4" />
                    ) : (
                      <Square className="w-4 h-4 text-[var(--text-muted)]" />
                    )}
                  </button>
                  <span
                    className={`flex-1 min-w-0 text-sm break-words ${
                      s.done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {s.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubtasks(subtasks.filter((item) => item.id !== s.id))}
                    className="opacity-0 group-hover:opacity-100 p-1 text-[var(--text-muted)] hover:text-rose-500 cursor-pointer shrink-0"
                    aria-label="Remove subtask"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-start gap-2">
                <textarea
                  rows={2}
                  maxLength={MAX_SUBTASK_CHARS}
                  value={newSubtask}
                  onChange={(e) => handleNewSubtaskChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleAddSubtask();
                    }
                  }}
                  placeholder="Add a subtask step…"
                  className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs text-[var(--text-primary)] px-2.5 py-2 resize-y focus:outline-none focus:ring-2 focus:ring-[#0D9488]/40"
                />
                <button
                  type="button"
                  onClick={handleAddSubtask}
                  className="px-2.5 py-2 rounded-lg text-xs font-medium bg-[var(--bg-hover)] text-[var(--text-primary)] hover:opacity-85 cursor-pointer inline-flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
              <div className="flex justify-end">
                <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                  {countWords(newSubtask)}/{MAX_SUBTASK_WORDS} words
                </span>
              </div>
            </div>
          </div>

          {/* Reference Links */}
          <div className="pt-2 border-t border-[var(--border-subtle)]">
            <div className="text-xs font-semibold text-[var(--text-primary)] mb-2 inline-flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              Reference links
            </div>

            {links.length > 0 && (
              <div className="space-y-1.5 mb-2.5">
                {links.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs"
                  >
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="text-[#0D9488] dark:text-[#2DD4BF] hover:underline truncate inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      {l.label}
                    </a>
                    <button
                      type="button"
                      onClick={() => setLinks(links.filter((x) => x.id !== l.id))}
                      className="text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                      aria-label="Remove link"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                maxLength={100}
                value={newLinkLabel}
                onChange={(e) => setNewLinkLabel(e.target.value)}
                placeholder="Label (optional)"
                className="sm:col-span-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs text-[var(--text-primary)] px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/40"
              />
              <input
                type="url"
                maxLength={500}
                value={newLinkUrl}
                onChange={(e) => setNewLinkUrl(e.target.value)}
                placeholder="https://…"
                className="sm:col-span-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs text-[var(--text-primary)] px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/40"
              />
              <button
                type="button"
                onClick={handleAddLink}
                className="sm:col-span-2 rounded-lg text-xs font-medium bg-[var(--bg-hover)] text-[var(--text-primary)] py-2 hover:opacity-85 cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>

          {/* Comments (existing tasks only) */}
          {!isNew && task && (
            <div className="pt-2 border-t border-[var(--border-subtle)]">
              <div className="text-xs font-semibold text-[var(--text-primary)] mb-2.5">
                Comments ({comments.length})
              </div>

              <div className="space-y-3 mb-3">
                {comments.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No comments yet.</p>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="flex gap-2.5 group">
                      <Avatar name={c.authorName} photoURL={c.authorPhoto} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {c.authorName}
                          </span>
                          {(c.authorId === currentUserId || isBoardOwner) && (
                            <button
                              type="button"
                              onClick={() => void deleteComment(boardId, task.id, c.id)}
                              className="opacity-0 group-hover:opacity-100 text-[11px] text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed mt-0.5 break-words">
                          {c.text}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={1000}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handlePostComment();
                    }
                  }}
                  placeholder="Write a comment…"
                  className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs text-[var(--text-primary)] px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/40"
                />
                <button
                  type="button"
                  disabled={!commentText.trim() || postingComment}
                  onClick={() => void handlePostComment()}
                  aria-label="Send comment"
                  className="p-2 rounded-lg bg-[var(--bg-hover)] text-[var(--text-primary)] hover:opacity-85 disabled:opacity-40 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Save Bar */}
        <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0D9488] dark:bg-[#2DD4BF] text-white dark:text-[#0D1114] hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
          >
            {saving ? 'Saving…' : isNew ? 'Create task' : 'Save changes'}
          </button>
        </div>
      </aside>
    </div>
  );
}
