import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import QRCode from 'qrcode';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

const firebaseConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8')
);

const QR_SIGNING_SECRET: string = (process.env.QR_SIGNING_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

const PLAN_LIMITS = {
  starter: { name: 'Starter', creditsMonth: 100, thinkingLevel: 'low' as const, statsTier: 0 },
  professional: { name: 'Professional', creditsMonth: 500, thinkingLevel: 'low' as const, statsTier: 1 },
  enterprise: { name: 'Enterprise', creditsMonth: 5000, thinkingLevel: 'medium' as const, statsTier: 2 },
  scale: { name: 'Chain Scale', creditsMonth: 25000, thinkingLevel: 'high' as const, statsTier: 3 },
  sovereign: { name: 'Global Sovereign', creditsMonth: 100000, thinkingLevel: 'xhigh' as const, statsTier: 4 },
};
type PlanKey = keyof typeof PLAN_LIMITS;

const AI_TOOLS = [
  {
    id: 'guest_message',
    name: 'Guest Message Writer',
    category: 'guest',
    creditCost: 1,
    description: 'Draft warm check-in instructions, early arrival upsells, and guest recovery messages.',
    placeholder: 'e.g. Draft warm check-in instructions with early check-in upsell ($25) and Wi-Fi placeholder.',
  },
  {
    id: 'review_response',
    name: 'Review & Recovery Responder',
    category: 'guest',
    creditCost: 1,
    description: 'Write empathetic, reputation-safe replies to 1-star to 5-star guest reviews.',
    placeholder: 'e.g. Reply to a 3-star review praising friendly staff but mentioning street noise on floor 2.',
  },
  {
    id: 'marketing_copy',
    name: 'Listing & Promo Copywriter',
    category: 'revenue',
    creditCost: 1,
    description: 'Generate OTA descriptions, direct-booking campaigns, and seasonal promo emails.',
    placeholder: 'e.g. Write a punchy promo email offering 15% off direct mid-week bookings.',
  },
  {
    id: 'pricing_tip',
    name: 'Smart Rate Quick-Tip',
    category: 'revenue',
    creditCost: 1,
    description: 'Get nightly pricing direction grounded in your live occupancy, ADR, and RevPAR.',
    placeholder: 'e.g. Weekend festival nearby with 72% occupancy and current ADR $110. Should we raise rates?',
  },
  {
    id: 'ops_digest',
    name: 'Daily Ops Digest',
    category: 'ops',
    creditCost: 1,
    description: 'Generate a prioritized shift checklist for front desk, housekeeping, and maintenance.',
    placeholder: 'e.g. 6 arrivals after 3pm, 2 early checkout requests, Room 204 AC inspection pending.',
  },
  {
    id: 'revenue_forecast',
    name: 'Portfolio Revenue Forecast',
    category: 'revenue',
    creditCost: 2,
    description: 'Draft 30/60/90-day occupancy, ADR, and direct-channel shift scenarios.',
    placeholder: 'e.g. Project next 90 days assuming +8% direct booking shift and flat expenses.',
  },
  {
    id: 'sop_builder',
    name: 'Policy & SOP Builder',
    category: 'ops',
    creditCost: 2,
    description: 'Create staff SOPs, SLA escalation steps, and overbooking recovery playbooks.',
    placeholder: 'e.g. Create an SOP for after-hours lockouts, VIP arrivals, and refund escalations.',
  },
];

const TOOL_MAP = new Map(AI_TOOLS.map((t) => [t.id, t]));
const ALLOWED_TONES = new Set(['professional', 'warm', 'concise', 'executive', 'luxurious']);
const ALLOWED_PAGES = new Set(['dashboard', 'bookings', 'rooms', 'guests', 'tasks', 'finances', 'analytics', 'properties', 'qr', 'billing']);

const usageStore = new Map<string, number>();
function getUsageKey(uid: string): string {
  return `${uid}:${new Date().toISOString().slice(0, 7)}`;
}
function getCreditsUsed(uid: string): number {
  return usageStore.get(getUsageKey(uid)) || 0;
}
function addCreditsUsed(uid: string, amount: number): number {
  const k = getUsageKey(uid);
  const next = (usageStore.get(k) || 0) + amount;
  usageStore.set(k, next);
  return next;
}

const rateBuckets = new Map<string, number[]>();
function createRateLimiter(maxRequests: number, windowMs: number, prefix: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const auth = req.get('authorization') || '';
    const id = auth ? auth.slice(-24) : (req.ip || 'anon');
    const key = `${prefix}:${id}`;
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (rateBuckets.get(key) || []).filter((ts) => ts > cutoff);
    if (recent.length >= maxRequests) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000))));
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    recent.push(now);
    rateBuckets.set(key, recent);
    next();
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function safeStatus(status: unknown, fallback = 500): number {
  const n = Number(status);
  return Number.isInteger(n) && n >= 400 && n < 600 ? n : fallback;
}

