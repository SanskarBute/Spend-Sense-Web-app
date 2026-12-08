import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseAllowedOrigins(): string[] | boolean {
  const appUrl = process.env.APP_URL;
  if (appUrl && appUrl !== 'MY_APP_URL') {
    return [appUrl, 'http://localhost:3000', 'http://127.0.0.1:3000'];
  }
  return true;
}

// =========================================================
// IN-MEMORY HACKATHON DATABASE
// =========================================================

interface StudentExpense {
  id: number;
  time: string;
  amount: number;
  category: string;
  rail: string;
  justification: string;
  emotion: string;
  therapistResponse: string;
}

interface VaultItem {
  id: number;
  itemName: string;
  price: number;
  secondsLeft: number;
  lockedAt: string;
}

interface EnterpriseTransaction {
  time: string;
  employee: string;
  vendor: string;
  amount: number;
  reason: string;
  status: 'flagged' | 'approved';
}

interface SubscriptionItem {
  id: string;
  name: string;
  price: number;
  renewal: string;
  alert: boolean;
  status: 'Active' | 'Cancelled';
}

const studentStats = {
  streakDays: 14,
  streakPoints: 420,
  totalSaved: 246.5,
  budgetSpent: 672.0,
  budgetLimit: 800.0,
};

const studentExpenses: StudentExpense[] = [
  {
    id: 101,
    time: 'Dec 7, 21:10',
    amount: 20.0,
    category: 'Food & Late Night',
    rail: 'Apple Pay',
    justification: 'Bought a large pizza because I was stressed about my midterm',
    emotion: 'Stress',
    therapistResponse:
      'Totally understandable during midterms, though late-night stress ordering has popped up a few times this week. A quick walk outside or free campus study snack next time can help reset without the spend.',
  },
  {
    id: 102,
    time: 'Dec 7, 14:25',
    amount: 18.5,
    category: 'Groceries',
    rail: 'Google Pay / UPI',
    justification: 'Weekly produce & oatmeal for apartment',
    emotion: 'Essential',
    therapistResponse:
      'Great intentional choice stocking up on groceries for the week. Planning meals ahead keeps your streak strong and cuts down impulse orders.',
  },
  {
    id: 103,
    time: 'Dec 6, 19:40',
    amount: 15.0,
    category: 'Food & Late Night',
    rail: 'Campus Debit',
    justification: 'Burger at Union Grill with dorm friends',
    emotion: 'Peer Pressure',
    therapistResponse:
      'Eating out with friends is fun, and noticing social triggers is half the battle. Next time, suggest splitting or checking nearby campus canteen options first.',
  },
  {
    id: 104,
    time: 'Dec 6, 11:15',
    amount: 4.5,
    category: 'Transport',
    rail: 'Apple Pay',
    justification: 'Metro pass top-up for lab commute',
    emotion: 'Essential',
    therapistResponse:
      'Essential transit spend logged cleanly. Keeping your commute predictable protects your monthly allowance.',
  },
];

const cooldownVault: VaultItem[] = [
  {
    id: 1,
    itemName: 'Oversized Campus Hoodie',
    price: 68.0,
    secondsLeft: 85272,
    lockedAt: new Date().toISOString(),
  },
  {
    id: 2,
    itemName: 'Mechanical Keycaps Set',
    price: 44.0,
    secondsLeft: 50925,
    lockedAt: new Date().toISOString(),
  },
];

const enterpriseTransactions48h: EnterpriseTransaction[] = [
  {
    time: 'Dec 7, 20:42',
    employee: 'Elena Rostova (Sales)',
    vendor: 'Bistro Veranda',
    amount: 200.0,
    reason: 'Q4 renewal dinner with Northstar Logistics VP',
    status: 'flagged',
  },
  {
    time: 'Dec 7, 17:15',
    employee: 'Marcus Vance (Infra)',
    vendor: 'Amazon Web Services',
    amount: 480.0,
    reason: 'Production cluster autoscale',
    status: 'approved',
  },
  {
    time: 'Dec 7, 14:08',
    employee: 'Priya Nair (Design)',
    vendor: 'Figma Organization',
    amount: 144.0,
    reason: '3 contractor seats for Q1 sprint',
    status: 'approved',
  },
  {
    time: 'Dec 6, 19:30',
    employee: 'Liam Chen (Ops)',
    vendor: 'Delta Air Lines',
    amount: 612.4,
    reason: 'Client onboarding flight to Chicago',
    status: 'approved',
  },
  {
    time: 'Dec 6, 11:20',
    employee: 'Sarah Jenkins (HR)',
    vendor: 'Blue Bottle Coffee',
    amount: 94.0,
    reason: 'Candidate panel refreshments',
    status: 'approved',
  },
];

