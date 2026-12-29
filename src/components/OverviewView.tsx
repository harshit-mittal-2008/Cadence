import { useState } from 'react';
import { Calendar, CheckCircle2, Clock, Flag, Layers } from 'lucide-react';
import { formatDueDate, isTaskOverdue, todayIsoDate } from '../lib/utils';
import { COLUMNS, COLUMN_LABEL_MAP, type BoardTask } from '../types';

interface OverviewViewProps {
  tasks: BoardTask[];
  onSelectTask: (task: BoardTask) => void;
}

interface PieSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describePieSlice(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function PieChartCard({
  title,
  subtitle,
  slices,
  valueUnit,
}: {
  title: string;
  subtitle: string;
  slices: PieSlice[];
  valueUnit: string;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const nonZero = slices.filter((s) => s.value > 0);
  const cx = 74;
  const cy = 74;
  const radius = 62;

  let runningAngle = 0;
  const computedSlices = nonZero.map((s) => {
    const sweep = (s.value / total) * 360;
    const startAngle = runningAngle;
    const endAngle = runningAngle + sweep;
    runningAngle = endAngle;
    return { ...s, startAngle, endAngle };
  });

  const hoveredSlice = hoveredId ? slices.find((s) => s.id === hoveredId) : null;

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col">
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">{title}</h2>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{subtitle}</p>
        </div>
        <span className="font-mono tabular-nums text-[11px] text-[var(--text-muted)] whitespace-nowrap shrink-0">
          {hoveredSlice
            ? `${hoveredSlice.label}: ${hoveredSlice.value}`
            : `${total} ${valueUnit}`}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6 flex-1">
        {/* SVG Pie Chart with crisp outer and slice boundaries */}
        <div className="shrink-0">
          <svg
            viewBox="0 0 148 148"
            className="w-36 h-36 overflow-visible"
            role="img"
            aria-label={title}
          >
            {/* Outer subtle boundary frame */}
            <circle
              cx={cx}
              cy={cy}
              r={radius + 2}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth="1.5"
            />

            {total === 0 ? (
              <>
                <circle
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="var(--bg-subtle)"
                  stroke="var(--border-subtle)"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                <text
                  x={cx}
                  y={cy + 4}
                  textAnchor="middle"
                  className="fill-[var(--text-muted)] text-[11px]"
                >
                  No data
                </text>
              </>
            ) : computedSlices.length === 1 ? (
              <circle
                cx={cx}
                cy={cy}
                r={radius}
                fill={computedSlices[0].color}
                stroke="var(--bg-surface)"
                strokeWidth="2.5"
                onMouseEnter={() => setHoveredId(computedSlices[0].id)}
                onMouseLeave={() => setHoveredId(null)}
                className="transition-transform duration-150 cursor-pointer"
              />
            ) : (
              computedSlices.map((slice) => {
                const isActive = hoveredId === slice.id;
                const dimmed = hoveredId !== null && !isActive;
                return (
                  <path
                    key={slice.id}
                    d={describePieSlice(cx, cy, radius, slice.startAngle, slice.endAngle)}
                    fill={slice.color}
                    stroke="var(--bg-surface)"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    opacity={dimmed ? 0.45 : 1}
                    style={{
                      transformOrigin: `${cx}px ${cy}px`,
                      transform: isActive ? 'scale(1.04)' : 'scale(1)',
                    }}
                    onMouseEnter={() => setHoveredId(slice.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    className="transition-all duration-150 cursor-pointer"
                  />
                );
              })
            )}
          </svg>
        </div>

        {/* Clean Legend */}
        <div className="flex-1 w-full space-y-2.5 min-w-0">
          {slices.map((s) => {
            const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
            const isActive = hoveredId === s.id;
            return (
              <div
                key={s.id}
                onMouseEnter={() => setHoveredId(s.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-xs transition-colors ${
                  isActive ? 'bg-[var(--bg-hover)]' : ''
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/20"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="font-medium text-[var(--text-primary)] truncate">{s.label}</span>
                </span>
                <span className="font-mono tabular-nums text-[var(--text-muted)] whitespace-nowrap shrink-0">
                  {s.value} · {pct}%
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function OverviewView({ tasks, onSelectTask }: OverviewViewProps) {
  const total = tasks.length;
  const completedCount = tasks.filter((t) => t.column === 'completed').length;
  const inProgressCount = tasks.filter((t) => t.column === 'in_progress').length;
  const today = todayIsoDate();
  const overdueOrToday = tasks.filter(
    (t) =>
      t.column !== 'completed' &&
      t.dueDate &&
      (isTaskOverdue(t.dueDate) || t.dueDate.slice(0, 10) === today),
  ).length;
  const completionPct = total > 0 ? Math.round((completedCount / total) * 100) : 0;

  const upcoming = [...tasks]
    .filter((t) => t.column !== 'completed' && t.dueDate)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 6);

  const stageSlices: PieSlice[] = COLUMNS.map((col) => ({
    id: col.id,
    label: col.label,
    value: tasks.filter((t) => t.column === col.id).length,
    color: col.dotVar,
  }));

  const openTasks = tasks.filter((t) => t.column !== 'completed');
  const prioritySlices: PieSlice[] = [
    {
      id: 'high',
      label: 'High priority',
      value: openTasks.filter((t) => t.priority === 'high').length,
      color: '#E11D48',
    },
    {
      id: 'medium',
      label: 'Medium priority',
      value: openTasks.filter((t) => t.priority === 'medium').length,
      color: '#F59E0B',
    },
    {
      id: 'low',
      label: 'Low priority',
      value: openTasks.filter((t) => t.priority === 'low').length,
      color: '#0D9488',
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-2">
            <span>Total tasks</span>
            <Layers className="w-4 h-4" />
          </div>
          <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
            {total}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-2">
            <span>Completion rate</span>
            <CheckCircle2 className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF]" />
          </div>
          <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
            {completionPct}%
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.1] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#0D9488] dark:bg-[#2DD4BF] transition-[width] duration-200"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-2">
            <span>In progress</span>
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
            {inProgressCount}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-2">
            <span>Due today or overdue</span>
            <Flag className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
            {overdueOrToday}
          </div>
        </div>
      </div>

      {/* Side-by-side Pie Charts with separation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PieChartCard
          title="Tasks by stage"
          subtitle="All tasks grouped by column"
          slices={stageSlices}
          valueUnit="total"
        />
        <PieChartCard
          title="Priority breakdown"
          subtitle="Open tasks by urgency"
          slices={prioritySlices}
          valueUnit="open"
        />
      </div>

      {/* Upcoming Deadlines */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Upcoming deadlines
          </h2>
          <Calendar className="w-4 h-4 text-[var(--text-muted)]" />
        </div>

        {upcoming.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-8 text-center">
            No open tasks have due dates assigned yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {upcoming.map((task) => {
              const due = formatDueDate(task.dueDate);
              const urgent = due && (due.isToday || due.isOverdue);
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onSelectTask(task)}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-hover)] -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {task.title}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {COLUMN_LABEL_MAP[task.column]}
                      {task.assigneeName ? ` · ${task.assigneeName}` : ''}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-mono tabular-nums whitespace-nowrap shrink-0 ${
                      urgent
                        ? 'text-rose-700 dark:text-rose-300 font-medium'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {due?.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
