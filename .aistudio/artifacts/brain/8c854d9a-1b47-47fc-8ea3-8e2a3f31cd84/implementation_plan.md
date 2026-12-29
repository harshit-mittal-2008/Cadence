# Cadence — Collaborative AI Kanban Workspace

A gorgeous, interactive Kanban workspace blending soft pastel column clarity with crisp, minimalist SaaS task cards, complete with Light/Dark/System theming, Google-authenticated private and shared team boards persisted in Firestore, and a built-in AI assistant that answers questions and creates, moves, or updates tasks on command.

## User Review & Critical Decisions

> [!IMPORTANT]
> **Database & Authentication Provisioning**: After you approve this plan, I will open the Firebase setup prompt so you can approve provisioning Firestore and Google Authentication for your persistent accounts and boards.

- **Confirmed Decision — Visual Blend & Theme Toggle**: Combines pastel column grouping and progress bars with crisp white/slate task cards, tactile drag-and-drop tilt elevation, and clean compact metadata. Includes a **Light / Dark / System** toggle in the navbar that follows OS preference by default and persists your manual choice.
- **Confirmed Decision — Default Columns**: Every new board starts with **Backlog**, **To Do**, **In Progress**, and **Completed**.
- **Confirmed Decision — Hands-On AI Assistant**: The built-in AI drawer reads your live board state to answer questions, summarize progress, and directly create, move, update, or delete tasks on command (with clear confirmation chips and one-click undo for moves and deletes).
- **Confirmed Decision — Private & Shared Team Boards**: Supports **both** modes. Anyone can sign in with their Google account to manage private personal boards, and can also create **Shared Team Boards** where collaborators join via a shareable invite code and receive task assignments.

> [!NOTE]
> **Invite Flow Default**: To keep user email addresses strictly private and prevent data exposure across accounts, shared team boards use a generated, revocable **invite code** (plus link copy) rather than a public directory of user emails. If you prefer email-based invitations later, we can extend this flow.

---

## 1. Overview & Core Concept

- **What It Does**: Cadence is a full-stack task management workspace centered on a responsive four-column Kanban board (**Backlog**, **To Do**, **In Progress**, **Completed**). Users switch seamlessly between **Board**, **List**, and **Overview** views, manage multiple private or shared project boards from a collapsible left sidebar, collaborate on tasks with subtasks, priority levels, due dates, comments, and assignees, and open an always-available AI assistant panel to ask questions or execute task actions conversationally.
- **Target Audience**: Individuals organizing personal goals and projects, as well as small product, design, or operations teams coordinating shared deliverables in real time.
- **Key Value**: Pairs serene visual focus with instant persistent cloud storage and an AI teammate that removes busywork—turning natural language like *"Move the pricing review to Completed and add a high-priority task to QA dark mode by Friday"* into live, saved board updates.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Landing & Sign-In**: Unauthenticated visitors see a clean, welcoming Cadence sign-in canvas showcasing the board aesthetic with a single **Continue with Google** button. On first sign-in, users arrive at an empty-state workspace with quick buttons to **Create First Board** or **Load Starter Board** (optional sample project with 8 tasks across the four columns).
2. **Workspace Navigation & Theme Switching**: The collapsible left sidebar holds a quick search trigger (`⌘K`), **Personal Boards** and **Shared Boards** lists, a **Join with Code** action, and account sign-out. The slim top bar shows the current board breadcrumb, view switcher tabs (**Board**, **List**, **Overview**), the **Light / Dark / System** theme toggle, a **Share** button (for team boards), and the **AI Assistant** toggle.
3. **Kanban Board Interaction**: Tasks sit inside soft, color-tinted rounded columns (**Backlog**, **To Do**, **In Progress**, **Completed**). Users drag and drop cards between columns with subtle tilt/elevation feedback, or use keyboard/card quick-move menus on touch devices. Each card surfaces priority flag and label, concise title and note snippet, a clean teal progress bar (auto-derived from subtasks or manually set), due date (highlighted in muted rose when due today or overdue), comment/subtask counts, and assignee avatar.
4. **Task Detail Drawer**: Clicking any card opens a slide-over detail editor where users edit title, description, column, priority, due date, assignee, progress slider, interactive subtask checklist, reference links/notes, and a live comment thread.
5. **List & Overview Views**: **List** presents a compact, sortable data grid for rapid triage and bulk status scanning. **Overview** displays live, database-derived metrics (total tasks, completion rate, overdue count, tasks by column, and priority distribution) with zero invented scoreboards.
6. **Integrated AI Assistant Drawer**: Opening **Ask AI** slides out a docked chat panel on the right. Users can ask board questions (*"What is overdue or high priority?"*, *"Summarize what's left in progress"*) or issue commands (*"Create 3 onboarding tasks in To Do"*, *"Move all finished items to Completed"*). When the assistant executes board changes, compact action confirmation cards appear inside the chat thread with an **Undo** control, and the board updates instantaneously in Firestore. Chat history persists per board.

