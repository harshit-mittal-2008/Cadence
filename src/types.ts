export type ColumnId = 'backlog' | 'todo' | 'in_progress' | 'completed';
export type PriorityId = 'low' | 'medium' | 'high';
export type BoardType = 'personal' | 'team';
export type BoardAccent = 'teal' | 'amber' | 'lavender' | 'rose';
export type ThemePreference = 'light' | 'dark' | 'system';
export type WorkspaceView = 'board' | 'list' | 'overview';

export interface SubtaskItem {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskLinkItem {
  id: string;
  label: string;
  url: string;
}

export interface PublicUser {
  uid: string;
  displayName: string;
  photoURL: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserBoardRef {
  boardId: string;
  title: string;
  type: BoardType;
  role: 'owner' | 'editor';
  accentColor: BoardAccent;
  joinedAt?: unknown;
  pinned?: boolean;
}

export interface Board {
  id: string;
  title: string;
  description: string;
  type: BoardType;
  ownerId: string;
  accentColor: BoardAccent;
  inviteCode: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BoardMember {
  uid: string;
  displayName: string;
  photoURL: string;
  role: 'owner' | 'editor';
  inviteCodeUsed: string;
  joinedAt?: unknown;
}

export interface BoardTask {
  id: string;
  title: string;
  description: string;
  column: ColumnId;
  priority: PriorityId;
  order: number;
  progress: number;
  dueDate: string;
  assigneeId: string;
  assigneeName: string;
  assigneePhoto: string;
  subtasks: SubtaskItem[];
  links: TaskLinkItem[];
  commentCount: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TaskComment {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  text: string;
  createdAt?: { seconds: number; nanoseconds: number } | null;
}

export interface PersistedActionChip {
  type: string;
  label: string;
  status: 'applied' | 'failed' | 'undone';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  actions: PersistedActionChip[];
  authorId: string;
  createdAt?: { seconds: number; nanoseconds: number } | null;
}

export interface PendingAIAction {
  type: 'createTask' | 'moveTask' | 'updateTask' | 'deleteTask';
  payload: Record<string, unknown>;
  summary: string;
}

export interface UndoRecord {
  id: string;
  message: string;
  undo: () => Promise<void>;
}

export const COLUMNS: {
  id: ColumnId;
  label: string;
  description: string;
  bgVar: string;
  dotVar: string;
}[] = [
  {
    id: 'backlog',
    label: 'Backlog',
    description: 'Upcoming ideas & queued items',
    bgVar: 'var(--col-backlog)',
    dotVar: 'var(--col-backlog-dot)',
  },
  {
    id: 'todo',
    label: 'To Do',
    description: 'Ready to start soon',
    bgVar: 'var(--col-todo)',
    dotVar: 'var(--col-todo-dot)',
  },
  {
    id: 'in_progress',
    label: 'In Progress',
    description: 'Actively being worked on',
    bgVar: 'var(--col-in-progress)',
    dotVar: 'var(--col-in-progress-dot)',
  },
  {
    id: 'completed',
    label: 'Completed',
    description: 'Finished deliverables',
    bgVar: 'var(--col-completed)',
    dotVar: 'var(--col-completed-dot)',
  },
];

export const COLUMN_LABEL_MAP: Record<ColumnId, string> = {
  backlog: 'Backlog',
  todo: 'To Do',
  in_progress: 'In Progress',
  completed: 'Completed',
};