function extractBearer(req: Request): string {
  const h = req.get('authorization') || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : '';
}

interface VerifiedUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}

async function verifyFirebaseUser(req: Request): Promise<VerifiedUser> {
  const idToken = extractBearer(req);
  if (!idToken) {
    const err = new Error('Please sign in to continue.') as Error & { status?: number };
    err.status = 401;
    throw err;
  }
  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!resp.ok) {
    const err = new Error('Your session expired. Please sign in again.') as Error & { status?: number };
    err.status = 401;
    throw err;
  }
  const data = (await resp.json()) as {
    users?: Array<{ localId?: string; email?: string; displayName?: string; emailVerified?: boolean }>;
  };
  const u = data.users?.[0];
  if (!u?.localId) {
    const err = new Error('Invalid user session.') as Error & { status?: number };
    err.status = 401;
    throw err;
  }
  return {
    uid: u.localId,
    email: u.email || '',
    displayName: u.displayName || '',
    emailVerified: Boolean(u.emailVerified),
  };
}

function signQrPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', QR_SIGNING_SECRET)
    .update(payloadB64)
    .digest('base64url')
    .slice(0, 16);
}

function sanitizeSnapshot(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, 3500);
}

function resolvePlanKey(raw: unknown): PlanKey {
  const k = String(raw || 'starter').toLowerCase();
  return Object.prototype.hasOwnProperty.call(PLAN_LIMITS, k) ? (k as PlanKey) : 'starter';
}

function classifyGeminiError(err: unknown): { status: number; message: string } {
  const anyErr = err as { message?: string; status?: number; code?: number };
  const msg = String(anyErr?.message || 'AI request failed.');
  const status = safeStatus(anyErr?.status || anyErr?.code, 500);
  if (/API_KEY_INVALID|API key not valid/i.test(msg)) {
    return { status: 400, message: 'The configured GEMINI_API_KEY is invalid. Check Settings > Secrets.' };
  }
  if (/PERMISSION_DENIED/i.test(msg) || status === 403) {
    return { status: 403, message: 'Permission denied by Gemini API. Check GEMINI_API_KEY in Settings > Secrets.' };
  }
  if (/RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg) || status === 429) {
    return { status: 429, message: 'AI rate limit reached. Please wait a moment and try again.' };
  }
  return { status, message: 'StayPilot AI could not complete that request. Please try again.' };
}

function enforceSameOrigin(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const origin = req.get('origin');
  if (!origin) return next();
  const host = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim().toLowerCase();
  if (!host) return next();
  try {
    if (new URL(origin).host.toLowerCase() === host) return next();
  } catch {
    // fall through
  }
  res.status(403).json({ error: 'Cross-origin request blocked.' });
}

const app = express();
app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    firebaseProject: firebaseConfig.projectId,
  });
});

// AI routes
app.use('/api/ai', enforceSameOrigin, createRateLimiter(30, 60_000, 'ai'), express.json({ limit: '128kb' }));

app.get('/api/ai/status', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const aiConfigured = Boolean((process.env.GEMINI_API_KEY || '').trim());
  try {
    const user = await verifyFirebaseUser(req);
    const planKey = resolvePlanKey(req.query.planKey);
    const limits = PLAN_LIMITS[planKey];
    const used = getCreditsUsed(user.uid);
    res.json({
      authenticated: true,
      aiConfigured,
      planKey,
      planName: limits.name,
      creditsLimit: limits.creditsMonth,
      creditsUsed: used,
      creditsRemaining: Math.max(0, limits.creditsMonth - used),
      tools: AI_TOOLS,
    });
  } catch (err) {
    const e = err as Error & { status?: number };
    res.status(safeStatus(e.status, 401)).json({
      authenticated: false,
      aiConfigured,
      error: e.message,
      tools: AI_TOOLS,
    });
  }
});

