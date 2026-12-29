import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type ColumnId = 'backlog' | 'todo' | 'in_progress' | 'completed';
type PriorityId = 'low' | 'medium' | 'high';

interface BoardTaskSnapshot {
  id: string;
  title: string;
  description: string;
  column: ColumnId;
  priority: PriorityId;
  progress: number;
  dueDate: string;
  assigneeId: string;
  assigneeName: string;
  subtasksDone: number;
  subtasksTotal: number;
}

interface BoardMemberSnapshot {
  uid: string;
  displayName: string;
  role: string;
}

interface ChatHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

interface ValidatedToolAction {
  type: 'createTask' | 'moveTask' | 'updateTask' | 'deleteTask';
  payload: Record<string, unknown>;
  summary: string;
}

const VALID_COLUMNS = new Set<ColumnId>(['backlog', 'todo', 'in_progress', 'completed']);
const VALID_PRIORITIES = new Set<PriorityId>(['low', 'medium', 'high']);

const COLUMN_LABELS: Record<ColumnId, string> = {
  backlog: 'Backlog',
  todo: 'To Do',
  in_progress: 'In Progress',
  completed: 'Completed',
};

const DATE_OR_DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const boardTools = [
  {
    type: 'function' as const,
    name: 'createTask',
    description:
      'Create a new Kanban task on the current board. Stage is automatically assigned from progress and overdue date/time.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Concise task title (optional, defaults to Untitled task).' },
        priority: {
          type: 'string',
          enum: ['low', 'medium', 'high'],
          description: 'Priority level (defaults to medium).',
        },
        description: { type: 'string', description: 'Short helpful description or note.' },
        dueDate: {
          type: 'string',
          description: 'Optional due date in YYYY-MM-DD or YYYY-MM-DDTHH:mm (24h local time) format.',
        },
        assigneeId: { type: 'string', description: 'Optional UID of a team member (only for team boards).' },
        subtasks: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional list of subtask checklist titles (up to 6).',
        },
      },
      required: ['title'],
    },
  },
  {
    type: 'function' as const,
    name: 'moveTask',
    description:
      'Move an existing task to another column (backlog, todo, in_progress, completed).',
    parameters: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Exact task ID from the board snapshot.' },
        taskTitle: { type: 'string', description: 'Fallback task title.' },
        targetColumn: {
          type: 'string',
          enum: ['backlog', 'todo', 'in_progress', 'completed'],
        },
      },
      required: ['targetColumn'],
    },
  },
  {
    type: 'function' as const,
    name: 'updateTask',
    description:
      'Update fields on an existing task (title, description, priority, dueDate as YYYY-MM-DD or YYYY-MM-DDTHH:mm, or assigneeId).',
    parameters: {
      type: 'object',
      properties: {
        taskId: { type: 'string' },
        taskTitle: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        priority: { type: 'string', enum: ['low', 'medium', 'high'] },
        dueDate: {
          type: 'string',
          description: 'YYYY-MM-DD, YYYY-MM-DDTHH:mm, or empty string to clear.',
        },
        assigneeId: { type: 'string' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'deleteTask',
    description: 'Delete an existing task ONLY when explicitly asked to remove or delete it.',
    parameters: {
      type: 'object',
      properties: {
        taskId: { type: 'string' },
        taskTitle: { type: 'string' },
      },
    },
  },
];

function clampStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function findMatchingTask(
  tasks: BoardTaskSnapshot[],
  taskId: unknown,
  taskTitle: unknown,
): BoardTaskSnapshot | undefined {
  if (typeof taskId === 'string' && taskId.trim()) {
    const exact = tasks.find((t) => t.id === taskId.trim());
    if (exact) return exact;
  }
  if (typeof taskTitle === 'string' && taskTitle.trim()) {
    const q = taskTitle.trim().toLowerCase();
    return (
      tasks.find((t) => t.title.toLowerCase() === q) ||
      tasks.find((t) => t.title.toLowerCase().includes(q))
    );
  }
  return undefined;
}

function parseToolAction(
  name: string,
  rawArgs: Record<string, unknown>,
  tasks: BoardTaskSnapshot[],
  members: BoardMemberSnapshot[],
  boardType: 'personal' | 'team',
): { action: ValidatedToolAction | null; result: Record<string, unknown> } {
  const memberIds = new Set(members.map((m) => m.uid));

  if (name === 'createTask') {
    const title = clampStr(rawArgs.title, 1500) || 'Untitled task';
    const rawPrio = String(rawArgs.priority ?? 'medium') as PriorityId;
    const priority: PriorityId = VALID_PRIORITIES.has(rawPrio) ? rawPrio : 'medium';
    const description = clampStr(rawArgs.description, 2000);
    const rawDate = clampStr(rawArgs.dueDate, 20);
    const dueDate = DATE_OR_DATETIME_PATTERN.test(rawDate) ? rawDate : '';
    const rawAssignee = boardType === 'team' ? clampStr(rawArgs.assigneeId, 128) : '';
    const assigneeId = memberIds.has(rawAssignee) ? rawAssignee : '';
    const subtasks = Array.isArray(rawArgs.subtasks)
      ? rawArgs.subtasks
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .slice(0, 6)
          .map((s) => s.trim().slice(0, 4000))
      : [];

    const summary = dueDate ? `Create "${title}" (due ${dueDate.replace('T', ' ')})` : `Create "${title}"`;
    return {
      action: {
        type: 'createTask',
        payload: { title, priority, description, dueDate, assigneeId, subtasks },
        summary,
      },
      result: { ok: true, action: 'createTask', title, priority, dueDate },
    };
  }

  if (name === 'moveTask') {
    const target = findMatchingTask(tasks, rawArgs.taskId, rawArgs.taskTitle);
    const rawCol = String(rawArgs.targetColumn ?? '') as ColumnId;
    if (!target) {
      return { action: null, result: { ok: false, error: 'Task not found on this board.' } };
    }
    if (!VALID_COLUMNS.has(rawCol)) {
      return { action: null, result: { ok: false, error: 'Invalid destination column.' } };
    }
    const summary = `Move "${target.title}" to ${COLUMN_LABELS[rawCol]}`;
    return {
      action: {
        type: 'moveTask',
        payload: { taskId: target.id, targetColumn: rawCol },
        summary,
      },
      result: { ok: true, action: 'moveTask', taskId: target.id, title: target.title, targetColumn: rawCol },
    };
  }

  if (name === 'updateTask') {
    const target = findMatchingTask(tasks, rawArgs.taskId, rawArgs.taskTitle);
    if (!target) {
      return { action: null, result: { ok: false, error: 'Task not found on this board.' } };
    }
    const updates: Record<string, unknown> = {};
    const changedLabels: string[] = [];

    if (typeof rawArgs.title === 'string') {
      updates.title = clampStr(rawArgs.title, 1500) || 'Untitled task';
      changedLabels.push('title');
    }
    if (typeof rawArgs.description === 'string') {
      updates.description = clampStr(rawArgs.description, 2000);
      changedLabels.push('notes');
    }
    if (typeof rawArgs.priority === 'string' && VALID_PRIORITIES.has(rawArgs.priority as PriorityId)) {
      updates.priority = rawArgs.priority;
      changedLabels.push(`priority → ${rawArgs.priority}`);
    }
    if (typeof rawArgs.dueDate === 'string') {
      const d = rawArgs.dueDate.trim();
      if (d === '' || DATE_OR_DATETIME_PATTERN.test(d)) {
        updates.dueDate = d;
        changedLabels.push(d ? `due ${d.replace('T', ' ')}` : 'cleared due date');
      }
    }
    if (boardType === 'team' && typeof rawArgs.assigneeId === 'string') {
      const aid = rawArgs.assigneeId.trim();
      if (aid === '' || memberIds.has(aid)) {
        updates.assigneeId = aid;
        changedLabels.push(aid ? 'reassigned' : 'unassigned');
      }
    }

    if (changedLabels.length === 0) {
      return { action: null, result: { ok: false, error: 'No valid fields provided.' } };
    }

    const summary = `Update "${target.title}" (${changedLabels.join(', ')})`;
    return {
      action: {
        type: 'updateTask',
        payload: { taskId: target.id, updates },
        summary,
      },
      result: { ok: true, action: 'updateTask', taskId: target.id, title: target.title, updates },
    };
  }

  if (name === 'deleteTask') {
    const target = findMatchingTask(tasks, rawArgs.taskId, rawArgs.taskTitle);
    if (!target) {
      return { action: null, result: { ok: false, error: 'Task not found on this board.' } };
    }
    const summary = `Delete "${target.title}"`;
    return {
      action: {
        type: 'deleteTask',
        payload: { taskId: target.id },
        summary,
      },
      result: { ok: true, action: 'deleteTask', taskId: target.id, title: target.title },
    };
  }

  return { action: null, result: { ok: false, error: `Unknown tool: ${name}` } };
}

function buildSystemInstruction(
  boardTitle: string,
  boardType: 'personal' | 'team',
  nowLocal: string,
  tasks: BoardTaskSnapshot[],
  members: BoardMemberSnapshot[],
): string {
  const memberList =
    boardType === 'team' && members.length
      ? members.map((m) => `${m.displayName} (${m.uid})`).join(', ')
      : 'Solo private board';

  const taskSummary = tasks.length
    ? tasks
        .slice(0, 60)
        .map(
          (t) =>
            `[${COLUMN_LABELS[t.column]}] id=${t.id} "${t.title}" (${t.priority}, ${t.progress}%` +
            (t.dueDate ? `, due ${t.dueDate.replace('T', ' ')}` : '') +
            (t.subtasksTotal > 0 ? `, ${t.subtasksDone}/${t.subtasksTotal} sub` : '') +
            ')',
        )
        .join('\n')
    : '(empty)';

  return [
    `Cadence board "${boardTitle}" (${boardType}). Now: ${nowLocal}.`,
    `Members: ${memberList}.`,
    `Tasks:\n${taskSummary}`,
    'Rules: Be brief and direct. Progress comes solely from subtasks (100% -> Completed, 1-99% -> In Progress, 0% -> To Do, overdue date/time -> Backlog). Call tools immediately for add/move/update/delete commands using exact task IDs.',
  ].join('\n');
}

function needsFollowUpAnswer(userMessage: string): boolean {
  const lower = userMessage.toLowerCase();
  if (lower.includes('?')) return true;
  return /\b(summarize|summary|explain|why|which|what|who|how|list|show|tell me|compare|recommend)\b/.test(
    lower,
  );
}

const FAST_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODEL = 'gemini-helium';

function isNonRetryableApiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('403') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED')
  );
}