### Visual Identity & Theme

- **Aesthetic Direction**: Refined, airy productivity SaaS blending soft pastel column anchors (inspired by friendly creative boards) with ultra-crisp neutral surfaces, disciplined hairline borders, and tactile motion (inspired by modern minimalist action boards).
- **Color Palette & Mood** (Dual Light / Dark tokens via Tailwind CSS v4 `@custom-variant dark` with complete surface/text/border pairs):

| Role | Light Mode | Dark Mode |
| --- | --- | --- |
| App Canvas (`--bg-canvas`) | `#F4F7F6` (soft airy mist) | `#0D1114` (deep cool slate) |
| Primary Surface (`--bg-surface`) | `#FFFFFF` | `#151B20` |
| Subtle Header / Sidebar (`--bg-subtle`) | `#FAFBFB` | `#11161A` |
| Backlog Column Tint | `#F1F3F5` | `#191F26` |
| To Do Column Tint | `#FCEAF4` (soft blush) | `#281B24` (muted plum) |
| In Progress Column Tint | `#FDEEDF` (warm apricot) | `#292018` (muted amber-slate) |
| Completed Column Tint | `#EAE7FD` (soft lavender) | `#1F1D2E` (muted indigo-slate) |
| Primary Accent (`--accent`) | `#0D9488` (deep teal progress & focus) | `#2DD4BF` |
| Highlight Action (`--accent-warm`) | `#F5C451` (warm amber active cue) | `#E5B84B` |
| Priority Semantic Hues | Low `#0F9D8A`, Medium `#D97706`, High `#DC2626` | Paired high-contrast tones + explicit text labels |
| Primary / Muted Text | `#111827` / `#5B6673` | `#F1F5F9` / `#94A3B8` |

- **Typography & Hierarchy**: **Plus Jakarta Sans** (600–700) for brand title, board headers, and column headings; **DM Sans** (400–500) for crisp task descriptions, chat prose, and controls; **JetBrains Mono** / `tabular-nums` for task counters, completion percentages, and due dates.
- **Component Styling & Spatial Math**: Nested rounded geometry (`r_column = 16px`, `r_card = 12px`, `p_column = 12px`), single-level elevation with hairline borders on resting cards and lifted tilted shadows only while dragging. Static metadata uses clean unboxed typography with subtle separators (`·`) rather than cluttered pill stacks; interactive controls stay single-line (`whitespace-nowrap shrink-0`).

### Interactive Feedback & Motion

- Fast, tactile transitions (`150ms–200ms`, `cubic-bezier(0.16, 1, 0.3, 1)`) using compositor-only `transform` and `opacity`.
- Dragged card lifts with subtle rotation (`rotate(1.8deg) scale(1.02)`) and highlights the target column drop zone.
- Clean skeleton placeholders during initial board loads, helpful empty states with primary CTAs inside empty columns/boards, non-intrusive toast notifications with **Undo** actions for moves and deletions, and graceful error recovery inside an application error boundary.

---

## 3. Key Product Decisions & Trade-Offs

- **Persistence — Firebase Firestore + Google Authentication**
  - *Chosen Approach*: Client-side Firebase SDK with Firestore real-time listeners (`onSnapshot`) scoped to the active board, backed by strict Zero-Trust Firestore security rules and Google Sign-In (`signInWithPopup`).
  - *Why*: Delivers durable multi-session cloud saves, true real-time sync for shared team boards, and account isolation without needing a custom SQL server or backend database credentials.
  - *Alternatives Considered*: Local browser storage was ruled out because the user specifically requested database persistence and multi-account/team support.