app.post('/api/ai/copilot', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const user = await verifyFirebaseUser(req);
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const tool = TOOL_MAP.get(String(body.tool || '').trim());
    if (!tool) {
      res.status(400).json({ error: 'Please select a valid AI tool.' });
      return;
    }
    const promptText = String(body.prompt || '').trim();
    if (!promptText || promptText.length > 3000) {
      res.status(400).json({ error: 'Please enter a request between 1 and 3,000 characters.' });
      return;
    }
    const planKey = resolvePlanKey(body.planKey);
    const limits = PLAN_LIMITS[planKey];
    const used = getCreditsUsed(user.uid);
    if (used + tool.creditCost > limits.creditsMonth) {
      res.status(429).json({ error: `Monthly ${limits.name} AI allowance (${limits.creditsMonth} credits) reached.` });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'AI is not configured yet. Add GEMINI_API_KEY in Settings > Secrets.' });
      return;
    }
    const rawTone = String(body.tone || 'professional').toLowerCase();
    const tone = ALLOWED_TONES.has(rawTone) ? rawTone : 'professional';
    const snapshot = sanitizeSnapshot(body.snapshot);
    const input = [
      `Tool: ${tool.name}`,
      snapshot ? `\nLive Property Snapshot:\n${snapshot}` : '',
      `\nRequest:\n${promptText}`,
    ].filter(Boolean).join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input,
      system_instruction: [
        'You are StayPilot AI Copilot, a hospitality operations and revenue strategist.',
        `Tone: ${tone}.`,
        'Use concise plain text with short headings (##) and bullet points (-). No raw HTML or code fences.',
        'Do not fabricate historical numbers absent from the snapshot; label projections clearly as illustrative.',
      ].join('\n'),
      generation_config: { thinking_level: limits.thinkingLevel },
      store: false,
    });

    const output = (interaction.output_text || '').trim();
    if (!output) {
      res.status(502).json({ error: 'AI returned an empty response. Please try again.' });
      return;
    }
    const nextUsed = addCreditsUsed(user.uid, tool.creditCost);
    res.json({
      tool: tool.id,
      toolName: tool.name,
      output,
      creditsCharged: tool.creditCost,
      creditsUsed: nextUsed,
      creditsLimit: limits.creditsMonth,
      creditsRemaining: Math.max(0, limits.creditsMonth - nextUsed),
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const e = err as Error & { status?: number };
    if (e.status === 401) {
      res.status(401).json({ error: e.message });
      return;
    }
    const mapped = classifyGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/help-chat', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const user = await verifyFirebaseUser(req);
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const message = String(body.message || '').trim();
    if (!message || message.length > 2000) {
      res.status(400).json({ error: 'Please enter a message under 2,000 characters.' });
      return;
    }
    const planKey = resolvePlanKey(body.planKey);
    const limits = PLAN_LIMITS[planKey];
    const used = getCreditsUsed(user.uid);
    if (used + 1 > limits.creditsMonth) {
      res.status(429).json({ error: `Monthly AI allowance (${limits.creditsMonth} credits) reached.` });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'AI is not configured yet. Add GEMINI_API_KEY in Settings > Secrets.' });
      return;
    }
    const rawPage = String(body.pageContext || 'dashboard').toLowerCase();
    const pageContext = ALLOWED_PAGES.has(rawPage) ? rawPage : 'dashboard';
    const snapshot = sanitizeSnapshot(body.snapshot);
    const rawHistory = Array.isArray(body.history) ? body.history.slice(-10) : [];
    const inputSteps: Array<{ type: 'user_input' | 'model_output'; content: Array<{ type: 'text'; text: string }> }> = [];
    for (const turn of rawHistory) {
      const t = turn as { role?: string; text?: string };
      const text = String(t?.text || '').trim().slice(0, 1200);
      if (!text) continue;
      if (t.role === 'user') inputSteps.push({ type: 'user_input', content: [{ type: 'text', text }] });
      else if (t.role === 'assistant') inputSteps.push({ type: 'model_output', content: [{ type: 'text', text }] });
    }
    inputSteps.push({ type: 'user_input', content: [{ type: 'text', text: message }] });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputSteps,
      system_instruction: [
        `You are StayPilot Assistant helping an operator on the "${pageContext}" page.`,
        'Be concise, practical, and grounded strictly in the live snapshot when provided.',
        'Format with clean plain text and short bullets (-) when helpful. No raw HTML or code fences.',
        snapshot ? `\nLive Snapshot:\n${snapshot}` : '',
      ].filter(Boolean).join('\n'),
      generation_config: { thinking_level: limits.thinkingLevel },
      store: false,
    });

    const reply = (interaction.output_text || '').trim();
    if (!reply) {
      res.status(502).json({ error: 'AI returned an empty reply. Please try again.' });
      return;
    }
    const nextUsed = addCreditsUsed(user.uid, 1);
    res.json({
      reply,
      creditsUsed: nextUsed,
      creditsLimit: limits.creditsMonth,
      creditsRemaining: Math.max(0, limits.creditsMonth - nextUsed),
    });
  } catch (err) {
    const e = err as Error & { status?: number };
    if (e.status === 401) {
      res.status(401).json({ error: e.message });
      return;
    }
    const mapped = classifyGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// QR Pass signing & verification (HMAC signed)
app.use('/api/qr', enforceSameOrigin, createRateLimiter(60, 60_000, 'qr'), express.json({ limit: '32kb' }));

app.post('/api/qr/generate', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const user = await verifyFirebaseUser(req);
    const guestId = String((req.body as { guestId?: string })?.guestId || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(guestId)) {
      res.status(400).json({ error: 'Invalid guest identifier.' });
      return;
    }
    const payloadB64 = Buffer.from(
      JSON.stringify({ v: 1, gid: guestId, oid: user.uid }),
      'utf8'
    ).toString('base64url');
    const passCode = `SP1.${payloadB64}.${signQrPayload(payloadB64)}`;
    const qrDataUrl = await QRCode.toDataURL(passCode, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#0b192c', light: '#ffffff' },
    });
    res.json({
      passCode,
      shortCode: `SP-${guestId.slice(0, 8).toUpperCase()}`,
      qrDataUrl,
      issuedAt: new Date().toISOString(),
    });
  } catch (err) {
    const e = err as Error & { status?: number };
    res.status(safeStatus(e.status, 401)).json({ error: e.message || 'Could not generate QR pass.' });
  }
});

