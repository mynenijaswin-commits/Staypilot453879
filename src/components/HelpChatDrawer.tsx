import { useState } from 'react';
import { X, Send, MessageSquare } from 'lucide-react';
import { getIdToken } from '../firebase';
import type { NavSection, PlanKey } from '../types';

interface Msg {
  role: 'user' | 'assistant';
  text: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  pageContext: NavSection;
  planKey: PlanKey;
  snapshot: string;
}

export function HelpChatDrawer({ open, onClose, pageContext, planKey, snapshot }: Props) {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: 'assistant',
      text: 'Ask me about occupancy, pricing ideas, guest replies, or how to manage any screen in StayPilot.',
    },
  ]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  if (!open) return null;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    const nextHistory = [...messages, { role: 'user' as const, text }];
    setMessages(nextHistory);
    setDraft('');
    setSending(true);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/ai/help-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: text,
          history: messages.slice(-8),
          pageContext,
          planKey,
          snapshot,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not reach assistant.');
      setMessages([...nextHistory, { role: 'assistant', text: data.reply || 'No response.' }]);
    } catch (err) {
      setMessages([
        ...nextHistory,
        {
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Something went wrong. Please try again.',
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <aside
      className="fixed inset-y-0 right-0 z-50 w-full max-w-sm bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col"
      aria-label="StayPilot Assistant"
    >
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-teal-600" />
          <span className="text-sm font-semibold text-slate-900 dark:text-white">StayPilot Assistant</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close assistant"
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`text-sm leading-relaxed whitespace-pre-wrap rounded-lg px-3.5 py-2.5 ${
              m.role === 'user'
                ? 'ml-6 bg-[#0b192c] dark:bg-teal-600 text-white'
                : 'mr-4 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
            }`}
          >
            {m.text}
          </div>
        ))}
        {sending && (
          <div className="mr-4 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs rounded-lg px-3.5 py-2.5">
            Thinking…
          </div>
        )}
      </div>

      <form onSubmit={send} className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask about this view…"
          className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          aria-label="Send message"
          className="px-3 py-2 rounded-lg bg-[#0b192c] dark:bg-teal-600 text-white disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </aside>
  );
}
