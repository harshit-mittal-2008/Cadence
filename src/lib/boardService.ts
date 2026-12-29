import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  addDaysIso,
  clampString,
  clampWords,
  computeSubtaskProgress,
  generateInviteCode,
  generateShortId,
  isValidDueValue,
  MAX_SUBTASK_CHARS,
  MAX_SUBTASK_WORDS,
  MAX_TASK_TITLE_CHARS,
  MAX_TASK_TITLE_WORDS,
  resolveAutoColumn,
} from './utils';
import type {
  BoardAccent,
  BoardMember,
  BoardTask,
  BoardType,
  ColumnId,
  PersistedActionChip,
  PriorityId,
  SubtaskItem,
  TaskLinkItem,
} from '../types';

function requireCurrentUser() {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  return user;
}

export async function syncUserProfile(
  themePreference: 'light' | 'dark' | 'system',
): Promise<{ displayName: string; photoURL: string }> {
  const user = requireCurrentUser();
  const displayName = clampString(user.displayName || user.email?.split('@')[0] || 'User', 80) || 'User';
  const defaultPhotoURL = clampString(user.photoURL || '', 500);
  const email = clampString(user.email || '', 200);

  const pubRef = doc(db, 'users', user.uid);
  const privRef = doc(db, 'users', user.uid, 'private', 'info');
  let resolvedPhotoURL = defaultPhotoURL;

  try {
    const pubSnap = await getDoc(pubRef);
    if (!pubSnap.exists()) {
      await setDoc(pubRef, {
        uid: user.uid,
        displayName,
        photoURL: defaultPhotoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = pubSnap.data();
      // Preserve any customized avatar chosen by the user in Settings
      const existingPhoto = typeof existing.photoURL === 'string' ? existing.photoURL : '';
      resolvedPhotoURL = existingPhoto || defaultPhotoURL;
      if (existing.displayName !== displayName || (!existingPhoto && defaultPhotoURL)) {
        await updateDoc(pubRef, {
          displayName,
          photoURL: resolvedPhotoURL,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }

  try {
    const privSnap = await getDoc(privRef);
    if (!privSnap.exists()) {
      await setDoc(privRef, {
        uid: user.uid,
        email,
        themePreference,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/info`);
  }

  return { displayName, photoURL: resolvedPhotoURL };
}

export async function updateUserAvatar(photoURL: string, boardIds: string[] = []): Promise<void> {
  const user = requireCurrentUser();
  const cleanPhoto = clampString(photoURL, 500);
  const displayName = clampString(user.displayName || user.email?.split('@')[0] || 'User', 80) || 'User';

  try {
    await updateDoc(doc(db, 'users', user.uid), {
      photoURL: cleanPhoto,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
  }

  // Propagate avatar change to member records on the user's boards
  await Promise.all(
    boardIds.slice(0, 30).map((bid) =>
      updateDoc(doc(db, 'boards', bid, 'members', user.uid), {
        displayName,
        photoURL: cleanPhoto,
      }).catch(() => {
        // Ignore if member doc doesn't exist or board was removed
      }),
    ),
  );
}

export async function setBoardPinned(boardId: string, pinned: boolean): Promise<void> {
  const user = requireCurrentUser();
  try {
    await updateDoc(doc(db, 'users', user.uid, 'boardRefs', boardId), {
      pinned,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/boardRefs/${boardId}`);
  }
}

export async function updateBoardRefTitle(boardId: string, title: string): Promise<void> {
  const user = requireCurrentUser();
  const cleanTitle = clampString(title, 80);
  if (!cleanTitle) throw new Error('Board title cannot be empty.');
  try {
    await updateDoc(doc(db, 'users', user.uid, 'boardRefs', boardId), {
      title: cleanTitle,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/boardRefs/${boardId}`);
  }
}

export async function createBoard(params: {
  title: string;
  description: string;
  type: BoardType;
  accentColor: BoardAccent;
}): Promise<string> {
  const user = requireCurrentUser();
  const boardId = `brd_${generateShortId(14)}`;
  const title = clampString(params.title, 80);
  const description = clampString(params.description, 400);
  if (!title) throw new Error('Board title is required.');

  const displayName = clampString(user.displayName || user.email?.split('@')[0] || 'User', 80) || 'User';
  const photoURL = clampString(user.photoURL || '', 500);

  const batch = writeBatch(db);
  batch.set(doc(db, 'boards', boardId), {
    title,
    description,
    type: params.type,
    ownerId: user.uid,
    accentColor: params.accentColor,
    inviteCode: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'boards', boardId, 'members', user.uid), {
    uid: user.uid,
    displayName,
    photoURL,
    role: 'owner',
    inviteCodeUsed: '',
    joinedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', user.uid, 'boardRefs', boardId), {
    boardId,
    title,
    type: params.type,
    role: 'owner',
    accentColor: params.accentColor,
    joinedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return boardId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `boards/${boardId}`);
  }
}

export async function updateBoardMeta(
  boardId: string,
  updates: { title?: string; description?: string; type?: BoardType; accentColor?: BoardAccent },
): Promise<void> {
  const user = requireCurrentUser();
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  const refUpdates: Record<string, unknown> = {};

  if (updates.title !== undefined) {
    const t = clampString(updates.title, 80);
    if (!t) throw new Error('Board title cannot be empty.');
    payload.title = t;
    refUpdates.title = t;
  }
  if (updates.description !== undefined) {
    payload.description = clampString(updates.description, 400);
  }
  if (updates.type !== undefined) {
    payload.type = updates.type;
    refUpdates.type = updates.type;
  }
  if (updates.accentColor !== undefined) {
    payload.accentColor = updates.accentColor;
    refUpdates.accentColor = updates.accentColor;
  }

  try {
    await updateDoc(doc(db, 'boards', boardId), payload);
    if (Object.keys(refUpdates).length > 0) {
      await updateDoc(doc(db, 'users', user.uid, 'boardRefs', boardId), refUpdates);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `boards/${boardId}`);
  }
}

export async function deleteBoard(boardId: string): Promise<void> {
  const user = requireCurrentUser();
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'boardRefs', boardId));
    await deleteDoc(doc(db, 'boards', boardId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `boards/${boardId}`);
  }
}

export async function leaveBoard(boardId: string): Promise<void> {
  const user = requireCurrentUser();
  const batch = writeBatch(db);
  batch.delete(doc(db, 'boards', boardId, 'members', user.uid));
  batch.delete(doc(db, 'users', user.uid, 'boardRefs', boardId));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `boards/${boardId}/members/${user.uid}`);
  }
}

export async function generateBoardInviteCode(
  boardId: string,
  boardTitle: string,
  previousCode?: string,
): Promise<string> {
  const user = requireCurrentUser();
  const code = generateInviteCode();

  try {
    if (previousCode && previousCode.length >= 6) {
      await updateDoc(doc(db, 'boardInvites', previousCode), {
        active: false,
      }).catch(() => {
        // Ignore if previous invite doc no longer exists
      });
    }

    await setDoc(doc(db, 'boardInvites', code), {
      boardId,
      boardTitle: clampString(boardTitle, 80) || 'Team Board',
      ownerId: user.uid,
      active: true,
      createdAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'boards', boardId), {
      type: 'team',
      inviteCode: code,
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'users', user.uid, 'boardRefs', boardId), {
      type: 'team',
    });

    return code;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `boardInvites/${code}`);
  }
}

export async function revokeBoardInviteCode(
  boardId: string,
  code: string,
  keepAsTeam = false,
): Promise<void> {
  const user = requireCurrentUser();
  const nextType: BoardType = keepAsTeam ? 'team' : 'personal';
  try {
    if (code && code.length >= 6) {
      await updateDoc(doc(db, 'boardInvites', code), { active: false });
    }
    await updateDoc(doc(db, 'boards', boardId), {
      inviteCode: '',
      type: nextType,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', user.uid, 'boardRefs', boardId), {
      type: nextType,
    }).catch(() => {
      // Ignore if board ref is missing
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `boardInvites/${code}`);
  }
}

export async function joinBoardByCode(rawCode: string): Promise<string> {
  const user = requireCurrentUser();
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 6 || code.length > 32) {
    throw new Error('Please enter a valid invite code (at least 6 characters).');
  }

  const inviteRef = doc(db, 'boardInvites', code);
  let inviteSnap;
  try {
    inviteSnap = await getDoc(inviteRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `boardInvites/${code}`);
  }

  if (!inviteSnap.exists()) {
    throw new Error('Invite code not found. Double-check with your board owner.');
  }
  const invite = inviteSnap.data();
  if (!invite.active) {
    throw new Error('This invite code has been revoked or rotated.');
  }

  const boardId = String(invite.boardId);
  const boardTitle = clampString(String(invite.boardTitle || 'Shared Board'), 80) || 'Shared Board';
  const displayName = clampString(user.displayName || user.email?.split('@')[0] || 'User', 80) || 'User';
  const photoURL = clampString(user.photoURL || '', 500);

  const memberRef = doc(db, 'boards', boardId, 'members', user.uid);
  const existingMember = await getDoc(memberRef).catch(() => null);
  if (existingMember && existingMember.exists()) {
    return boardId;
  }

  const batch = writeBatch(db);
  batch.set(memberRef, {
    uid: user.uid,
    displayName,
    photoURL,
    role: 'editor',
    inviteCodeUsed: code,
    joinedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', user.uid, 'boardRefs', boardId), {
    boardId,
    title: boardTitle,
    type: 'team',
    role: 'editor',
    accentColor: 'teal',
    joinedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return boardId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `boards/${boardId}/members/${user.uid}`);
  }
}

export async function removeBoardMember(boardId: string, memberUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'boards', boardId, 'members', memberUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `boards/${boardId}/members/${memberUid}`);
  }
}

export async function createTask(
  boardId: string,
  params: {
    id?: string;
    title: string;
    description?: string;
    column?: ColumnId;
    priority?: PriorityId;
    order?: number;
    progress?: number;
    dueDate?: string;
    assignee?: BoardMember | null;
    subtasks?: SubtaskItem[];
    links?: TaskLinkItem[];
  },
): Promise<string> {
  const user = requireCurrentUser();
  const taskId = params.id && /^[a-zA-Z0-9_-]{1,128}$/.test(params.id) ? params.id : `tsk_${generateShortId(14)}`;
  const title = clampWords(params.title || '', MAX_TASK_TITLE_WORDS, MAX_TASK_TITLE_CHARS) || 'Untitled task';

  const subtasks = (params.subtasks || []).slice(0, 20).map((s) => ({
    id: clampString(s.id || generateShortId(8), 64),
    title: clampWords(s.title, MAX_SUBTASK_WORDS, MAX_SUBTASK_CHARS),
    done: Boolean(s.done),
  }));

  const links = (params.links || []).slice(0, 10).map((l) => ({
    id: clampString(l.id || generateShortId(8), 64),
    label: clampString(l.label, 100),
    url: clampString(l.url, 500),
  }));

  const computedProgress =
    subtasks.length > 0
      ? computeSubtaskProgress(subtasks)
      : params.progress === 100
        ? 100
        : Math.max(0, Math.min(100, Math.round(params.progress ?? 0)));

  const rawDue = (params.dueDate || '').trim();
  const dueDate = isValidDueValue(rawDue) ? rawDue : '';
  const resolvedColumn: ColumnId = resolveAutoColumn(computedProgress, dueDate);

  try {
    await setDoc(doc(db, 'boards', boardId, 'tasks', taskId), {
      title,
      description: clampString(params.description || '', 2000),
      column: resolvedColumn,
      priority: params.priority || 'medium',
      order: Math.max(0, Math.min(1000000, params.order ?? Date.now() % 100000)),
      progress: computedProgress,
      dueDate,
      assigneeId: clampString(params.assignee?.uid || '', 128),
      assigneeName: clampString(params.assignee?.displayName || '', 80),
      assigneePhoto: clampString(params.assignee?.photoURL || '', 500),
      subtasks,
      links,
      commentCount: 0,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return taskId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `boards/${boardId}/tasks/${taskId}`);
  }
}

export async function updateTask(
  boardId: string,
  taskId: string,
  updates: Partial<{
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
  }>,
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (updates.title !== undefined) {
    payload.title = clampWords(updates.title, MAX_TASK_TITLE_WORDS, MAX_TASK_TITLE_CHARS) || 'Untitled task';
  }
  if (updates.description !== undefined) payload.description = clampString(updates.description, 2000);
  if (updates.column !== undefined) payload.column = updates.column;
  if (updates.priority !== undefined) payload.priority = updates.priority;
  if (updates.order !== undefined) payload.order = Math.max(0, Math.min(1000000, updates.order));
  if (updates.progress !== undefined) payload.progress = Math.max(0, Math.min(100, Math.round(updates.progress)));
  if (updates.dueDate !== undefined) {
    const d = updates.dueDate.trim();
    payload.dueDate = isValidDueValue(d) ? d : '';
  }
  if (updates.assigneeId !== undefined) payload.assigneeId = clampString(updates.assigneeId, 128);
  if (updates.assigneeName !== undefined) payload.assigneeName = clampString(updates.assigneeName, 80);
  if (updates.assigneePhoto !== undefined) payload.assigneePhoto = clampString(updates.assigneePhoto, 500);
  if (updates.subtasks !== undefined) {
    payload.subtasks = updates.subtasks.slice(0, 20).map((s) => ({
      id: clampString(s.id || generateShortId(8), 64),
      title: clampWords(s.title, MAX_SUBTASK_WORDS, MAX_SUBTASK_CHARS),
      done: Boolean(s.done),
    }));
  }
  if (updates.links !== undefined) {
    payload.links = updates.links.slice(0, 10).map((l) => ({
      id: clampString(l.id || generateShortId(8), 64),
      label: clampString(l.label, 100),
      url: clampString(l.url, 500),
    }));
  }

  try {
    await updateDoc(doc(db, 'boards', boardId, 'tasks', taskId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `boards/${boardId}/tasks/${taskId}`);
  }
}

export async function deleteTask(boardId: string, taskId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'boards', boardId, 'tasks', taskId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `boards/${boardId}/tasks/${taskId}`);
  }
}

export async function addComment(boardId: string, taskId: string, text: string): Promise<void> {
  const user = requireCurrentUser();
  const clean = clampString(text, 1000);
  if (!clean) return;
  const commentId = `cmt_${generateShortId(14)}`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'boards', boardId, 'tasks', taskId, 'comments', commentId), {
    authorId: user.uid,
    authorName: clampString(user.displayName || user.email?.split('@')[0] || 'User', 80) || 'User',
    authorPhoto: clampString(user.photoURL || '', 500),
    text: clean,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'boards', boardId, 'tasks', taskId), {
    commentCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `boards/${boardId}/tasks/${taskId}/comments/${commentId}`);
  }
}

export async function deleteComment(boardId: string, taskId: string, commentId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'boards', boardId, 'tasks', taskId, 'comments', commentId));
  batch.update(doc(db, 'boards', boardId, 'tasks', taskId), {
    commentCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `boards/${boardId}/tasks/${taskId}/comments/${commentId}`);
  }
}

export async function saveChatMessage(
  boardId: string,
  role: 'user' | 'assistant',
  content: string,
  actions: PersistedActionChip[] = [],
): Promise<string> {
  const user = requireCurrentUser();
  const messageId = `msg_${generateShortId(14)}`;
  const safeActions = actions.slice(0, 15).map((a) => ({
    type: clampString(a.type, 40) || 'action',
    label: clampString(a.label, 160) || 'Updated board',
    status: a.status,
  }));

  try {
    await setDoc(doc(db, 'boards', boardId, 'messages', messageId), {
      role,
      content: clampString(content, 4000) || ' ',
      actions: safeActions,
      authorId: user.uid,
      createdAt: serverTimestamp(),
    });
    return messageId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `boards/${boardId}/messages/${messageId}`);
  }
}

export async function clearBoardChat(boardId: string): Promise<void> {
  const path = `boards/${boardId}/messages`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function seedStarterBoard(currentMember: BoardMember): Promise<string> {
  const boardId = await createBoard({
    title: 'Product Launch Plan',
    description: 'Sample workspace with realistic tasks across Backlog, To Do, In Progress, and Completed.',
    type: 'personal',
    accentColor: 'teal',
  });

  const sampleTasks: Array<{
    title: string;
    description: string;
    column: ColumnId;
    priority: PriorityId;
    progress: number;
    dueDate: string;
    subtasks: SubtaskItem[];
  }> = [
    {
      title: 'Draft onboarding email sequence',
      description: 'Past due date — automatically routed to Backlog until rescheduled.',
      column: 'backlog',
      priority: 'low',
      progress: 0,
      dueDate: `${addDaysIso(-1)}T17:00`,
      subtasks: [
        { id: 's1', title: 'Write welcome note', done: false },
        { id: 's2', title: 'Add quickstart checklist', done: false },
      ],
    },
    {
      title: 'Collect customer beta quotes',
      description: 'Reach out to 4 pilot teams for short launch-day testimonials.',
      column: 'backlog',
      priority: 'medium',
      progress: 0,
      dueDate: addDaysIso(-2),
      subtasks: [],
    },
    {
      title: 'Design notification banner',
      description: 'Ensure crisp contrast across both light pastel and dark slate modes.',
      column: 'todo',
      priority: 'medium',
      progress: 0,
      dueDate: `${addDaysIso(2)}T15:00`,
      subtasks: [
        { id: 's3', title: 'Audit light mode tokens', done: false },
        { id: 's4', title: 'Audit dark mode tokens', done: false },
      ],
    },
    {
      title: 'QA keyboard shortcuts & search',
      description: 'Verify Cmd+K opens quick search cleanly and Escape closes drawers.',
      column: 'todo',
      priority: 'high',
      progress: 0,
      dueDate: `${addDaysIso(1)}T11:30`,
      subtasks: [
        { id: 's5', title: 'Test Cmd+K focus', done: false },
        { id: 's6', title: 'Test arrow navigation', done: false },
        { id: 's7', title: 'Test mobile drawer focus', done: false },
        { id: 's8', title: 'Check screen reader labels', done: false },
      ],
    },
    {
      title: 'Finalize dashboard wireframe',
      description: 'Refine column spacing and tighten the progress bar alignment on cards.',
      column: 'in_progress',
      priority: 'high',
      progress: 67,
      dueDate: `${addDaysIso(1)}T16:00`,
      subtasks: [
        { id: 's9', title: 'Adjust column padding', done: true },
        { id: 's10', title: 'Tune drag tilt elevation', done: true },
        { id: 's11', title: 'Sign off with design lead', done: false },
      ],
    },
    {
      title: 'Map API action schemas',
      description: 'Document validation rules for create, move, update, and delete commands.',
      column: 'in_progress',
      priority: 'medium',
      progress: 50,
      dueDate: addDaysIso(3),
      subtasks: [
        { id: 's12', title: 'Validate due date strings', done: true },
        { id: 's13', title: 'Verify error toast flow', done: false },
      ],
    },
    {
      title: 'Brand color & theme exploration',
      description: 'Approved soft pink Backlog, neutral To Do, apricot In Progress, and green Completed.',
      column: 'completed',
      priority: 'medium',
      progress: 100,
      dueDate: addDaysIso(-2),
      subtasks: [
        { id: 's14', title: 'Light mode column tints', done: true },
        { id: 's15', title: 'Dark mode slate tints', done: true },
      ],
    },
    {
      title: 'Publish privacy & terms notes',
      description: 'Summarized data isolation and revocable invite link behavior.',
      column: 'completed',
      priority: 'low',
      progress: 100,
      dueDate: addDaysIso(-1),
      subtasks: [],
    },
  ];

  await Promise.all(
    sampleTasks.map((t, idx) =>
      createTask(boardId, {
        title: t.title,
        description: t.description,
        column: t.column,
        priority: t.priority,
        progress: t.progress,
        dueDate: t.dueDate,
        order: (idx + 1) * 100,
        assignee: idx % 2 === 0 ? currentMember : null,
        subtasks: t.subtasks,
      }),
    ),
  );

  return boardId;
}

export function serializeTaskForRestore(task: BoardTask) {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    column: task.column,
    priority: task.priority,
    order: task.order,
    progress: task.progress,
    dueDate: task.dueDate,
    subtasks: task.subtasks,
    links: task.links,
    assignee: task.assigneeId
      ? {
          uid: task.assigneeId,
          displayName: task.assigneeName,
          photoURL: task.assigneePhoto,
          role: 'editor' as const,
          inviteCodeUsed: '',
        }
      : null,
  };
}