app.post('/api/qr/verify', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const user = await verifyFirebaseUser(req);
    const raw = String((req.body as { code?: string })?.code || '').trim();
    if (!raw || raw.length > 600) {
      res.status(400).json({ error: 'Enter or scan a valid StayPilot QR pass or booking reference.' });
      return;
    }
    if (raw.startsWith('SP1.')) {
      const parts = raw.split('.');
      if (parts.length !== 3) {
        res.status(400).json({ error: 'Invalid StayPilot QR pass format.' });
        return;
      }
      const [, payloadB64, sig] = parts;
      const expected = signQrPayload(payloadB64);
      const sigBuf = Buffer.from(sig);
      const expBuf = Buffer.from(expected);
      const sigValid = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
      const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
        v?: number;
        gid?: string;
        oid?: string;
      };
      if (parsed.v !== 1 || !parsed.gid || !parsed.oid) {
        res.status(400).json({ error: 'Invalid QR pass payload.' });
        return;
      }
      if (parsed.oid !== user.uid) {
        res.status(403).json({ error: 'This QR pass belongs to a different workspace.' });
        return;
      }
      res.json({ kind: 'guest_pass', guestId: parsed.gid, sigVerified: sigValid });
      return;
    }
    if (/^SP-[A-Z0-9]{4,20}$/i.test(raw)) {
      res.json({ kind: 'booking_ref', reference: raw.toUpperCase(), sigVerified: false });
      return;
    }
    res.status(400).json({ error: 'Unrecognized code. Scan a StayPilot pass or enter a reference like SP-AB12CD.' });
  } catch (err) {
    const e = err as Error & { status?: number };
    res.status(safeStatus(e.status, 401)).json({ error: e.message || 'Could not verify QR code.' });
  }
});

// Unknown API routes return JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err: Error & { status?: number }, req: Request, res: Response, _next: NextFunction) => {
    const status = safeStatus(err?.status, 500);
    if (req.path.startsWith('/api/')) {
      res.status(status).json({ error: status >= 500 ? 'Internal server error.' : err.message });
      return;
    }
    res.status(status).type('text/plain').send(status >= 500 ? 'Internal server error.' : 'Bad request.');
  });

  app.listen(PORT, HOST, () => {
    console.log(`StayPilot running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start StayPilot:', err);
  process.exit(1);
});