const subscriptionsByMode: Record<'student' | 'enterprise' | 'startup', SubscriptionItem[]> = {
  student: [
    { id: 's1', name: 'Spotify Premium Student', price: 5.99, renewal: 'Dec 18', alert: false, status: 'Active' },
    { id: 's2', name: 'Amazon Prime Student', price: 7.49, renewal: 'Dec 10 (3 days)', alert: true, status: 'Active' },
    { id: 's3', name: 'Notion Plus Education', price: 0.0, renewal: 'Verified .edu', alert: false, status: 'Active' },
    { id: 's4', name: 'Adobe Creative Cloud', price: 19.99, renewal: 'Dec 22', alert: false, status: 'Active' },
  ],
  enterprise: [
    { id: 'e1', name: 'Slack Business+ (36 seats)', price: 450.0, renewal: 'Jan 1', alert: false, status: 'Active' },
    { id: 'e2', name: 'Figma Organization (4 unused seats)', price: 540.0, renewal: 'Dec 11 (4 days)', alert: true, status: 'Active' },
    { id: 'e3', name: 'AWS Enterprise Support', price: 1200.0, renewal: 'Jan 1', alert: false, status: 'Active' },
    { id: 'e4', name: 'Notion Enterprise', price: 280.0, renewal: 'Dec 28', alert: false, status: 'Active' },
  ],
  startup: [
    { id: 'st1', name: 'Google Workspace Startup ($1,200 Credits)', price: 0.0, renewal: '11 mos left', alert: false, status: 'Active' },
    { id: 'st2', name: 'AWS Activate ($5,000 Credits)', price: 0.0, renewal: '24 mos left', alert: false, status: 'Active' },
    { id: 'st3', name: 'WhatsApp Business API (Gupshup)', price: 24.0, renewal: 'Dec 11 (4 days)', alert: true, status: 'Active' },
    { id: 'st4', name: 'Zoho Books Startup Plan', price: 12.0, renewal: 'Dec 28', alert: false, status: 'Active' },
  ],
};

