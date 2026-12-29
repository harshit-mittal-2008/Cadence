import { Flag, MessageSquare, CheckSquare, Trash2 } from 'lucide-react';
import { Avatar } from './Avatar';
import { formatDueDate } from '../lib/utils';
import { COLUMNS, COLUMN_LABEL_MAP, type BoardTask, type PriorityId } from '../types';

interface ListViewProps {
  tasks: BoardTask[];
  onSelectTask: (task: BoardTask) => void;
  onDeleteTask: (task: BoardTask) => void;
}

const PRIORITY_STYLE: Record<PriorityId, { text: string; label: string }> = {
  low: { text: 'text-teal-700 dark:text-teal-400', label: 'Low' },
  medium: { text: 'text-amber-700 dark:text-amber-400', label: 'Medium' },
  high: { text: 'text-rose-700 dark:text-rose-400', label: 'High' },
};

export function ListView({ tasks, onSelectTask, onDeleteTask }: ListViewProps) {
  if (tasks.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-14 text-center">
        <p className="text-sm font-medium text-[var(--text-primary)] mb-1">No matching tasks</p>
        <p className="text-xs text-[var(--text-muted)]">
          Try clearing your search or filters, or create a new task above.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="overflow-x-auto cadence-scroll">
        <table className="w-full text-left border-collapse min-w-[760px]">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[12px] font-medium text-[var(--text-muted)] bg-[var(--bg-subtle)]">
              <th className="py-2.5 px-4">Task</th>
              <th className="py-2.5 px-3 w-36">Stage</th>
              <th className="py-2.5 px-3 w-28">Priority</th>
              <th className="py-2.5 px-3 w-28">Due</th>
              <th className="py-2.5 px-3 w-36">Progress</th>
              <th className="py-2.5 px-3 w-32">Assignee</th>
              <th className="py-2.5 px-3 w-12 text-right" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
            {tasks.map((task) => {
              const prio = PRIORITY_STYLE[task.priority];
              const due = formatDueDate(task.dueDate);
              const showDueAlert = due && (due.isToday || due.isOverdue) && task.column !== 'completed';
              const doneSubs = task.subtasks.filter((s) => s.done).length;

              return (
                <tr
                  key={task.id}
                  onClick={() => onSelectTask(task)}
                  className="hover:bg-[var(--bg-hover)] transition-colors cursor-pointer group"
                >
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-[var(--text-primary)] leading-snug">
                      {task.title}
                    </div>
                    <div className="flex items-center gap-2.5 mt-0.5 text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
                      {task.subtasks.length > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <CheckSquare className="w-3 h-3" />
                          {doneSubs}/{task.subtasks.length}
                        </span>
                      )}
                      {task.commentCount > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="w-3 h-3" />
                          {task.commentCount}
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="py-2.5 px-3">
                    {(() => {
                      const colMeta = COLUMNS.find((c) => c.id === task.column);
                      return (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
                          <span
                            aria-hidden="true"
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: colMeta?.dotVar || 'var(--text-muted)' }}
                          />
                          {COLUMN_LABEL_MAP[task.column]}
                        </span>
                      );
                    })()}
                  </td>

                  <td className="py-2.5 px-3">
                    <span className={`inline-flex items-center gap-1 text-xs font-medium ${prio.text}`}>
                      <Flag className="w-3 h-3" />
                      {prio.label}
                    </span>
                  </td>

                  <td className="py-2.5 px-3 font-mono tabular-nums text-xs">
                    {due ? (
                      <span
                        className={
                          showDueAlert
                            ? 'text-rose-700 dark:text-rose-300 font-medium'
                            : 'text-[var(--text-secondary)]'
                        }
                      >
                        {due.label}
                      </span>
                    ) : (
                      <span className="text-[var(--text-muted)]">—</span>
                    )}
                  </td>

                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.1] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0D9488] dark:bg-[#2DD4BF]"
                          style={{ width: `${task.progress}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] w-8 text-right">
                        {task.progress}%
                      </span>
                    </div>
                  </td>

                  <td className="py-2.5 px-3">
                    {task.assigneeName ? (
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar name={task.assigneeName} photoURL={task.assigneePhoto} size="xs" />
                        <span className="text-xs text-[var(--text-secondary)] truncate">
                          {task.assigneeName}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-[var(--text-muted)]">Unassigned</span>
                    )}
                  </td>

                  <td className="py-2.5 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      aria-label={`Delete ${task.title}`}
                      onClick={() => onDeleteTask(task)}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
