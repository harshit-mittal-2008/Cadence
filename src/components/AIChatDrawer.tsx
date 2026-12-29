import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  CheckCircle2,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react';
import type { ChatMessage } from '../types';
import { clearBoardChat } from '../lib/boardService';

interface AIChatDrawerProps {
  open: boolean;
  boardId: string;
  boardTitle: string;
  messages: ChatMessage[];
  sending: boolean;
  errorMsg: string | null;
  onSendMessage: (text: string) => Promise<void>;
  onClearError: () => void;
  onClose: () => void;
  onToast: (text: string, kind?: 'info' | 'success' | 'error') => void;
}

const SUGGESTIONS = [
  'Summarize what is currently In Progress',
  'Which tasks are high priority or due soon?',
  'Add a medium-priority task to review launch docs',
  'Create 3 quick QA checklist tasks',
];

export function AIChatDrawer({
  open,
  boardId,
  boardTitle,
  messages,
  sending,
  errorMsg,
  onSendMessage,
  onClearError,
  onClose,
  onToast,
}: AIChatDrawerProps) {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length, sending]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = 140; // ~7 lines at 20px line-height (fits at least 5 lines without scrolling)
    const nextHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${Math.max(nextHeight, 24)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [input, open]);

  if (!open) return null;

  const sendMessage = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || sending) return;
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = '24px';
      textareaRef.current.style.overflowY = 'hidden';
    }
    await onSendMessage(clean);
  };

  const handleClear = async () => {
    try {
      await clearBoardChat(boardId);
      onClearError();
      onToast('Chat history cleared.', 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to clear chat.', 'error');
    }
  };

  return (
    <aside
      aria-label="Cadence AI Assistant"
      className="fixed inset-y-0 right-0 z-30 w-full sm:w-[360px] lg:static lg:h-full lg:w-[350px] lg:shrink-0 bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] flex flex-col animate-slide-in-right shadow-xl lg:shadow-none"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#F5C451] text-[#3D2B00] flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-semibold text-[var(--text-primary)] leading-tight truncate">
              Board Assistant
            </div>
            <div className="text-[11px] text-[var(--text-muted)] truncate">
              Asks & manages tasks on {boardTitle}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClear()}
              title="Clear chat history"
              aria-label="Clear chat history"
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close assistant"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto cadence-scroll px-4 py-4 space-y-4">
        {messages.length === 0 && !sending && (
          <div className="space-y-4">
            <div className="rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-3.5">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Ask about your tasks, deadlines, or workload—or tell me to create, move, update, or remove cards right on the board.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)] px-1">Try asking</div>
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void sendMessage(s)}
                  className="w-full text-left px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                m.role === 'user'
                  ? 'bg-[#0D9488] dark:bg-[#2DD4BF] text-white dark:text-[#0D1114] rounded-br-sm'
                  : 'bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)] rounded-bl-sm'
              }`}
            >
              {m.role === 'assistant' ? (
                <div className="prose prose-sm dark:prose-invert max-w-none [&_p]:my-1 [&_ul]:my-1.5 [&_ul]:pl-4 [&_li]:my-0.5 [&_strong]:font-semibold">
                  <ReactMarkdown>{m.content}</ReactMarkdown>
                </div>
              ) : (
                <span className="whitespace-pre-wrap break-words">{m.content}</span>
              )}
            </div>

            {m.actions && m.actions.length > 0 && (
              <div className="mt-1.5 flex flex-col gap-1 w-full max-w-[92%]">
                {m.actions.map((a, idx) => (
                  <div
                    key={`${m.id}-act-${idx}`}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] border ${
                      a.status === 'failed'
                        ? 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300'
                        : 'bg-teal-500/10 border-teal-500/20 text-teal-800 dark:text-teal-300'
                    }`}
                  >
                    {a.status === 'failed' ? (
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="truncate">{a.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {sending && (
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] px-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0D9488] dark:text-[#2DD4BF]" />
            Thinking and checking your board…
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] shrink-0"
      >
        <div className="flex items-end gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 focus-within:ring-2 focus-within:ring-[#0D9488]/35 dark:focus-within:ring-[#2DD4BF]/35">
          <textarea
            ref={textareaRef}
            rows={1}
            maxLength={2000}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder="Ask a question or command a task…"
            className="flex-1 min-w-0 text-[13px] leading-5 bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-none focus:outline-none min-h-[24px] max-h-[140px] py-0.5 cadence-scroll"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            aria-label="Send message"
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center bg-[#0D9488] dark:bg-[#2DD4BF] text-white dark:text-[#0D1114] hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    </aside>
  );
}