- **AI Assistant Execution — Server-Side Gemini Tool Calling + Client-Authoritative Firestore Writes**
  - *Chosen Approach*: The Express backend calls `@google/genai` (`gemini-helium`) via the Interactions API (`ai.interactions.create`) with function calling tool declarations (`createTask`, `moveTask`, `updateTask`, `deleteTask`). The server validates the requested actions and returns them alongside the model's natural-language reply. The browser applies the validated mutations to Firestore under the signed-in user's permissions and reports confirmation (plus an Undo stack) back in chat.
  - *Why*: Keeps the Gemini API key strictly on the server while respecting Firestore's per-user security rules directly—avoiding elevated server-side admin credentials that are unsupported on starter-tier cloud projects.
  - *Alternatives Considered*: Server-side admin database writes would break starter-tier project compatibility and bypass user-scoped security rules; read-only AI Q&A would miss the user's explicit request to create and move tasks on command.

- **Shared Board Access — Subcollection Membership + Revocable Invite Codes**
  - *Chosen Approach*: Store board membership in a scalable `members` subcollection under each board (`owner` / `editor` roles) and isolate private user emails in a private user document. Owners generate or rotate a shareable invite code to let teammates join.
  - *Why*: Prevents unbounded member arrays, enforces instant permission revocation via Firestore rules, and avoids exposing user emails to other accounts.

- **Theme System — OS-Aware Light / Dark / System Toggle**
  - *Chosen Approach*: Three-state segmented toggle (`Light`, `Dark`, `System`) listening to `window.matchMedia('(prefers-color-scheme: dark)')` when set to `System`, persisting explicit manual choices in `localStorage`, and synced to the `<html class="dark">` element before paint to avoid theme flashes.
  - *Why*: Satisfies the exact requested behavior while guaranteeing crisp contrast across both pastel light columns and refined dark slate columns.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Diagram

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                           Browser (React + Vite)                        │
│                                                                         │
│  ┌──────────────┐   ┌───────────────────────────────────────────────┐   │
│  │ Theme Layer  │   │              Auth & Data Provider             │   │
│  │ Light/Dark/  │   │  Firebase Auth (Google) + Firestore Client    │   │
│  │ System Sync  │   │  (Error Boundary, Membership & Quota Guards)  │   │
│  └──────┬───────┘   └───────────────────────┬───────────────────────┘   │
│         │                                   │                           │
│         ▼                                   ▼                           │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │                       Workspace Shell                            │   │
│  │  ┌───────────┐  ┌─────────────────────────────────────────────┐  │   │
│  │  │  Sidebar  │  │ Top Bar: Breadcrumb · View Tabs · Theme ·   │  │   │
│  │  │  Personal │  │ Share · Ask AI                              │  │   │
│  │  │  & Shared │  ├─────────────────────────┬───────────────────┤  │   │
│  │  │  Boards   │  │ Active View Container   │ AI Assistant      │  │   │
│  │  │  + ⌘K     │  │ • Board (4 Columns DnD) │ Slide-Over Drawer │  │   │
│  │  │           │  │ • List (Sortable Grid)  │ • Live Q&A        │  │   │
│  │  │           │  │ • Overview (Metrics)    │ • Action Chips    │  │   │
│  │  └───────────┘  │ + Task Detail Drawer    │   & One-Click Undo│  │   │
│  │                 └─────────────────────────┴─────────┬─────────┘  │   │
│  └─────────────────────────────────────────────────────┼────────────┘   │
└────────────────────────────────────────────────────────┼────────────────┘
                                                         │ POST /api/ai/chat
                                                         │ (prompt + live board
                                                         │  snapshot + history)
                                                         ▼
