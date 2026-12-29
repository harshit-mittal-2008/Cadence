import { ArrowRight, Flag, MessageSquare, Paperclip, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ThemeToggle } from './ThemeToggle';

export function AuthScreen({ invitePending = false }: { invitePending?: boolean }) {
  const { signInWithGoogle, signingIn, authError } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Clean Top Bar */}
      <header className="w-full max-w-[1280px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-xl bg-[#0D9488] dark:bg-[#2DD4BF] text-white dark:text-[#0D1114] flex items-center justify-center shadow-xs">
            <svg viewBox="0 0 24 24" className="w-4.5 h-4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <rect x="4" y="5" width="4.5" height="14" rx="1.5" />
              <rect x="10.2" y="5" width="4.5" height="9" rx="1.5" />
              <rect x="16.4" y="5" width="3.6" height="12" rx="1.5" />
            </svg>
          </div>
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">Cadence</span>
        </div>

        <ThemeToggle />
      </header>

      {/* Main Split Showcase */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-6 py-8 md:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        <div className="lg:col-span-5 flex flex-col items-start">
          <h1
            className="font-display font-bold tracking-tight text-[var(--text-primary)] leading-[1.08] mb-5"
            style={{ fontSize: 'clamp(2.2rem, 4vw, 3.35rem)', textWrap: 'balance' }}
          >
            Organize work with clarity and an AI teammate.
          </h1>
          <p className="text-[15px] md:text-base leading-relaxed text-[var(--text-secondary)] mb-8 max-w-md">
            Keep personal goals or shared team boards neatly in sync across Backlog, To Do, In Progress, and Completed—and ask your built-in assistant to plan, move, or update tasks anytime.
          </p>

          {invitePending && (
            <div className="w-full max-w-sm mb-4 rounded-xl border border-[#0D9488]/30 bg-[#0D9488]/10 px-4 py-3 text-sm text-[var(--text-primary)]">
              You opened a shared board link. Sign in with Google to view that exact board.
            </div>
          )}

          {authError && (
            <div className="w-full max-w-sm mb-4 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={signingIn}
            className="inline-flex items-center justify-center gap-3 px-6 py-3 rounded-xl font-medium text-sm bg-[#111827] dark:bg-[#F1F5F9] text-white dark:text-[#0D1114] hover:opacity-90 active:scale-[0.99] transition-all shadow-sm cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            </svg>
            <span>{signingIn ? 'Signing in…' : 'Continue with Google'}</span>
            <ArrowRight className="w-4 h-4 opacity-70" />
          </button>

          <p className="mt-4 text-xs text-[var(--text-muted)]">
            Private boards by default · Share with a revocable invite code
          </p>
        </div>

        {/* Visual Board Preview (Static Illustration of Cadence Style) */}
        <div className="lg:col-span-7">
          <div className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 md:p-5 shadow-[0_18px_50px_-24px_rgba(15,23,42,0.18)] dark:shadow-[0_18px_50px_-24px_rgba(0,0,0,0.65)]">
            <div className="flex items-center justify-between gap-4 pb-4 mb-4 border-b border-[var(--border-subtle)]">
              <div className="min-w-0">
                <div className="font-display font-semibold text-sm text-[var(--text-primary)] truncate">
                  Product Launch Plan
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  Team workspace · 4 columns · Live sync
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5C451] text-[#3D2B00] text-xs font-semibold shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
                Ask AI
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* To Do column preview */}
              <div className="rounded-2xl p-2.5 flex flex-col gap-2.5" style={{ backgroundColor: 'var(--col-todo)' }}>
                <div className="flex items-center justify-between px-1 pt-0.5">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">To Do</span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">2</span>
                </div>
                <div className="rounded-xl bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)]">
                  <div className="text-[11px] font-medium text-amber-700 dark:text-amber-400 mb-1 flex items-center gap-1">
                    <Flag className="w-3 h-3" />
                    Medium
                  </div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] leading-snug">
                    Design notification banner
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-[10px] text-[var(--text-muted)] font-mono tabular-nums">
                    <span>Progress</span>
                    <span>0%</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden">
                    <div className="h-full w-0 bg-[#0D9488] dark:bg-[#2DD4BF] rounded-full" />
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)]">
                  <div className="text-[11px] font-medium text-rose-700 dark:text-rose-400 mb-1 flex items-center gap-1">
                    <Flag className="w-3 h-3" />
                    High
                  </div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] leading-snug">
                    QA dark mode contrast
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-[10px] text-[var(--text-muted)] font-mono tabular-nums">
                    <span>Today</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-0.5"><MessageSquare className="w-2.5 h-2.5" /> 2</span>
                  </div>
                </div>
              </div>

              {/* In Progress column preview */}
              <div className="rounded-2xl p-2.5 flex flex-col gap-2.5" style={{ backgroundColor: 'var(--col-in-progress)' }}>
                <div className="flex items-center justify-between px-1 pt-0.5">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">In Progress</span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">2</span>
                </div>
                <div className="rounded-xl bg-[var(--bg-surface)] p-3 shadow-[0_14px_28px_-14px_rgba(15,23,42,0.28)] border border-[var(--border-strong)] rotate-[1.6deg] translate-y-0.5">
                  <div className="text-[11px] font-medium text-rose-700 dark:text-rose-400 mb-1 flex items-center gap-1">
                    <Flag className="w-3 h-3" />
                    High
                  </div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] leading-snug">
                    Dashboard wireframe
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-[10px] text-[var(--text-muted)] font-mono tabular-nums">
                    <span>Progress</span>
                    <span>67%</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden">
                    <div className="h-full w-2/3 bg-[#0D9488] dark:bg-[#2DD4BF] rounded-full" />
                  </div>
                  <div className="mt-2 flex items-center justify-end gap-2 text-[10px] text-[var(--text-muted)] font-mono tabular-nums">
                    <span className="inline-flex items-center gap-0.5"><Paperclip className="w-2.5 h-2.5" /> 3</span>
                    <span className="inline-flex items-center gap-0.5"><MessageSquare className="w-2.5 h-2.5" /> 5</span>
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)] opacity-90">
                  <div className="text-[11px] font-medium text-teal-700 dark:text-teal-400 mb-1 flex items-center gap-1">
                    <Flag className="w-3 h-3" />
                    Low
                  </div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] leading-snug">
                    API action schemas
                  </div>
                </div>
              </div>

              {/* Completed column preview */}
              <div className="rounded-2xl p-2.5 flex flex-col gap-2.5" style={{ backgroundColor: 'var(--col-completed)' }}>
                <div className="flex items-center justify-between px-1 pt-0.5">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">Completed</span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">2</span>
                </div>
                <div className="rounded-xl bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)]">
                  <div className="text-xs font-semibold text-[var(--text-primary)] leading-snug">
                    Brand color palette
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-[10px] text-[var(--text-muted)] font-mono tabular-nums">
                    <span>Progress</span>
                    <span>100%</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden">
                    <div className="h-full w-full bg-[#0D9488] dark:bg-[#2DD4BF] rounded-full" />
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--bg-surface)] p-3 border border-dashed border-[var(--border-strong)] text-[11px] text-[var(--text-secondary)]">
                  “Move wireframe review to Completed and add a launch checklist.”
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
