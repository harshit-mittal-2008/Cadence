import { useState } from 'react';
import { TaskCard } from './TaskCard';
import { COLUMNS, type BoardTask, type ColumnId } from '../types';

interface KanbanBoardProps {
  tasks: BoardTask[];
  loading: boolean;
  priorityFiltered?: boolean;
  onClearPriorityFilter?: () => void;
  onSelectTask: (task: BoardTask) => void;
  onMoveTask: (task: BoardTask, targetColumn: ColumnId) => void;
  onToggleSubtask: (task: BoardTask, subtaskId: string) => void;
  onDeleteTask: (task: BoardTask) => void;
}

export function KanbanBoard({
  tasks,
  loading,
  priorityFiltered = false,
  onClearPriorityFilter,
  onSelectTask,
  onMoveTask,
  onToggleSubtask,
  onDeleteTask,
}: KanbanBoardProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [overColumn, setOverColumn] = useState<ColumnId | null>(null);

  const handleDrop = (colId: ColumnId, e: React.DragEvent) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggedId;
    setOverColumn(null);
    setDraggedId(null);
    if (!taskId) return;
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.column === colId) return;
    onMoveTask(task, colId);
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {COLUMNS.map((col) => (
          <div
            key={col.id}
            className="rounded-2xl p-3 flex flex-col gap-3 min-h-[320px]"
            style={{ backgroundColor: col.bgVar }}
          >
            <div className="flex items-center justify-between px-1 py-1">
              <span className="h-4 w-24 rounded bg-black/10 dark:bg-white/10 animate-pulse" />
              <span className="h-4 w-5 rounded bg-black/10 dark:bg-white/10 animate-pulse" />
            </div>
            <div className="h-28 rounded-xl bg-[var(--bg-surface)]/80 animate-pulse" />
            <div className="h-24 rounded-xl bg-[var(--bg-surface)]/80 animate-pulse" />
          </div>
        ))}
      </div>
    );
  }

  const visibleColumns = priorityFiltered
    ? COLUMNS.filter((col) => tasks.some((t) => t.column === col.id))
    : COLUMNS;

  if (priorityFiltered && visibleColumns.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-12 text-center">
        <p className="text-sm font-medium text-[var(--text-primary)] mb-1">
          No tasks match this priority
        </p>
        <p className="text-xs text-[var(--text-muted)] mb-4">
          Try switching back to all priorities to see every column and task.
        </p>
        {onClearPriorityFilter && (
          <button
            type="button"
            onClick={onClearPriorityFilter}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#0D9488] dark:bg-[#2DD4BF] text-white dark:text-[#0D1114] hover:opacity-90 transition-opacity cursor-pointer"
          >
            Show all priorities
          </button>
        )}
      </div>
    );
  }

  const gridClass =
    visibleColumns.length === 1
      ? 'grid grid-cols-1 max-w-md gap-4 items-start pb-6'
      : visibleColumns.length === 2
        ? 'grid grid-cols-1 md:grid-cols-2 gap-4 items-start pb-6'
        : visibleColumns.length === 3
          ? 'grid grid-cols-1 md:grid-cols-3 gap-4 items-start pb-6'
          : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start pb-6';

  return (
    <div className={gridClass}>
      {visibleColumns.map((col) => {
        const colTasks = tasks.filter((t) => t.column === col.id);
        const isOver = overColumn === col.id;

        return (
          <section
            key={col.id}
            aria-label={`${col.label} column`}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (overColumn !== col.id) setOverColumn(col.id);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setOverColumn(null);
              }
            }}
            onDrop={(e) => handleDrop(col.id, e)}
            style={{ backgroundColor: col.bgVar }}
            className={`rounded-2xl p-3 flex flex-col gap-2.5 min-h-[260px] transition-all duration-150 ${
              isOver
                ? 'ring-2 ring-[#0D9488] dark:ring-[#2DD4BF] ring-offset-2 ring-offset-[var(--bg-canvas)]'
                : 'ring-0'
            }`}
          >
            {/* Column Header */}
            <div className="flex items-center justify-between gap-2 px-1 pt-0.5 pb-1">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-display text-[13.5px] font-semibold text-[var(--text-primary)] whitespace-nowrap">
                  {col.label}
                </h2>
                <span className="font-mono tabular-nums text-xs text-[var(--text-muted)]">
                  {colTasks.length}
                </span>
              </div>
            </div>

            {/* Cards */}
            <div className="flex flex-col gap-2.5">
              {colTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  isDragging={draggedId === task.id}
                  onDragStart={setDraggedId}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setOverColumn(null);
                  }}
                  onClick={onSelectTask}
                  onQuickMove={onMoveTask}
                  onToggleSubtask={onToggleSubtask}
                  onDelete={onDeleteTask}
                />
              ))}

              {/* Drop zone hint when dragging over empty or populated column */}
              {isOver && (
                <div className="h-14 rounded-xl border-2 border-dashed border-[#0D9488]/60 dark:border-[#2DD4BF]/60 bg-[#0D9488]/5 dark:bg-[#2DD4BF]/5 flex items-center justify-center text-xs font-medium text-[#0F766E] dark:text-[#5EEAD4]">
                  Drop in {col.label}
                </div>
              )}

              {/* Empty state */}
              {colTasks.length === 0 && !isOver && (
                <div className="rounded-xl border border-dashed border-[var(--border-strong)]/70 px-3 py-6 text-center">
                  <p className="text-xs text-[var(--text-muted)]">{col.description}</p>
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