┌──────────────────────────────┐        ┌─────────────────────────────────┐
│   Firebase Cloud Platform    │        │    Express Server (server.ts)   │
│                              │        │                                 │
│  • Firebase Authentication   │        │  • Proxies @google/genai SDK    │
│    (Google Sign-In Popup)    │        │  • Model: gemini-helium         │
│  • Cloud Firestore Database  │        │  • Interactions API + Tools:    │
│    (Strict RBAC & Validation │        │    createTask / moveTask /      │
│     Security Rules)          │        │    updateTask / deleteTask      │
│                              │        │  • Server-side GEMINI_API_KEY   │
└──────────────────────────────┘        └─────────────────────────────────┘
```

### Data Model & State

- **User Profiles** *(PII isolated)*
  - Public card (`users/{uid}`): display name, avatar URL, and creation timestamp (for rendering assignee avatars safely inside boards).
  - Private profile (`users/{uid}/private/info`): email address, theme preference sync fallback, and personal settings—readable/writable only by that user.
- **Boards** (`boards/{boardId}`)
  - Title, description, type (`personal` or `team`), owner UID, active invite code hash/token (only for team boards), task count summary, timestamps.
  - Subcollection **`members/{uid}`**: role (`owner` or `editor`), display name, avatar URL, joined timestamp. Governs all access to the board's tasks, comments, and messages.
- **Invite Index** (`boardInvites/{inviteCode}`)
  - Maps a short random invite code to a `boardId` and `active` flag so a signed-in user who enters a valid code can read that board's invite metadata and join as a member safely (without listing all boards).
- **Tasks** (`boards/{boardId}/tasks/{taskId}`)
  - Title, description/notes, column (`backlog`, `todo`, `in_progress`, `completed`), priority (`low`, `medium`, `high`), order index, progress (`0–100`), optional due date string (`YYYY-MM-DD`), optional assignee UID/name/avatar snapshot, bounded subtasks list (max 20 items: id, title, done), bounded link attachments count/list (max 10), comment count, creator UID, timestamps.
- **Task Comments** (`boards/{boardId}/tasks/{taskId}/comments/{commentId}`)
  - Author UID, author display name/avatar, text body, server timestamp.
- **AI Chat Messages** (`boards/{boardId}/messages/{messageId}`)
  - Role (`user` or `assistant`), text content, optional bounded list of executed task action summaries (e.g., created/moved/updated task title and column), author UID, server timestamp.

### Interactive Component & State Mapping

- **Theme Toggle** → Updates `themePreference` (`light` | `dark` | `system`) in `localStorage`, resolves against `prefers-color-scheme`, and toggles `.dark` on `document.documentElement` immediately.
- **Board Switcher & Creation Modal** → Validates board name/type, creates the board document and initial `owner` member document in an atomic Firestore batch, and attaches a bounded `onSnapshot` listener for tasks.
- **Share / Join Team Board Modal** → Generates or rotates a random invite code (creating a `boardInvites/{code}` record) for team board owners; lets invitees paste a code to add themselves to `members/{uid}` and access the board.
- **Drag-and-Drop Columns & Card Quick-Move** → Updates local board order optimistically during drag, commits targeted `updateDoc` calls (`column`, `order`, `progress`, `updatedAt`) on drop, and rolls back with an error toast if Firestore rejects the write.
- **Task Detail Drawer** → Buffers edits in React state (never writing on keystrokes), validates lengths/dates against schema limits, persists on explicit save or subtask toggle, recalculates task progress automatically when subtasks exist, and streams task comments in a bounded query (`limit(50)`).
- **AI Assistant Drawer** → Sends user message + compact snapshot of current board tasks and team members + recent conversation history to `POST /api/ai/chat`. Server validates input, invokes `gemini-helium` with function tools, performs the continuation turn so the assistant responds naturally, and returns `{ reply, actions }`. Client applies validated `actions` to Firestore via batched writes (or deletes with an Undo snapshot cached in memory), records user/assistant messages in Firestore, and renders clear action chips inline.
- **Security & Quota Guardrails** → All collection queries are bounded with `limit(...)`, writes enforce `request.time` timestamps and strict key/size allowlists, demo board seeding runs only on explicit user click (never automatically on mount), and `firestore.rules` will be drafted, ESLint-audited, and deployed after Firebase provisioning.

### Key Sequence — AI Command Flow

```text
User types: "Move API mapping to In Progress and add a high-priority QA task"
   │
   ▼
Client ──POST /api/ai/chat──► Express Server ──interactions.create──► Gemini (gemini-helium)
                                                                             │
                                                     function_call steps ◄───┘
                                                     • moveTask(...)
                                                     • createTask(...)
                                                                             │
                                  continuation turn (function_result) ◄──────┘
                                                                             │
Client ◄─ { reply, actions[] } ── Express Server ◄── final output_text ──────┘
   │
   ├─► Validates & writes mutations to Firestore (user's own RBAC auth)
   ├─► Persists chat turns to boards/{boardId}/messages
   └─► Renders assistant reply + action confirmation chips with [Undo]
```
