import { useState, useRef, useEffect } from 'react';
import {
  Calendar,
  CheckSquare,
  Flag,
  Link2,
  MessageSquare,
  MoreHorizontal,
  ArrowRight,
  Square,
  Trash2,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { formatDueDate } from '../lib/utils';
import { COLUMNS, type BoardTask, type ColumnId, type PriorityId } from '../types';

interface TaskCardProps {
  task: BoardTask;
  isDragging: boolean;
  onDragStart: (taskId: string) => void;
  onDragEnd: () => void;
  onClick: (task: BoardTask) => void;
  onQuickMove: (task: BoardTask, targetColumn: ColumnId) => void;
  onToggleSubtask: (task: BoardTask, subtaskId: string) => void;
  onDelete: (task: BoardTask) => void;
}

const PRIORITY_STYLE: Record<PriorityId, { text: string; label: string }> = {
  low: { text: 'text-teal-700 dark:text-teal-400', label: 'Low' },
  medium: { text: 'text-amber-700 dark:text-amber-400', label: 'Medium' },
  high: { text: 'text-rose-700 dark:text-rose-400', label: 'High' },
};

export function TaskCard({
  task,
  isDragging,
  onDragStart,
  onDragEnd,
  onClick,
  onQuickMove,
  onToggleSubtask,
  onDelete,
}: TaskCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const prio = PRIORITY_STYLE[task.priority];
  const due = formatDueDate(task.dueDate);
  const subtasksDone = task.subtasks.filter((s) => s.done).length;
  const showDueAlert = due && (due.isToday || due.isOverdue) && task.column !== 'completed';

  return (
    <article
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', task.id);
        e.dataTransfer.effectAllowed = 'move';
        onDragStart(task.id);
      }}
      onDragEnd={onDragEnd}
      onClick={() => onClick(task)}
      className={`group relative rounded-xl bg-[var(--bg-surface)] border transition-all duration-150 cursor-pointer select-none overflow-visible ${
        task.priority === 'high' && task.column !== 'completed'
          ? 'border-t-2 border-t-rose-500/80 border-x-[var(--border-subtle)] border-b-[var(--border-subtle)]'
          : 'border-[var(--border-subtle)]'
      } ${
        isDragging
          ? 'opacity-65 scale-[1.02] rotate-[1.8deg] shadow-[0_18px_36px_-12px_rgba(15,23,42,0.28)] dark:shadow-[0_18px_36px_-12px_rgba(0,0,0,0.7)] ring-2 ring-[#0D9488]/40 dark:ring-[#2DD4BF]/40 z-20'
          : 'hover:border-[var(--border-strong)] hover:-translate-y-[1px] hover:shadow-[0_8px_20px_-14px_rgba(15,23,42,0.22)] dark:hover:shadow-[0_8px_20px_-14px_rgba(0,0,0,0.65)]'
      }`}
    >
      <div className="p-3.5">
        {/* Top Row: Priority & Quick Action Menu */}
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${prio.text}`}>
            <Flag className="w-3 h-3 shrink-0" />
            {prio.label}
          </span>

          <div
            ref={menuRef}
            className="relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Task actions"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="w-6 h-6 rounded-md inline-flex items-center justify-center text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-all cursor-pointer"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-7 w-44 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-lg py-1.5 z-30 animate-fade-up">
                <div className="px-3 py-1 text-[11px] font-medium text-[var(--text-muted)]">Move to</div>
                {COLUMNS.filter((c) => c.id !== task.column).map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onQuickMove(task, col.id);
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
                  >
                    <ArrowRight className="w-3 h-3 text-[var(--text-muted)]" />
                    {col.label}
                  </button>
                ))}
                <div className="my-1 border-t border-[var(--border-subtle)]" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete(task);
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Delete task
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Title & Note */}
        <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)] leading-snug mb-1 break-words">
          {task.title}
        </h3>
        {task.description && (
          <p className="text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2 mb-2.5 break-words">
            {task.description}
          </p>
        )}

        {/* Inline Interactive Subtasks (indented from title, single-line truncated) */}
        {task.subtasks.length > 0 && (
          <div
            className="pl-3 mb-2.5 space-y-1"
            onClick={(e) => e.stopPropagation()}
          >
            {task.subtasks.map((s) => (
              <div
                key={s.id}
                className="flex items-center gap-1.5 min-w-0 py-0.5 px-1 -ml-1 rounded-md hover:bg-[var(--bg-hover)] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onToggleSubtask(task, s.id)}
                  aria-label={s.done ? `Mark "${s.title}" incomplete` : `Mark "${s.title}" complete`}
                  className="text-[#0D9488] dark:text-[#2DD4BF] cursor-pointer shrink-0 flex items-center justify-center"
                >
                  {s.done ? (
                    <CheckSquare className="w-3.5 h-3.5" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  )}
                </button>
                <span
                  onClick={() => onToggleSubtask(task, s.id)}
                  title={s.title}
                  className={`flex-1 min-w-0 text-xs truncate whitespace-nowrap cursor-pointer ${
                    s.done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {s.title}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Progress Bar */}
        <div className={task.description || task.subtasks.length > 0 ? '' : 'mt-2.5'}>
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] mb-1">
            <span>Progress</span>
            <span className="font-mono tabular-nums font-medium text-[var(--text-secondary)]">
              {task.progress}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.09] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#0D9488] dark:bg-[#2DD4BF] transition-[width] duration-200"
              style={{ width: `${Math.max(0, Math.min(100, task.progress))}%` }}
            />
          </div>
        </div>

        {/* Footer Metadata Row */}
        <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
            {due && (
              <span
                className={`inline-flex items-center gap-1 whitespace-nowrap ${
                  showDueAlert
                    ? 'text-rose-700 dark:text-rose-300 font-medium bg-rose-500/10 px-1.5 py-0.5 rounded'
                    : ''
                }`}
              >
                <Calendar className="w-3 h-3 shrink-0" />
                {due.label}
              </span>
            )}
            {task.subtasks.length > 0 && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <CheckSquare className="w-3 h-3 shrink-0" />
                {subtasksDone}/{task.subtasks.length}
              </span>
            )}
            {task.links.length > 0 && (
              <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
                <Link2 className="w-3 h-3 shrink-0" />
                {task.links.length}
              </span>
            )}
            {task.commentCount > 0 && (
              <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
                <MessageSquare className="w-3 h-3 shrink-0" />
                {task.commentCount}
              </span>
            )}
          </div>

          {task.assigneeName && (
            <Avatar
              name={task.assigneeName}
              photoURL={task.assigneePhoto}
              size="xs"
              title={`Assigned to ${task.assigneeName}`}
            />
          )}
        </div>
      </div>
    </article>
  );
}
