import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  BarChart3,
  Calendar,
  Flag,
  KeyRound,
  LayoutGrid,
  List as ListIcon,
  Lock,
  LogOut,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { Avatar } from './components/Avatar';
import { KanbanBoard } from './components/KanbanBoard';
import { ListView } from './components/ListView';
import { OverviewView } from './components/OverviewView';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { AIChatDrawer } from './components/AIChatDrawer';
import { SettingsModal } from './components/SettingsModal';
import {
  CommandSearchModal,
  CreateBoardModal,
  JoinBoardModal,
  SearchBoardModal,
  ShareBoardModal,
} from './components/BoardModals';
import { ToastBar, type ToastMessage } from './components/ToastBar';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from './lib/firebase';
import {
  createBoard,
  createTask,
  deleteBoard,
  deleteTask,
  generateBoardInviteCode,
  joinBoardByCode,
  leaveBoard,
  removeBoardMember,
  revokeBoardInviteCode,
  saveChatMessage,
  seedStarterBoard,
  serializeTaskForRestore,
  setBoardPinned,
  updateBoardMeta,
  updateBoardRefTitle,
  updateTask,
} from './lib/boardService';
import {
  computeSubtaskProgress,
  formatDueDate,
  generateShortId,
  nowLocalIsoDateTime,
  priorityWeight,
  resolveAutoColumn,
} from './lib/utils';
import {
  COLUMN_LABEL_MAP,
  type Board,
  type BoardAccent,
  type BoardMember,
  type BoardTask,
  type BoardType,
  type ChatMessage,
  type ColumnId,
  type PendingAIAction,
  type PersistedActionChip,
  type PriorityId,
  type UserBoardRef,
  type WorkspaceView,
} from './types';

type SortOption = 'order' | 'priority' | 'dueDate' | 'progress';

const ACCENT_DOT: Record<BoardAccent, string> = {
  teal: 'bg-[#0D9488]',
  amber: 'bg-[#F5C451]',
  lavender: 'bg-[#6D5AE6]',
  rose: 'bg-[#D9468F]',
};

const LAST_BOARD_KEY = 'cadence-active-board';
const PENDING_SHARE_BOARD_KEY = 'cadence-pending-share-board';
const PENDING_SHARE_INVITE_KEY = 'cadence-pending-share-invite';

function readInitialShareParams(): { boardId: string | null; inviteCode: string | null } {
  try {
    const params = new URLSearchParams(window.location.search);
    const urlBoard = params.get('board')?.trim() || null;
    const urlInvite = params.get('invite')?.trim().toUpperCase() || null;
    if (urlBoard || urlInvite) {
      if (urlBoard) sessionStorage.setItem(PENDING_SHARE_BOARD_KEY, urlBoard);
      else sessionStorage.removeItem(PENDING_SHARE_BOARD_KEY);
      if (urlInvite) sessionStorage.setItem(PENDING_SHARE_INVITE_KEY, urlInvite);
      else sessionStorage.removeItem(PENDING_SHARE_INVITE_KEY);
      return { boardId: urlBoard, inviteCode: urlInvite };
    }
    return {
      boardId: sessionStorage.getItem(PENDING_SHARE_BOARD_KEY),
      inviteCode: sessionStorage.getItem(PENDING_SHARE_INVITE_KEY),
    };
  } catch {
    return { boardId: null, inviteCode: null };
  }
}

function clearPendingShareParams(nextBoardId?: string | null) {
  try {
    sessionStorage.removeItem(PENDING_SHARE_BOARD_KEY);
    sessionStorage.removeItem(PENDING_SHARE_INVITE_KEY);
  } catch {
    // ignore
  }
  try {
    const url = nextBoardId
      ? `${window.location.pathname}?board=${encodeURIComponent(nextBoardId)}`
      : window.location.pathname;
    window.history.replaceState({}, '', url);
  } catch {
    // ignore
  }
}