async function runFastInteraction(params: {
  input: Parameters<typeof ai.interactions.create>[0]['input'];
  system_instruction: string;
}) {
  try {
    return await ai.interactions.create({
      model: FAST_MODEL,
      input: params.input,
      system_instruction: params.system_instruction,
      tools: boardTools,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });
  } catch (err) {
    if (isNonRetryableApiError(err)) throw err;
    console.warn(
      `Primary model (${FAST_MODEL}) failed, falling back to ${FALLBACK_MODEL}:`,
      err instanceof Error ? err.message : String(err),
    );
    return await ai.interactions.create({
      model: FALLBACK_MODEL,
      input: params.input,
      system_instruction: params.system_instruction,
      tools: boardTools,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/chat', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.',
        });
        return;
      }

      const body = req.body ?? {};
      const message = clampStr(body.message, 2000);
      if (!message) {
        res.status(400).json({ error: 'Please enter a message.' });
        return;
      }

      const boardTitle = clampStr(body.boardTitle, 80) || 'My Board';
      const boardType: 'personal' | 'team' = body.boardType === 'team' ? 'team' : 'personal';
      const nowLocal = clampStr(body.nowLocal || body.todayIso, 32) || new Date().toISOString().slice(0, 16);

      const tasks: BoardTaskSnapshot[] = Array.isArray(body.tasks)
        ? body.tasks.slice(0, 80).map((t: Record<string, unknown>) => ({
            id: clampStr(t.id, 128),
            title: clampStr(t.title, 1500),
            description: clampStr(t.description, 200),
            column: VALID_COLUMNS.has(t.column as ColumnId) ? (t.column as ColumnId) : 'todo',
            priority: VALID_PRIORITIES.has(t.priority as PriorityId) ? (t.priority as PriorityId) : 'medium',
            progress: typeof t.progress === 'number' ? Math.max(0, Math.min(100, Math.round(t.progress))) : 0,
            dueDate: clampStr(t.dueDate, 20),
            assigneeId: clampStr(t.assigneeId, 128),
            assigneeName: clampStr(t.assigneeName, 80),
            subtasksDone: typeof t.subtasksDone === 'number' ? t.subtasksDone : 0,
            subtasksTotal: typeof t.subtasksTotal === 'number' ? t.subtasksTotal : 0,
          }))
        : [];

      const members: BoardMemberSnapshot[] = Array.isArray(body.members)
        ? body.members.slice(0, 25).map((m: Record<string, unknown>) => ({
            uid: clampStr(m.uid, 128),
            displayName: clampStr(m.displayName, 80) || 'Member',
            role: clampStr(m.role, 20) || 'editor',
          }))
        : [];

      const history: ChatHistoryItem[] = Array.isArray(body.history)
        ? body.history
            .slice(-6)
            .filter(
              (h: Record<string, unknown>) =>
                (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string' && h.content.trim(),
            )
            .map((h: Record<string, unknown>) => ({
              role: h.role as 'user' | 'assistant',
              content: clampStr(h.content, 600),
            }))
        : [];

      const systemInstruction = buildSystemInstruction(boardTitle, boardType, nowLocal, tasks, members);

      const historyPrompt =
        history.length > 0
          ? `Recent:\n${history.map((h) => `${h.role === 'user' ? 'U' : 'A'}: ${h.content}`).join('\n')}\n\nU: ${message}`
          : message;

      // Fast path: gemini-3.5-flash-lite with minimal (no) thinking for near-instant responses
      const turn1 = await runFastInteraction({
        input: historyPrompt,
        system_instruction: systemInstruction,
      });

      const functionCalls = (turn1.steps ?? []).filter(
        (step): step is Extract<typeof step, { type: 'function_call' }> => step.type === 'function_call',
      );

      const validatedActions: ValidatedToolAction[] = [];

      if (functionCalls.length > 0) {
        const resultSteps = functionCalls.slice(0, 12).map((call) => {
          const argsObj =
            call.arguments && typeof call.arguments === 'object'
              ? (call.arguments as Record<string, unknown>)
              : {};
          const parsed = parseToolAction(call.name, argsObj, tasks, members, boardType);
          if (parsed.action) {
            validatedActions.push(parsed.action);
          }
          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(parsed.result),
          };
        });

        // Fast single-hop return for pure command prompts — avoids a slow 2nd LLM round-trip!
        const inlineText = turn1.output_text?.trim();
        if (!needsFollowUpAnswer(message) && validatedActions.length > 0) {
          const reply =
            inlineText ||
            (validatedActions.length === 1
              ? `Done — ${validatedActions[0].summary}.`
              : `Done — applied ${validatedActions.length} updates:\n${validatedActions.map((a) => `- ${a.summary}`).join('\n')}`);
          res.json({ reply, actions: validatedActions });
          return;
        }

        // Hybrid question + action: run a minimal-thinking continuation turn
        const turn2 = await runFastInteraction({
          input: [
            { type: 'user_input' as const, content: [{ type: 'text' as const, text: historyPrompt }] },
            ...(turn1.steps ?? []),
            ...resultSteps,
          ],
          system_instruction: systemInstruction,
        });

        const reply =
          turn2.output_text?.trim() ||
          (validatedActions.length > 0
            ? `Done — applied ${validatedActions.length} board update${validatedActions.length === 1 ? '' : 's'}.`
            : 'I could not apply any board changes for that request.');

        res.json({ reply, actions: validatedActions });
        return;
      }

      const reply = turn1.output_text?.trim() || 'I did not generate a response. Please try asking again.';
      res.json({ reply, actions: [] });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('AI chat error:', msg);
      if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
        res.status(403).json({
          error: 'The Gemini API key appears invalid or lacks permission. Please verify it in Settings > Secrets.',
        });
        return;
      }
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'Rate limit reached for the AI assistant. Please try again shortly.',
        });
        return;
      }
      res.status(500).json({ error: `AI request failed: ${msg}` });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cadence server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