function sanitizeString(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function parsePositiveNumber(value: unknown): number | null {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

const VALID_EMOTIONS = ['Stress', 'Boredom', 'Celebration', 'Peer Pressure', 'Essential'] as const;

function normalizeEmotion(raw: unknown): string {
  if (typeof raw === 'string') {
    const match = VALID_EMOTIONS.find((e) => e.toLowerCase() === raw.trim().toLowerCase());
    if (match) return match;
  }
  return 'Essential';
}

function extractGeminiErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Unexpected server error while calling Gemini API.';
}

async function startServer() {
  const app = express();

  app.use(cors({ origin: parseAllowedOrigins() }));
  app.use(express.json({ limit: '10mb' }));

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'spendsense-backend' });
  });

  // =========================================================
  // 1. STUDENT MODE ENDPOINTS
  // =========================================================

  app.get('/api/v1/student/state', (_req: Request, res: Response) => {
    res.json({
      success: true,
      stats: studentStats,
      vaultItems: cooldownVault,
      expenses: studentExpenses,
    });
  });

  app.post('/api/v1/expenses', async (req: Request, res: Response) => {
    try {
      const amount = parsePositiveNumber(req.body?.amount);
      const category = sanitizeString(req.body?.category, 100);
      const rail = sanitizeString(req.body?.rail, 100) || 'Apple Pay';
      const justification = sanitizeString(req.body?.justification, 600);

      if (amount === null || !category || !justification) {
        res.status(400).json({
          success: false,
          error: 'Valid positive amount, category, and justification are required.',
        });
        return;
      }

      const ai = getGeminiClient();
      const prompt = `You are a supportive financial therapist. The user spent $${amount.toFixed(2)} on ${category} because: '${justification}'. Analyze their emotion and tag it strictly as one of: "Stress", "Boredom", "Celebration", "Peer Pressure", or "Essential". Reply with a short, empathetic 2-sentence response. Return ONLY JSON: { 'emotion': '...', 'response': '...' }`;

      const aiResponse = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              emotion: { type: Type.STRING },
              response: { type: Type.STRING },
            },
            required: ['emotion', 'response'],
          },
        },
      });

      const parsed = JSON.parse((aiResponse.text ?? '{}').trim()) as {
        emotion?: string;
        response?: string;
      };

      const emotion = normalizeEmotion(parsed.emotion);
      const therapistResponse =
        sanitizeString(parsed.response, 800) ||
        `Thanks for pausing to reflect on your $${amount.toFixed(2)} ${category} purchase.`;

      studentStats.budgetSpent = Number((studentStats.budgetSpent + amount).toFixed(2));

      const newExpense: StudentExpense = {
        id: Date.now(),
        time: 'Just now',
        amount,
        category,
        rail,
        justification,
        emotion,
        therapistResponse,
      };
      studentExpenses.unshift(newExpense);

      res.json({
        success: true,
        emotion,
        therapistResponse,
        expense: newExpense,
        stats: studentStats,
      });
    } catch (err) {
      res.status(500).json({
        success: false,
        error: extractGeminiErrorMessage(err),
      });
    }
  });

  app.post('/api/v1/ai/therapist', async (req: Request, res: Response) => {
    try {
      const message = sanitizeString(req.body?.message, 600);
      if (!message) {
        res.status(400).json({ success: false, error: 'Message is required.' });
        return;
      }
      const ai = getGeminiClient();
      const aiResponse = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `The student says: "${message}". Reply in 2 warm, practical sentences as their mindful financial therapist.`,
        config: {
          systemInstruction:
            'You are a supportive, non-judgmental financial therapist helping a college student build mindful spending habits.',
        },
      });
      res.json({
        success: true,
        reply: (aiResponse.text ?? '').trim(),
      });
    } catch (err) {
      res.status(500).json({ success: false, error: extractGeminiErrorMessage(err) });
    }
  });

  app.post('/api/v1/vault/lock', (req: Request, res: Response) => {
    const itemName = sanitizeString(req.body?.itemName, 140);
    const price = parsePositiveNumber(req.body?.price);

    if (!itemName || price === null) {
      res.status(400).json({
        success: false,
        error: 'Valid itemName and positive price are required.',
      });
      return;
    }

    const item: VaultItem = {
      id: Date.now(),
      itemName,
      price,
      secondsLeft: 86400,
      lockedAt: new Date().toISOString(),
    };
    cooldownVault.unshift(item);
    studentStats.streakPoints += 50;

    res.json({
      success: true,
      message: 'Item locked for 24 hours',
      newStreakPoints: 50,
      totalStreakPoints: studentStats.streakPoints,
      item,
      vaultItems: cooldownVault,
    });
  });

  app.post('/api/v1/vault/veto', (req: Request, res: Response) => {
    const id = Number(req.body?.id);
    const idx = cooldownVault.findIndex((i) => i.id === id);
    if (idx === -1) {
      res.status(404).json({ success: false, error: 'Vault item not found.' });
      return;
    }
    const [removed] = cooldownVault.splice(idx, 1);
    studentStats.streakPoints += 50;
    studentStats.totalSaved = Number((studentStats.totalSaved + removed.price).toFixed(2));

    res.json({
      success: true,
      vetoedItem: removed,
      stats: studentStats,
      vaultItems: cooldownVault,
    });
  });

  // =========================================================
  // 2. ENTERPRISE MODE ENDPOINTS
  // =========================================================

  app.post('/api/v1/ai/vision-extract', async (req: Request, res: Response) => {
    try {
      const rawBase64 = sanitizeString(req.body?.imageBase64, 8_000_000);
      if (!rawBase64) {
        res.status(400).json({ success: false, error: 'imageBase64 is required.' });
        return;
      }

      let mimeType = sanitizeString(req.body?.mimeType, 60) || 'image/jpeg';
      let base64Data = rawBase64;

      const dataUrlMatch = /^data:([^;]+);base64,(.+)$/.exec(rawBase64);
      if (dataUrlMatch) {
        mimeType = dataUrlMatch[1];
        base64Data = dataUrlMatch[2];
      }

      const allowedMime = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];
      if (!allowedMime.includes(mimeType)) {
        res.status(400).json({ success: false, error: 'Unsupported receipt media type.' });
        return;
      }

      const ai = getGeminiClient();
      const prompt =
        "Extract the following from this receipt image. Return ONLY JSON: { 'vendor': '...', 'amount': 0.00, 'tax': 0.00, 'date': 'YYYY-MM-DD' }";

      const aiResponse = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: {
          parts: [
            { inlineData: { mimeType, data: base64Data } },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              vendor: { type: Type.STRING },
              amount: { type: Type.NUMBER },
              tax: { type: Type.NUMBER },
              date: { type: Type.STRING },
            },
            required: ['vendor', 'amount', 'tax', 'date'],
          },
        },
      });

      const extracted = JSON.parse((aiResponse.text ?? '{}').trim()) as {
        vendor?: string;
        amount?: number;
        tax?: number;
        date?: string;
      };

      res.json({
        success: true,
        vendor: extracted.vendor || 'Unknown Vendor',
        amount: Number(extracted.amount ?? 0),
        tax: Number(extracted.tax ?? 0),
        date: extracted.date || new Date().toISOString().slice(0, 10),
      });
    } catch (err) {
      res.status(500).json({
        success: false,
        error: extractGeminiErrorMessage(err),
      });
    }
  });

  app.post('/api/v1/policy/audit', (req: Request, res: Response) => {
    const amount = Number(req.body?.amount);
    const category = sanitizeString(req.body?.category, 100);
    const employeeName = sanitizeString(req.body?.employeeName, 120);

    if (!Number.isFinite(amount) || amount < 0 || !category || !employeeName) {
      res.status(400).json({
        success: false,
        flagged: false,
        error: 'Valid amount, category, and employeeName are required.',
      });
      return;
    }

    if (amount > 50 && category === 'Client Meals') {
      res.json({
        success: false,
        flagged: true,
        message: 'Policy Flag: Exceeds $50 per-person dinner limit.',
      });
      return;
    }

    res.json({
      success: true,
      flagged: false,
    });
  });

  app.post('/api/v1/transactions/ingest', (req: Request, res: Response) => {
    const vendor = sanitizeString(req.body?.vendor, 120);
    const amount = parsePositiveNumber(req.body?.amount);
    const category = sanitizeString(req.body?.category, 100);
    const employeeName = sanitizeString(req.body?.employeeName, 120) || 'Elena Rostova (Sales)';
    const reason = sanitizeString(req.body?.reason, 300) || 'Submitted via Smart Receipt Ingestion';

    if (!vendor || amount === null) {
      res.status(400).json({ success: false, error: 'Valid vendor and positive amount required.' });
      return;
    }

    const flagged = amount > 50 && category === 'Client Meals';
    const tx: EnterpriseTransaction = {
      time: 'Just now',
      employee: employeeName,
      vendor,
      amount,
      reason,
      status: flagged ? 'flagged' : 'approved',
    };
    enterpriseTransactions48h.unshift(tx);

    res.json({
      success: true,
      transaction: tx,
      transactions: enterpriseTransactions48h,
    });
  });

  app.post('/api/v1/invoices/chase', async (req: Request, res: Response) => {
    try {
      const clientName = sanitizeString(req.body?.clientName, 140);
      const amount = sanitizeString(String(req.body?.amount ?? ''), 50);
      const daysOverdue = Number(req.body?.daysOverdue);

      if (!clientName || !amount || !Number.isFinite(daysOverdue) || daysOverdue < 0) {
        res.status(400).json({
          success: false,
          error: 'Valid clientName, amount, and non-negative daysOverdue are required.',
        });
        return;
      }

      const ai = getGeminiClient();
      const prompt = `Write an email to ${clientName} regarding invoice of ${amount} which is ${daysOverdue} days overdue. If < 10 days, be polite. If 10-30 days, be firm. If > 30 days, be serious. Return ONLY the email text.`;

      const aiResponse = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
      });

      const tone = daysOverdue < 10 ? 'Polite' : daysOverdue <= 30 ? 'Firm' : 'Serious';

      res.json({
        success: true,
        tone,
        emailText: (aiResponse.text ?? '').trim(),
      });
    } catch (err) {
      res.status(500).json({
        success: false,
        error: extractGeminiErrorMessage(err),
      });
    }
  });

  // =========================================================
  // 3. STARTUP MODE ENDPOINTS
  // =========================================================

  app.post('/api/v1/startup/generate-plan', async (req: Request, res: Response) => {
    try {
      const name = sanitizeString(req.body?.name, 140);
      const industry = sanitizeString(req.body?.industry, 100);
      const city = sanitizeString(req.body?.city, 100);
      const budget = parsePositiveNumber(req.body?.budget);

      if (!name || !industry || !city || budget === null) {
        res.status(400).json({
          success: false,
          error: 'Valid name, industry, city, and positive budget are required.',
        });
        return;
      }

      const ai = getGeminiClient();
      const prompt = `A startup named ${name} in the ${industry} industry in ${city} with a budget of ₹${budget} needs to launch. Return a JSON object with two keys: 'checklist' (array of 7 objects with 'name' and 'timeline') and 'financialAdvice' (a 2-sentence strategy on how to allocate their budget).`;

      const aiResponse = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              checklist: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    timeline: { type: Type.STRING },
                  },
                  required: ['name', 'timeline'],
                },
              },
              financialAdvice: { type: Type.STRING },
            },
            required: ['checklist', 'financialAdvice'],
          },
        },
      });

      const plan = JSON.parse((aiResponse.text ?? '{}').trim()) as {
        checklist?: Array<{ name: string; timeline: string }>;
        financialAdvice?: string;
      };

      res.json({
        success: true,
        checklist: Array.isArray(plan.checklist) ? plan.checklist.slice(0, 7) : [],
        financialAdvice: plan.financialAdvice || '',
      });
    } catch (err) {
      res.status(500).json({
        success: false,
        error: extractGeminiErrorMessage(err),
      });
    }
  });

  app.post('/api/v1/startup/cold-pitch', async (req: Request, res: Response) => {
    try {
      const leadName = sanitizeString(req.body?.leadName, 140);
      const startupName = sanitizeString(req.body?.startupName, 140);
      const category = sanitizeString(req.body?.category, 80) || 'First Customer Lead';
      const city = sanitizeString(req.body?.city, 100) || 'Pune';

      if (!leadName || !startupName) {
        res.status(400).json({
          success: false,
          error: 'Valid leadName and startupName are required.',
        });
        return;
      }

      const ai = getGeminiClient();
      const prompt =
        category === 'Supplier'
          ? `Write a concise, polite cold outreach email from "${startupName}" in ${city} to potential supplier "${leadName}" asking for wholesale pricing and minimum order quantity. Return ONLY the email text.`
          : `Write a concise, compelling cold pitch email from "${startupName}" in ${city} to "${leadName}" proposing an initial tasting/pilot partnership. Return ONLY the email text.`;

      const aiResponse = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
      });

      res.json({
        success: true,
        emailText: (aiResponse.text ?? '').trim(),
      });
    } catch (err) {
      res.status(500).json({
        success: false,
        error: extractGeminiErrorMessage(err),
      });
    }
  });

  // =========================================================
  // 4. SHARED ENDPOINTS
  // =========================================================

  app.get('/api/v1/transactions/48h', (_req: Request, res: Response) => {
    res.json(enterpriseTransactions48h);
  });

  app.get('/api/v1/subscriptions', (req: Request, res: Response) => {
    const modeParam = sanitizeString(req.query?.mode, 30);
    if (modeParam === 'student' || modeParam === 'enterprise' || modeParam === 'startup') {
      res.json(subscriptionsByMode[modeParam]);
      return;
    }
    res.json(subscriptionsByMode.student);
  });

  app.patch('/api/v1/subscriptions/:id', (req: Request, res: Response) => {
    const id = sanitizeString(req.params.id, 30);
    for (const list of Object.values(subscriptionsByMode)) {
      const found = list.find((s) => s.id === id);
      if (found) {
        found.status = found.status === 'Active' ? 'Cancelled' : 'Active';
        res.json({ success: true, subscription: found });
        return;
      }
    }
    res.status(404).json({ success: false, error: 'Subscription not found.' });
  });

  // =========================================================
  // VITE / STATIC SERVING
  // =========================================================

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SpendSense server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SpendSense server:', err);
  process.exit(1);
});