function WorkspaceApp() {
  const { user, avatarUrl, authReady, signOut, updateAvatar } = useAuth();

  const [boardRefs, setBoardRefs] = useState<UserBoardRef[]>([]);
  const [boardsLoaded, setBoardsLoaded] = useState(false);
  const [activeBoardId, setActiveBoardId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(LAST_BOARD_KEY);
    } catch {
      return null;
    }
  });

  const [activeBoard, setActiveBoard] = useState<Board | null>(null);
  const [members, setMembers] = useState<BoardMember[]>([]);
  const [membersLoaded, setMembersLoaded] = useState(false);
  const [tasks, setTasks] = useState<BoardTask[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const syncingBoardTypeRef = useRef<Set<string>>(new Set());

  const [view, setView] = useState<WorkspaceView>('board');
  const [searchText, setSearchText] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityId>('all');
  const [sortBy, setSortBy] = useState<SortOption>('order');

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiSendingByBoard, setAiSendingByBoard] = useState<Record<string, boolean>>({});
  const [aiErrorByBoard, setAiErrorByBoard] = useState<Record<string, string | null>>({});
  const [aiUnreadByBoard, setAiUnreadByBoard] = useState<Record<string, boolean>>({});
  const aiOpenRef = useRef(false);
  const activeBoardIdRef = useRef<string | null>(activeBoardId);
  const [selectedTask, setSelectedTask] = useState<BoardTask | null>(null);
  const [creatingTask, setCreatingTask] = useState(false);
  const autoRoutingRef = useRef<Set<string>>(new Set());

  const [pendingShare] = useState<{ boardId: string | null; inviteCode: string | null }>(() =>
    readInitialShareParams(),
  );
  const handledShareRef = useRef(false);

  const [createBoardOpen, setCreateBoardOpen] = useState(false);
  const [boardSearchOpen, setBoardSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareTargetBoardId, setShareTargetBoardId] = useState<string | null>(null);
  const [joinOpen, setJoinOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Sidebar board menu & inline rename state
  const [boardMenuId, setBoardMenuId] = useState<string | null>(null);
  const [renamingBoardId, setRenamingBoardId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteBoardId, setConfirmDeleteBoardId] = useState<string | null>(null);

  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    aiOpenRef.current = aiOpen;
  }, [aiOpen]);

  useEffect(() => {
    activeBoardIdRef.current = activeBoardId;
  }, [activeBoardId]);

  useEffect(() => {
    if (!boardMenuId) {
      setConfirmDeleteBoardId(null);
      return;
    }
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-board-menu]') || target?.closest('[data-board-menu-trigger]')) {
        return;
      }
      setBoardMenuId(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBoardMenuId(null);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [boardMenuId]);

  const showToast = useCallback(
    (text: string, kind: ToastMessage['kind'] = 'info', onUndo?: () => void) => {
      const id = generateShortId(8);
      setToast({ id, text, kind, onUndo });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, onUndo ? 6000 : 3500);
    },
    [],
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const lower = e.key.toLowerCase();

      // New board: Ctrl + Shift + O
      if (e.shiftKey && lower === 'o') {
        e.preventDefault();
        setCreateBoardOpen(true);
        return;
      }
      // Search board: Ctrl + Shift + L
      if (e.shiftKey && lower === 'l') {
        e.preventDefault();
        setBoardSearchOpen((prev) => !prev);
        return;
      }
      // Open or close sidebar: Ctrl + \
      if (e.key === '\\') {
        e.preventDefault();
        if (window.innerWidth < 1024) {
          setMobileMenuOpen((prev) => !prev);
        } else {
          setSidebarOpen((prev) => !prev);
        }
        return;
      }
      // Quick task search: Ctrl + K
      if (!e.shiftKey && lower === 'k') {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Subscribe to user's board index
  useEffect(() => {
    if (!authReady || !user) {
      setBoardRefs([]);
      setBoardsLoaded(false);
      return;
    }
    const path = `users/${user.uid}/boardRefs`;
    const q = query(collection(db, path), orderBy('joinedAt', 'asc'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as UserBoardRef);
        setBoardRefs(list);
        setBoardsLoaded(true);

        setActiveBoardId((curr) => {
          if (pendingShare.boardId && list.some((b) => b.boardId === pendingShare.boardId)) {
            return pendingShare.boardId;
          }
          if (curr && list.some((b) => b.boardId === curr)) return curr;
          const next = list[0]?.boardId || null;
          try {
            if (next) localStorage.setItem(LAST_BOARD_KEY, next);
            else localStorage.removeItem(LAST_BOARD_KEY);
          } catch {
            // ignore
          }
          return next;
        });
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      },
    );
    return unsub;
  }, [authReady, user]);

  // Subscribe to active board metadata, members, tasks, and chat messages
  useEffect(() => {
    if (!authReady || !user || !activeBoardId) {
      setActiveBoard(null);
      setMembers([]);
      setMembersLoaded(false);
      setTasks([]);
      setChatMessages([]);
      setTasksLoading(false);
      return;
    }

    setTasksLoading(true);
    setMembersLoaded(false);
    const boardPath = `boards/${activeBoardId}`;
    const unsubBoard = onSnapshot(
      doc(db, boardPath),
      (snap) => {
        if (snap.exists()) {
          setActiveBoard({ id: snap.id, ...(snap.data() as Omit<Board, 'id'>) });
        } else {
          setActiveBoard(null);
        }
      },
      (err) => {
        console.error('Board read error:', err);
        setActiveBoard(null);
      },
    );

    const membersPath = `boards/${activeBoardId}/members`;
    const unsubMembers = onSnapshot(
      query(collection(db, membersPath), limit(30)),
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as BoardMember));
        setMembersLoaded(true);
      },
      (err) => {
        console.error('Members read error:', err);
        setMembersLoaded(true);
      },
    );

    const tasksPath = `boards/${activeBoardId}/tasks`;
    const unsubTasks = onSnapshot(
      query(collection(db, tasksPath), orderBy('order', 'asc'), limit(150)),
      (snap) => {
        setTasks(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<BoardTask, 'id'>),
          })),
        );
        setTasksLoading(false);
      },
      (err) => {
        setTasksLoading(false);
        console.error('Tasks read error:', err);
        showToast(getFriendlyFirestoreMessage(err), 'error');
      },
    );

    const messagesPath = `boards/${activeBoardId}/messages`;
    const unsubMessages = onSnapshot(
      query(collection(db, messagesPath), orderBy('createdAt', 'asc'), limit(100)),
      (snap) => {
        setChatMessages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ChatMessage, 'id'>),
          })),
        );
      },
      (err) => {
        console.error('Messages read error:', err);
      },
    );

    return () => {
      unsubBoard();
      unsubMembers();
      unsubTasks();
      unsubMessages();
    };
  }, [authReady, user, activeBoardId, showToast]);

  const selectBoard = useCallback((boardId: string) => {
    setActiveBoardId(boardId);
    setSelectedTask(null);
    setCreatingTask(false);
    autoRoutingRef.current.clear();
    setMobileMenuOpen(false);
    if (aiOpenRef.current) {
      setAiUnreadByBoard((prev) => ({ ...prev, [boardId]: false }));
    }
    try {
      localStorage.setItem(LAST_BOARD_KEY, boardId);
    } catch {
      // ignore
    }
    try {
      window.history.replaceState(
        {},
        '',
        `${window.location.pathname}?board=${encodeURIComponent(boardId)}`,
      );
    } catch {
      // ignore
    }
  }, []);

  // Automatically open or join a board opened via a shared link (?board=...&invite=...)
  useEffect(() => {
    if (!authReady || !user || !boardsLoaded || handledShareRef.current) return;
    const { boardId: sharedBoardId, inviteCode: sharedInvite } = pendingShare;
    if (!sharedBoardId && !sharedInvite) return;
    handledShareRef.current = true;

    const resolveSharedBoard = async () => {
      if (sharedBoardId && boardRefs.some((b) => b.boardId === sharedBoardId)) {
        selectBoard(sharedBoardId);
        clearPendingShareParams(sharedBoardId);
        return;
      }

      if (sharedInvite) {
        try {
          const joinedId = await joinBoardByCode(sharedInvite);
          selectBoard(joinedId);
          clearPendingShareParams(joinedId);
          showToast('Opened shared board with all tasks synced.', 'success');
        } catch (err) {
          clearPendingShareParams(null);
          showToast(getFriendlyFirestoreMessage(err), 'error');
        }
        return;
      }

      clearPendingShareParams(null);
      showToast('You do not have access to that board yet. Ask the owner for a share link.', 'error');
    };

    void resolveSharedBoard();
  }, [authReady, user, boardsLoaded, boardRefs, pendingShare, selectBoard, showToast]);

  const handleOpenExistingTask = useCallback((task: BoardTask) => {
    setCreatingTask(false);
    setSelectedTask(task);
  }, []);

  const handleToggleAi = () => {
    setAiOpen((prev) => {
      const next = !prev;
      if (next && activeBoardId) {
        setAiUnreadByBoard((u) => ({ ...u, [activeBoardId]: false }));
      }
      return next;
    });
  };

  // Automatic stage routing watcher: runs immediately on task updates and every 20s for time-based overdue transitions
  useEffect(() => {
    if (!authReady || !user || !activeBoardId || tasks.length === 0) return;

    const runAutoRoute = () => {
      const now = new Date();
      for (const t of tasks) {
        const expected = resolveAutoColumn(t.progress, t.dueDate, now);
        if (expected === t.column) {
          autoRoutingRef.current.delete(`${t.id}:${expected}`);
          continue;
        }
        const key = `${t.id}:${expected}`;
        if (autoRoutingRef.current.has(key)) continue;
        autoRoutingRef.current.add(key);

        void updateTask(activeBoardId, t.id, { column: expected })
          .then(() => {
            if (expected === 'backlog') {
              showToast(`"${t.title}" is overdue — moved to Backlog.`, 'info');
            } else if (expected === 'completed') {
              showToast(`"${t.title}" reached 100% — moved to Completed.`, 'success');
            }
          })
          .catch((err) => {
            autoRoutingRef.current.delete(key);
            console.error('Auto-route failed:', err);
          });
      }
    };

    runAutoRoute();
    const timer = window.setInterval(runAutoRoute, 20000);
    return () => window.clearInterval(timer);
  }, [authReady, user, activeBoardId, tasks, showToast]);

  const searchQuery = searchText.trim().toLowerCase();
  const isSearching = searchQuery.length > 0;

  const searchMatches = useMemo(() => {
    if (!searchQuery) return [];
    return tasks
      .filter((t) => t.title.toLowerCase().startsWith(searchQuery))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [tasks, searchQuery]);

  const filteredTasks = useMemo(() => {
    const list = tasks.filter((t) => {
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      return true;
    });

    if (sortBy === 'priority') {
      return [...list].sort((a, b) => priorityWeight(b.priority) - priorityWeight(a.priority));
    }
    if (sortBy === 'dueDate') {
      return [...list].sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
    }
    if (sortBy === 'progress') {
      return [...list].sort((a, b) => b.progress - a.progress);
    }
    return [...list].sort((a, b) => a.order - b.order);
  }, [tasks, priorityFilter, sortBy]);

  const personalBoards = useMemo(
    () =>
      boardRefs
        .filter((b) => b.type === 'personal')
        .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))),
    [boardRefs],
  );
  const teamBoards = useMemo(
    () =>
      boardRefs
        .filter((b) => b.type === 'team')
        .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))),
    [boardRefs],
  );
  const isBoardOwner = Boolean(activeBoard && user && activeBoard.ownerId === user.uid);
  const hasOtherMembers = members.length > 1;
  const hasOtherAssignees = Boolean(
    user && tasks.some((t) => Boolean(t.assigneeId && t.assigneeId !== user.uid)),
  );
  const hasActiveInvite = Boolean(activeBoard?.inviteCode && activeBoard.inviteCode.length > 0);
  const effectiveActiveBoardType: BoardType =
    hasActiveInvite || hasOtherMembers || hasOtherAssignees ? 'team' : 'personal';

  // Keep persisted board type synced: personal until invite code enabled or another member/assignee exists
  useEffect(() => {
    if (!activeBoard || !isBoardOwner || !membersLoaded || tasksLoading) return;
    if (activeBoard.type === effectiveActiveBoardType) {
      syncingBoardTypeRef.current.delete(`${activeBoard.id}:${effectiveActiveBoardType}`);
      return;
    }
    const syncKey = `${activeBoard.id}:${effectiveActiveBoardType}`;
    if (syncingBoardTypeRef.current.has(syncKey)) return;
    syncingBoardTypeRef.current.add(syncKey);

    void updateBoardMeta(activeBoard.id, { type: effectiveActiveBoardType }).catch((err) => {
      syncingBoardTypeRef.current.delete(syncKey);
      console.error('Failed to sync board type:', err);
    });
  }, [activeBoard, isBoardOwner, membersLoaded, tasksLoading, effectiveActiveBoardType]);

  const currentAiSending = Boolean(activeBoardId && aiSendingByBoard[activeBoardId]);
  const currentAiError = activeBoardId ? (aiErrorByBoard[activeBoardId] ?? null) : null;
  const currentAiUnread = Boolean(activeBoardId && aiUnreadByBoard[activeBoardId]);

  const handleOpenNewTaskDrawer = () => {
    if (!activeBoardId) return;
    setSelectedTask(null);
    setCreatingTask(true);
  };

  const handleMoveTask = async (task: BoardTask, targetColumn: ColumnId) => {
    if (!activeBoardId || task.column === targetColumn) return;
    const prevColumn = task.column;
    const prevProgress = task.progress;
    const prevSubtasks = task.subtasks;

    let nextSubtasks = task.subtasks;
    let nextProgress = task.progress;

    if (targetColumn === 'completed') {
      nextSubtasks = task.subtasks.map((s) => ({ ...s, done: true }));
      nextProgress = 100;
    } else if (targetColumn === 'todo') {
      nextSubtasks = task.subtasks.map((s) => ({ ...s, done: false }));
      nextProgress = 0;
    } else if (targetColumn === 'in_progress') {
      if (task.subtasks.length > 0) {
        const doneCount = task.subtasks.filter((s) => s.done).length;
        if (doneCount === 0) {
          nextSubtasks = task.subtasks.map((s, i) => (i === 0 ? { ...s, done: true } : s));
        } else if (doneCount === task.subtasks.length) {
          nextSubtasks = task.subtasks.map((s, i) =>
            i === task.subtasks.length - 1 ? { ...s, done: false } : s,
          );
        }
        nextProgress = computeSubtaskProgress(nextSubtasks);
      } else {
        nextProgress = task.progress > 0 && task.progress < 100 ? task.progress : 50;
      }
    }

    const resolved = resolveAutoColumn(nextProgress, task.dueDate);
    if (resolved !== targetColumn && targetColumn !== 'completed') {
      if (resolved === 'backlog') {
        showToast(`"${task.title}" is overdue — update its due date/time to move it out of Backlog.`, 'info');
      }
      return;
    }

    try {
      await updateTask(activeBoardId, task.id, {
        column: targetColumn,
        progress: nextProgress,
        subtasks: nextSubtasks,
      });
      showToast(`Moved "${task.title}" to ${COLUMN_LABEL_MAP[targetColumn]}.`, 'success', () => {
        void updateTask(activeBoardId, task.id, {
          column: prevColumn,
          progress: prevProgress,
          subtasks: prevSubtasks,
        });
      });
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
    }
  };

  const handleDeleteTask = async (task: BoardTask) => {
    if (!activeBoardId) return;
    const snapshot = serializeTaskForRestore(task);
    try {
      await deleteTask(activeBoardId, task.id);
      if (selectedTask?.id === task.id) setSelectedTask(null);
      showToast(`Deleted "${task.title}".`, 'info', () => {
        void createTask(activeBoardId, snapshot);
      });
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
    }
  };

  const handleCreateBoard = async (data: {
    title: string;
    description: string;
    type: BoardType;
    accentColor: BoardAccent;
  }) => {
    try {
      const id = await createBoard(data);
      selectBoard(id);
      showToast(`Created board "${data.title}".`, 'success');
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
    }
  };

  const handleSeedSample = async () => {
    if (!user || seeding) return;
    setSeeding(true);
    try {
      const me: BoardMember = {
        uid: user.uid,
        displayName: user.displayName || user.email?.split('@')[0] || 'You',
        photoURL: user.photoURL || '',
        role: 'owner',
        inviteCodeUsed: '',
      };
      const id = await seedStarterBoard(me);
      selectBoard(id);
      showToast('Starter board loaded with 8 tasks.', 'success');
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleJoinBoard = async (code: string) => {
    try {
      const id = await joinBoardByCode(code);
      selectBoard(id);
      showToast('Joined team board.', 'success');
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
      throw err;
    }
  };

  const handleExecuteAIActions = async (
    targetBoardId: string,
    targetBoardType: BoardType,
    snapshotTasks: BoardTask[],
    snapshotMembers: BoardMember[],
    actions: PendingAIAction[],
  ): Promise<PersistedActionChip[]> => {
    const chips: PersistedActionChip[] = [];

    for (const act of actions) {
      try {
        if (act.type === 'createTask') {
          const p = act.payload;
          const prio = (p.priority as PriorityId) || 'medium';
          const assigneeId = targetBoardType === 'team' && typeof p.assigneeId === 'string' ? p.assigneeId : '';
          const assignee = snapshotMembers.find((m) => m.uid === assigneeId) || null;
          const subtasks = Array.isArray(p.subtasks)
            ? p.subtasks
                .filter((s): s is string => typeof s === 'string')
                .map((s) => ({ id: generateShortId(8), title: s, done: false }))
            : [];
          await createTask(targetBoardId, {
            title: String(p.title || 'Untitled task'),
            description: String(p.description || ''),
            priority: prio,
            dueDate: String(p.dueDate || ''),
            assignee,
            subtasks,
          });
          chips.push({ type: 'createTask', label: act.summary, status: 'applied' });
        } else if (act.type === 'moveTask') {
          const taskId = String(act.payload.taskId || '');
          const targetCol = act.payload.targetColumn as ColumnId;
          const existing = snapshotTasks.find((t) => t.id === taskId);
          if (existing) {
            let nextSubtasks = existing.subtasks;
            let nextProgress = existing.progress;
            if (targetCol === 'completed') {
              nextSubtasks = existing.subtasks.map((s) => ({ ...s, done: true }));
              nextProgress = 100;
            } else if (targetCol === 'todo') {
              nextSubtasks = existing.subtasks.map((s) => ({ ...s, done: false }));
              nextProgress = 0;
            } else if (targetCol === 'in_progress') {
              if (existing.subtasks.length > 0) {
                const doneCount = existing.subtasks.filter((s) => s.done).length;
                if (doneCount === 0) {
                  nextSubtasks = existing.subtasks.map((s, i) => (i === 0 ? { ...s, done: true } : s));
                } else if (doneCount === existing.subtasks.length) {
                  nextSubtasks = existing.subtasks.map((s, i) =>
                    i === existing.subtasks.length - 1 ? { ...s, done: false } : s,
                  );
                }
                nextProgress = computeSubtaskProgress(nextSubtasks);
              } else {
                nextProgress = existing.progress > 0 && existing.progress < 100 ? existing.progress : 50;
              }
            }
            const resolved = resolveAutoColumn(nextProgress, existing.dueDate);
            if (resolved === targetCol || targetCol === 'completed') {
              await updateTask(targetBoardId, existing.id, {
                column: targetCol,
                progress: nextProgress,
                subtasks: nextSubtasks,
              });
            }
          }
          chips.push({ type: 'moveTask', label: act.summary, status: 'applied' });
        } else if (act.type === 'updateTask') {
          const taskId = String(act.payload.taskId || '');
          const existing = snapshotTasks.find((t) => t.id === taskId);
          const rawUpdates = (act.payload.updates as Record<string, unknown>) || {};
          const cleanUpdates: Parameters<typeof updateTask>[2] = {};
          if (typeof rawUpdates.title === 'string') cleanUpdates.title = rawUpdates.title;
          if (typeof rawUpdates.description === 'string') cleanUpdates.description = rawUpdates.description;
          if (typeof rawUpdates.priority === 'string') cleanUpdates.priority = rawUpdates.priority as PriorityId;
          if (typeof rawUpdates.dueDate === 'string') {
            cleanUpdates.dueDate = rawUpdates.dueDate;
            if (existing) {
              cleanUpdates.column = resolveAutoColumn(existing.progress, rawUpdates.dueDate);
            }
          }
          if (targetBoardType === 'team' && typeof rawUpdates.assigneeId === 'string') {
            const m = snapshotMembers.find((mem) => mem.uid === rawUpdates.assigneeId);
            cleanUpdates.assigneeId = m ? m.uid : '';
            cleanUpdates.assigneeName = m ? m.displayName : '';
            cleanUpdates.assigneePhoto = m ? m.photoURL : '';
          }
          await updateTask(targetBoardId, taskId, cleanUpdates);
          chips.push({ type: 'updateTask', label: act.summary, status: 'applied' });
        } else if (act.type === 'deleteTask') {
          const taskId = String(act.payload.taskId || '');
          await deleteTask(targetBoardId, taskId);
          if (selectedTask?.id === taskId) setSelectedTask(null);
          chips.push({ type: 'deleteTask', label: act.summary, status: 'applied' });
        }
      } catch (err) {
        console.error('AI action failed:', act, err);
        chips.push({ type: act.type, label: `${act.summary} (failed)`, status: 'failed' });
      }
    }

    const okCount = chips.filter((c) => c.status === 'applied').length;
    if (okCount > 0) {
      showToast(`Assistant applied ${okCount} board update${okCount === 1 ? '' : 's'}.`, 'success');
    }
    return chips;
  };

  const handleSendAIMessage = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || !activeBoard || aiSendingByBoard[activeBoard.id]) return;

    const targetBoardId = activeBoard.id;
    const targetBoardTitle = activeBoard.title;
    const targetBoardType = effectiveActiveBoardType;
    const snapshotTasks = tasks;
    const snapshotMembers = members;
    const history = chatMessages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setAiErrorByBoard((prev) => ({ ...prev, [targetBoardId]: null }));
    setAiSendingByBoard((prev) => ({ ...prev, [targetBoardId]: true }));

    try {
      await saveChatMessage(targetBoardId, 'user', clean, []);

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          boardTitle: targetBoardTitle,
          boardType: targetBoardType,
          nowLocal: nowLocalIsoDateTime(),
          tasks: snapshotTasks.slice(0, 80).map((t) => ({
            id: t.id,
            title: t.title,
            description: t.description.slice(0, 160),
            column: t.column,
            priority: t.priority,
            progress: t.progress,
            dueDate: t.dueDate,
            assigneeId: t.assigneeId,
            assigneeName: t.assigneeName,
            subtasksDone: t.subtasks.filter((s) => s.done).length,
            subtasksTotal: t.subtasks.length,
          })),
          members: snapshotMembers.map((m) => ({
            uid: m.uid,
            displayName: m.displayName,
            role: m.role,
          })),
          history,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        actions?: PendingAIAction[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      let actionChips: PersistedActionChip[] = [];
      if (Array.isArray(data.actions) && data.actions.length > 0) {
        actionChips = await handleExecuteAIActions(
          targetBoardId,
          targetBoardType,
          snapshotTasks,
          snapshotMembers,
          data.actions,
        );
      }

      const replyText = data.reply?.trim() || 'Done.';
      await saveChatMessage(targetBoardId, 'assistant', replyText, actionChips);

      // Show a red dot on the Ask AI button if the user closed the drawer before the answer arrived
      if (!aiOpenRef.current || activeBoardIdRef.current !== targetBoardId) {
        setAiUnreadByBoard((prev) => ({ ...prev, [targetBoardId]: true }));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setAiErrorByBoard((prev) => ({ ...prev, [targetBoardId]: msg }));
      showToast(msg, 'error');
    } finally {
      setAiSendingByBoard((prev) => ({ ...prev, [targetBoardId]: false }));
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-muted)] text-sm">
        Loading Cadence…
      </div>
    );
  }

  if (!user) {
    return <AuthScreen invitePending={Boolean(pendingShare.boardId || pendingShare.inviteCode)} />;
  }

  const handleTogglePinBoard = async (boardRef: UserBoardRef) => {
    const nextPinned = !boardRef.pinned;
    setBoardMenuId(null);
    try {
      await setBoardPinned(boardRef.boardId, nextPinned);
      showToast(nextPinned ? `Pinned "${boardRef.title}".` : `Unpinned "${boardRef.title}".`, 'info');
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
    }
  };

  const handleStartRenameBoard = (boardRef: UserBoardRef) => {
    setBoardMenuId(null);
    setRenamingBoardId(boardRef.boardId);
    setRenameDraft(boardRef.title);
  };

  const handleCommitRenameBoard = async (boardRef: UserBoardRef) => {
    const clean = renameDraft.trim();
    setRenamingBoardId(null);
    if (!clean || clean === boardRef.title) return;
    try {
      if (boardRef.role === 'owner') {
        await updateBoardMeta(boardRef.boardId, { title: clean });
      } else {
        await updateBoardRefTitle(boardRef.boardId, clean);
      }
      showToast(`Renamed board to "${clean}".`, 'success');
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
    }
  };

  const handleShareFromSidebar = (boardRef: UserBoardRef) => {
    setBoardMenuId(null);
    if (activeBoardId !== boardRef.boardId) {
      selectBoard(boardRef.boardId);
    }
    setShareTargetBoardId(boardRef.boardId);
    setShareOpen(true);
  };

  const handleDeleteOrLeaveFromSidebar = async (boardRef: UserBoardRef) => {
    setBoardMenuId(null);
    setConfirmDeleteBoardId(null);
    try {
      if (boardRef.role === 'owner') {
        await deleteBoard(boardRef.boardId);
        showToast(`Deleted "${boardRef.title}".`, 'info');
      } else {
        await leaveBoard(boardRef.boardId);
        showToast(`Left "${boardRef.title}".`, 'info');
      }
      if (activeBoardId === boardRef.boardId) {
        setActiveBoardId(null);
      }
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
    }
  };

  const renderSidebarBoardRow = (b: UserBoardRef) => {
    const active = activeBoardId === b.boardId;
    const menuOpen = boardMenuId === b.boardId;
    const isRenaming = renamingBoardId === b.boardId;
    const confirmingDelete = confirmDeleteBoardId === b.boardId;

    return (
      <div key={b.boardId} className="relative group">
        {isRenaming ? (
          <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[#0D9488] dark:border-[#2DD4BF]">
            <input
              autoFocus
              type="text"
              maxLength={80}
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={() => void handleCommitRenameBoard(b)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleCommitRenameBoard(b);
                } else if (e.key === 'Escape') {
                  setRenamingBoardId(null);
                }
              }}
              className="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--text-primary)] focus:outline-none"
            />
          </div>
        ) : (
          <div
            className={`flex items-center gap-1 rounded-xl transition-colors ${
              active
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-xs border border-[var(--border-subtle)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] border border-transparent'
            }`}
          >
            <button
              type="button"
              onClick={() => selectBoard(b.boardId)}
              className="flex-1 min-w-0 flex items-center gap-2.5 pl-2.5 py-2 text-left text-[13px] cursor-pointer"
            >
              {b.type === 'team' ? (
                <Users className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
              ) : (
                <span className={`w-2 h-2 rounded-full shrink-0 ${ACCENT_DOT[b.accentColor] || 'bg-[#0D9488]'}`} />
              )}
              <span className="truncate flex-1">{b.title}</span>
              {b.pinned && (
                <Pin className="w-3 h-3 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" aria-label="Pinned" />
              )}
            </button>

            <button
              type="button"
              data-board-menu-trigger
              aria-label={`Settings for ${b.title}`}
              title="Board settings"
              onClick={(e) => {
                e.stopPropagation();
                setBoardMenuId((prev) => (prev === b.boardId ? null : b.boardId));
              }}
              className={`mr-1 p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-opacity cursor-pointer shrink-0 ${
                menuOpen ? 'opacity-100' : 'opacity-70 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100'
              }`}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {menuOpen && (
          <div
            data-board-menu
            role="menu"
            className="absolute right-0 top-full mt-1 z-40 w-44 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl p-1 animate-fade-up"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => handleShareFromSidebar(b)}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              Share
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => void handleTogglePinBoard(b)}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              {b.pinned ? (
                <>
                  <PinOff className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  Unpin
                </>
              ) : (
                <>
                  <Pin className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  Pin
                </>
              )}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleStartRenameBoard(b)}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              Rename
            </button>
            <div className="my-1 border-t border-[var(--border-subtle)]" />
            {confirmingDelete ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleDeleteOrLeaveFromSidebar(b)}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-500 text-white hover:bg-rose-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {b.role === 'owner' ? 'Confirm delete' : 'Confirm leave'}
              </button>
            ) : (
              <button
                type="button"
                role="menuitem"
                onClick={() => setConfirmDeleteBoardId(b.boardId)}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {b.role === 'owner' ? 'Delete' : 'Leave board'}
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Sidebar Header */}
      <div className="px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#0D9488] dark:bg-[#2DD4BF] text-white dark:text-[#0D1114] flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <rect x="4" y="5" width="4.5" height="14" rx="1.5" />
              <rect x="10.2" y="5" width="4.5" height="9" rx="1.5" />
              <rect x="16.4" y="5" width="3.6" height="12" rx="1.5" />
            </svg>
          </div>
          <span className="font-display font-bold text-base tracking-tight text-[var(--text-primary)] truncate">
            Cadence
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setSidebarOpen(false);
            setMobileMenuOpen(false);
          }}
          aria-label="Collapse sidebar"
          title="Collapse sidebar (Ctrl+\)"
          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <PanelLeftClose className="w-4 h-4 hidden lg:block" />
          <X className="w-4 h-4 lg:hidden" />
        </button>
      </div>

      {/* Search Board + Circular New Board Button */}
      <div className="px-3 mb-4 space-y-2.5 shrink-0">
        <button
          type="button"
          onClick={() => setBoardSearchOpen(true)}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-muted)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span>Search board</span>
        </button>

        <div className="flex justify-start">
          <button
            type="button"
            onClick={() => setCreateBoardOpen(true)}
            aria-label="Create new board"
            title="New board (Ctrl+Shift+O)"
            className="w-9 h-9 rounded-full bg-[#0D9488] dark:bg-[#2DD4BF] text-white dark:text-[#0D1114] shadow-sm hover:opacity-90 active:scale-95 transition-all inline-flex items-center justify-center cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* Board Lists */}
      <nav className="flex-1 overflow-y-auto cadence-scroll px-3 space-y-5 pb-3">
        <div>
          <div className="px-2 mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">Personal boards</span>
          </div>
          {personalBoards.length === 0 ? (
            <p className="px-2 text-[11px] text-[var(--text-muted)]">None yet</p>
          ) : (
            <div className="space-y-0.5">
              {personalBoards.map(renderSidebarBoardRow)}
            </div>
          )}
        </div>

        <div>
          <div className="px-2 mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">Shared team boards</span>
            <button
              type="button"
              onClick={() => setJoinOpen(true)}
              title="Join with invite code"
              aria-label="Join with invite code"
              className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
            </button>
          </div>
          {teamBoards.length === 0 ? (
            <p className="px-2 text-[11px] text-[var(--text-muted)]">None yet</p>
          ) : (
            <div className="space-y-0.5">
              {teamBoards.map(renderSidebarBoardRow)}
            </div>
          )}
        </div>
      </nav>

      {/* Small Settings Tab */}
      <div className="px-3 pb-2 shrink-0">
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          Settings
        </button>
      </div>

      {/* Account Footer */}
      <div className="p-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar
            name={user.displayName || user.email || 'User'}
            photoURL={avatarUrl}
            size="md"
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
              {user.displayName || 'Account'}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] truncate">{user.email}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          title="Sign out"
          aria-label="Sign out"
          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="h-screen w-full flex overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      {sidebarOpen && (
        <aside className="hidden lg:flex w-[248px] shrink-0 h-full bg-[var(--bg-subtle)] border-r border-[var(--border-subtle)] flex-col">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="absolute inset-0 bg-black/30 dark:bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-[264px] max-w-[82vw] h-full bg-[var(--bg-subtle)] border-r border-[var(--border-subtle)] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Bar */}
        <header className="h-14 px-4 md:px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open sidebar"
                className="hidden lg:inline-flex p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="font-display text-base md:text-lg font-bold tracking-tight text-[var(--text-primary)] truncate">
                  {activeBoard?.title || 'Workspace'}
                </h1>
                {activeBoard && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] whitespace-nowrap shrink-0">
                    <span aria-hidden="true">·</span>
                    {effectiveActiveBoardType === 'team' ? (
                      <>
                        <Users className="w-3 h-3" />
                        Shared ({members.length})
                      </>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        Private
                      </>
                    )}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 md:gap-2.5 shrink-0">
            {activeBoard && (
              <button
                type="button"
                onClick={() => {
                  setShareTargetBoardId(activeBoard.id);
                  setShareOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Users className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                Share
              </button>
            )}

            {activeBoard && (
              <button
                type="button"
                onClick={handleToggleAi}
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  aiOpen
                    ? 'bg-[#111827] dark:bg-[#F1F5F9] text-white dark:text-[#0D1114]'
                    : 'bg-[#F5C451] text-[#3D2B00] hover:brightness-95'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ask AI</span>
                {currentAiUnread && !aiOpen && (
                  <span
                    aria-label="New assistant reply"
                    className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-[var(--bg-surface)]"
                  />
                )}
              </button>
            )}
          </div>
        </header>

        {/* Body Area (Workspace + Optional Docked AI Panel) */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <main className="flex-1 min-w-0 h-full overflow-y-auto cadence-scroll px-4 md:px-6 pt-4 md:pt-5">
            {!boardsLoaded ? (
              <div className="h-64 flex items-center justify-center text-sm text-[var(--text-muted)]">
                Loading your boards…
              </div>
            ) : !activeBoard ? (
              /* Empty Workspace State */
              <div className="max-w-xl mx-auto py-16 text-center">
                <div className="w-12 h-12 rounded-2xl bg-[#0D9488]/10 dark:bg-[#2DD4BF]/15 text-[#0D9488] dark:text-[#2DD4BF] mx-auto mb-5 flex items-center justify-center">
                  <LayoutGrid className="w-6 h-6" />
                </div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] mb-2">
                  Welcome to Cadence
                </h2>
                <p className="text-sm text-[var(--text-secondary)] mb-7">
                  Create your first personal or shared team board, load a sample project to explore, or join a teammate using an invite code.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCreateBoardOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#0D9488] dark:bg-[#2DD4BF] text-white dark:text-[#0D1114] hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Create board
                  </button>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={() => void handleSeedSample()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 cursor-pointer"
                  >
                    {seeding ? 'Loading sample…' : 'Load sample board'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setJoinOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    Join with code
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Workspace Sub-Toolbar */}
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 mb-5">
                  {!isSearching ? (
                    <div className="flex flex-wrap items-center gap-3">
                      {/* View Switcher */}
                      <div
                        role="tablist"
                        aria-label="Workspace view"
                        className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                      >
                        {(
                          [
                            { id: 'board', label: 'Board', icon: LayoutGrid },
                            { id: 'list', label: 'List', icon: ListIcon },
                            { id: 'overview', label: 'Overview', icon: BarChart3 },
                          ] as const
                        ).map((tab) => {
                          const Icon = tab.icon;
                          const active = view === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => setView(tab.id)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                active
                                  ? 'bg-[#F5C451] text-[#3D2B00] font-semibold'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                        {searchMatches.length}
                      </span>
                      <span>
                        {searchMatches.length === 1 ? 'task' : 'tasks'} starting with &ldquo;{searchText.trim()}&rdquo;
                      </span>
                    </div>
                  )}

                  {/* Search, Filters & Add Task */}
                  <div className={`flex flex-wrap items-center gap-2 ${isSearching ? 'w-full sm:w-auto' : ''}`}>
                    <div className={`relative ${isSearching ? 'flex-1 sm:w-72' : 'flex-1 sm:flex-none min-w-[160px]'}`}>
                      <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape' && searchText) {
                            e.preventDefault();
                            setSearchText('');
                          }
                        }}
                        placeholder="Search"
                        aria-label="Search"
                        className={`w-full pl-8 ${searchText ? 'pr-7' : 'pr-3'} py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/35 ${
                          isSearching ? 'sm:w-72' : 'sm:w-44'
                        }`}
                      />
                      {searchText && (
                        <button
                          type="button"
                          onClick={() => setSearchText('')}
                          aria-label="Clear search"
                          className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {isSearching ? (
                      <button
                        type="button"
                        onClick={() => setSearchText('')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                        Close search
                      </button>
                    ) : (
                      <>
                        <select
                          aria-label="Filter by priority"
                          value={priorityFilter}
                          onChange={(e) => setPriorityFilter(e.target.value as 'all' | PriorityId)}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/35 cursor-pointer"
                        >
                          <option value="all">All priorities</option>
                          <option value="high">High priority</option>
                          <option value="medium">Medium priority</option>
                          <option value="low">Low priority</option>
                        </select>

                        <select
                          aria-label="Sort tasks"
                          value={sortBy}
                          onChange={(e) => setSortBy(e.target.value as SortOption)}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/35 cursor-pointer"
                        >
                          <option value="order">Sort: Manual</option>
                          <option value="priority">Sort: Priority</option>
                          <option value="dueDate">Sort: Due date</option>
                          <option value="progress">Sort: Progress</option>
                        </select>

                        <button
                          type="button"
                          onClick={handleOpenNewTaskDrawer}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#0D9488] dark:bg-[#2DD4BF] text-white dark:text-[#0D1114] hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add task
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Focused Search List vs. Active View */}
                {isSearching ? (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden divide-y divide-[var(--border-subtle)] mb-6">
                    {searchMatches.length === 0 ? (
                      <div className="px-6 py-12 text-center">
                        <p className="text-sm font-medium text-[var(--text-primary)] mb-1">
                          No tasks start with &ldquo;{searchText.trim()}&rdquo;
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Close search to return to your board.
                        </p>
                      </div>
                    ) : (
                      searchMatches.map((task) => {
                        const dueInfo = formatDueDate(task.dueDate);
                        const overdue = Boolean(dueInfo?.isOverdue && task.progress < 100);
                        const prioColor =
                          task.priority === 'high'
                            ? 'text-[#DC2626] dark:text-[#FCA5A5]'
                            : task.priority === 'medium'
                              ? 'text-[#C26D00] dark:text-[#FCD34D]'
                              : 'text-[#0F766E] dark:text-[#5EEAD4]';
                        return (
                          <button
                            key={task.id}
                            type="button"
                            onClick={() => handleOpenExistingTask(task)}
                            className="w-full px-4 py-3 text-left flex items-center justify-between gap-4 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                                {task.title}
                              </div>
                              {task.description && (
                                <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                                  {task.description}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-3 shrink-0 text-xs">
                              <span className={`hidden sm:inline-flex items-center gap-1 capitalize font-medium ${prioColor}`}>
                                <Flag className="w-3 h-3" />
                                {task.priority}
                              </span>
                              {dueInfo && (
                                <span
                                  className={`hidden md:inline-flex items-center gap-1 tabular-nums ${
                                    overdue
                                      ? 'text-rose-600 dark:text-rose-400 font-medium'
                                      : 'text-[var(--text-muted)]'
                                  }`}
                                >
                                  <Calendar className="w-3 h-3" />
                                  {dueInfo.label}
                                </span>
                              )}
                              <span className="font-mono tabular-nums text-[11px] text-[var(--text-secondary)]">
                                {task.progress}%
                              </span>
                              <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap min-w-[72px] text-right">
                                {COLUMN_LABEL_MAP[task.column]}
                              </span>
                              {effectiveActiveBoardType === 'team' && task.assigneeName && (
                                <Avatar
                                  name={task.assigneeName}
                                  photoURL={task.assigneePhoto}
                                  size="sm"
                                />
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                ) : (
                  <>
                    {view === 'board' && (
                      <KanbanBoard
                        tasks={filteredTasks}
                        loading={tasksLoading}
                        priorityFiltered={priorityFilter !== 'all'}
                        onClearPriorityFilter={() => setPriorityFilter('all')}
                        onSelectTask={handleOpenExistingTask}
                        onMoveTask={(task, target) => void handleMoveTask(task, target)}
                        onToggleSubtask={(task, subtaskId) => {
                          if (!activeBoardId) return;
                          const nextSubtasks = task.subtasks.map((s) =>
                            s.id === subtaskId ? { ...s, done: !s.done } : s,
                          );
                          const nextProgress = computeSubtaskProgress(nextSubtasks);
                          const nextColumn = resolveAutoColumn(nextProgress, task.dueDate);
                          void updateTask(activeBoardId, task.id, {
                            subtasks: nextSubtasks,
                            progress: nextProgress,
                            column: nextColumn,
                          })
                            .then(() => {
                              if (nextColumn !== task.column) {
                                showToast(
                                  `Moved "${task.title}" to ${COLUMN_LABEL_MAP[nextColumn]}.`,
                                  nextColumn === 'completed' ? 'success' : 'info',
                                );
                              }
                            })
                            .catch((err) => {
                              showToast(getFriendlyFirestoreMessage(err), 'error');
                            });
                        }}
                        onDeleteTask={(task) => void handleDeleteTask(task)}
                      />
                    )}
                    {view === 'list' && (
                      <ListView
                        tasks={filteredTasks}
                        onSelectTask={handleOpenExistingTask}
                        onDeleteTask={(task) => void handleDeleteTask(task)}
                      />
                    )}
                    {view === 'overview' && (
                      <OverviewView
                        tasks={priorityFilter !== 'all' ? filteredTasks : tasks}
                        onSelectTask={handleOpenExistingTask}
                      />
                    )}
                  </>
                )}
              </>
            )}
          </main>

          {/* Integrated AI Assistant Docked Drawer */}
          {activeBoard && (
            <AIChatDrawer
              open={aiOpen}
              boardId={activeBoard.id}
              boardTitle={activeBoard.title}
              messages={chatMessages}
              sending={currentAiSending}
              errorMsg={currentAiError}
              onSendMessage={handleSendAIMessage}
              onClearError={() =>
                setAiErrorByBoard((prev) => ({ ...prev, [activeBoard.id]: null }))
              }
              onClose={() => setAiOpen(false)}
              onToast={showToast}
            />
          )}
        </div>
      </div>

      {/* Modals & Drawers */}
      {activeBoard && (
        <TaskDetailDrawer
          boardId={activeBoard.id}
          boardType={effectiveActiveBoardType}
          task={selectedTask}
          isNew={creatingTask}
          members={members}
          currentUserId={user.uid}
          isBoardOwner={isBoardOwner}
          nextOrder={
            tasks
              .filter((t) => t.column === 'todo')
              .reduce((max, t) => Math.max(max, t.order), 0) + 100
          }
          onClose={() => {
            setSelectedTask(null);
            setCreatingTask(false);
          }}
          onDelete={(task) => void handleDeleteTask(task)}
          onToast={showToast}
        />
      )}

      <CreateBoardModal
        open={createBoardOpen}
        onClose={() => setCreateBoardOpen(false)}
        onCreate={handleCreateBoard}
      />

      <ShareBoardModal
        open={shareOpen}
        targetBoardId={shareTargetBoardId}
        board={activeBoard}
        members={members}
        currentUserId={user.uid}
        isOwner={isBoardOwner}
        onClose={() => {
          setShareOpen(false);
          setShareTargetBoardId(null);
        }}
        onGenerateCode={async () => {
          if (!activeBoard) return null;
          try {
            const code = await generateBoardInviteCode(
              activeBoard.id,
              activeBoard.title,
              activeBoard.inviteCode,
            );
            showToast('Share link & invite code updated.', 'success');
            return code;
          } catch (err) {
            showToast(getFriendlyFirestoreMessage(err), 'error');
            return null;
          }
        }}
        onRevokeCode={async () => {
          if (!activeBoard || !activeBoard.inviteCode) return;
          const keepAsTeam = hasOtherMembers || hasOtherAssignees;
          try {
            await revokeBoardInviteCode(activeBoard.id, activeBoard.inviteCode, keepAsTeam);
            showToast(
              keepAsTeam
                ? 'Share link & invite code disabled.'
                : 'Share link disabled — board switched back to Personal.',
              'info',
            );
          } catch (err) {
            showToast(getFriendlyFirestoreMessage(err), 'error');
          }
        }}
        onRemoveMember={async (uid) => {
          if (!activeBoard) return;
          try {
            await removeBoardMember(activeBoard.id, uid);
            const remainingOtherMembers = members.filter((m) => m.uid !== uid).length > 1;
            const remainingOtherAssignees = tasks.some(
              (t) => Boolean(t.assigneeId && t.assigneeId !== user.uid && t.assigneeId !== uid),
            );
            if (!activeBoard.inviteCode && !remainingOtherMembers && !remainingOtherAssignees) {
              await updateBoardMeta(activeBoard.id, { type: 'personal' });
              showToast('Member removed — board switched back to Personal.', 'info');
            } else {
              showToast('Member removed.', 'info');
            }
          } catch (err) {
            showToast(getFriendlyFirestoreMessage(err), 'error');
          }
        }}
        onLeaveBoard={async () => {
          if (!activeBoard) return;
          try {
            await leaveBoard(activeBoard.id);
            setShareOpen(false);
            setShareTargetBoardId(null);
            setActiveBoardId(null);
            showToast('Left team board.', 'info');
          } catch (err) {
            showToast(getFriendlyFirestoreMessage(err), 'error');
          }
        }}
        onDeleteBoard={async () => {
          if (!activeBoard) return;
          try {
            await deleteBoard(activeBoard.id);
            setShareOpen(false);
            setShareTargetBoardId(null);
            setActiveBoardId(null);
            showToast('Board deleted.', 'info');
          } catch (err) {
            showToast(getFriendlyFirestoreMessage(err), 'error');
          }
        }}
        onToast={showToast}
      />

      <JoinBoardModal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        onJoin={handleJoinBoard}
      />

      <SearchBoardModal
        open={boardSearchOpen}
        boards={boardRefs}
        activeBoardId={activeBoardId}
        onClose={() => setBoardSearchOpen(false)}
        onSelectBoard={selectBoard}
      />

      <SettingsModal
        open={settingsOpen}
        displayName={user.displayName || user.email?.split('@')[0] || 'User'}
        email={user.email || ''}
        googlePhotoUrl={user.photoURL || ''}
        currentAvatarUrl={avatarUrl}
        onClose={() => setSettingsOpen(false)}
        onSaveAvatar={async (nextUrl) => {
          await updateAvatar(
            nextUrl,
            boardRefs.map((b) => b.boardId),
          );
        }}
        onToast={showToast}
      />

      <CommandSearchModal
        open={searchModalOpen}
        tasks={tasks}
        onClose={() => setSearchModalOpen(false)}
        onSelectTask={handleOpenExistingTask}
      />

      <ToastBar toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <WorkspaceApp />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
