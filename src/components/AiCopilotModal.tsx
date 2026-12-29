import { useEffect, useState } from 'react';
import { Copy, Check, AlertCircle, Send } from 'lucide-react';
import { Modal } from './Modal';
import { getIdToken } from '../firebase';
import type { AiTool, PlanKey } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  planKey: PlanKey;
  snapshot: string;
}

const DEFAULT_TOOLS: AiTool[] = [
  {
    id: 'guest_message',
    name: 'Guest Message Writer',
    category: 'guest',
    creditCost: 1,
    description: 'Draft warm check-in instructions, early arrival upsells, and recovery messages.',
    placeholder: 'e.g. Draft warm check-in instructions with early check-in upsell ($25).',
  },
  {
    id: 'pricing_tip',
    name: 'Smart Rate Quick-Tip',
    category: 'revenue',
    creditCost: 1,
    description: 'Get nightly pricing guidance based on your live occupancy and ADR.',
    placeholder: 'e.g. Weekend coming up with local demand spike. How should we adjust rates?',
  },
  {
    id: 'ops_digest',
    name: 'Daily Ops Digest',
    category: 'ops',
    creditCost: 1,
    description: 'Create a prioritized shift checklist for front desk, housekeeping, and maintenance.',
    placeholder: 'e.g. Prepare shift checklist for today’s check-ins, room turns, and open tasks.',
  },
  {
    id: 'sop_builder',
    name: 'Policy & SOP Builder',
    category: 'ops',
    creditCost: 2,
    description: 'Build deployable staff SOPs and escalation playbooks.',
    placeholder: 'e.g. Write an SOP for late-night arrivals and keycard issues.',
  },
];

export function AiCopilotModal({ open, onClose, planKey, snapshot }: Props) {
  const [tools, setTools] = useState<AiTool[]>(DEFAULT_TOOLS);
  const [selectedId, setSelectedId] = useState('guest_message');
  const [tone, setTone] = useState('professional');
  const [prompt, setPrompt] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [aiConfigured, setAiConfigured] = useState(true);
  const [creditsRemaining, setCreditsRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    (async () => {
      try {
        const token = await getIdToken();
        const res = await fetch(`/api/ai/status?planKey=${encodeURIComponent(planKey)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!active) return;
        setAiConfigured(Boolean(data.aiConfigured));
        if (Array.isArray(data.tools) && data.tools.length) setTools(data.tools);
        if (typeof data.creditsRemaining === 'number') setCreditsRemaining(data.creditsRemaining);
      } catch {
        // non-blocking
      }
    })();
    return () => {
      active = false;
    };
  }, [open, planKey]);

  const currentTool = tools.find((t) => t.id === selectedId) || tools[0];

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) {
      setError('Enter a short request first.');
      return;
    }
    setError('');
    setOutput('');
    setLoading(true);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/ai/copilot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tool: currentTool.id,
          prompt,
          tone,
          planKey,
          snapshot,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI request failed.');
      setOutput(data.output || '');
      if (typeof data.creditsRemaining === 'number') setCreditsRemaining(data.creditsRemaining);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="AI Copilot"
      subtitle={
        creditsRemaining !== null
          ? `Grounded in your active property snapshot · ${creditsRemaining.toLocaleString()} credits remaining`
          : 'Grounded in your active property snapshot'
      }
      maxWidth="max-w-3xl"
    >
      {!aiConfigured && (
        <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-800 dark:text-amber-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>GEMINI_API_KEY is not configured yet. Add it in Settings &gt; Secrets to run AI tools.</span>
        </div>
      )}

      <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2 mb-5">
        {tools.map((t) => {
          const active = t.id === selectedId;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSelectedId(t.id);
                setError('');
              }}
              className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                active
                  ? 'border-teal-600 bg-teal-50/60 dark:bg-teal-950/30 text-slate-900 dark:text-white'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="text-xs font-semibold">{t.name}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{t.description}</div>
            </button>
          );
        })}
      </div>

      <form onSubmit={handleRun} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="copilot-prompt">
            Request for {currentTool?.name}
          </label>
          <select
            value={tone}
            onChange={(e) => setTone(e.target.value)}
            aria-label="Response tone"
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="professional">Professional tone</option>
            <option value="warm">Warm tone</option>
            <option value="concise">Concise tone</option>
            <option value="executive">Executive tone</option>
            <option value="luxurious">Luxurious tone</option>
          </select>
        </div>

        <textarea
          id="copilot-prompt"
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={currentTool?.placeholder}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
        />

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0b192c] dark:bg-teal-600 text-white text-sm font-medium hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            {loading ? 'Generating…' : 'Generate Response'}
          </button>
        </div>
      </form>

      {output && (
        <div className="mt-6 border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50 dark:bg-slate-950 p-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-200 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Result</span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
            {output}
          </pre>
        </div>
      )}
    </Modal>
  );
}
