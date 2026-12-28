import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  chatCompletion,
  parseTextToolCall,
  ProviderError,
  readProviderConfig,
  type ChatMessage,
} from './provider.ts';
import {
  executeTool,
  KNOWN_TOOL_NAMES,
  TOOL_SPECS,
  type ChartSpec,
} from './tools.ts';
import { safeTimeZone, todayIn, weekdayOf } from './time.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
};

const MAX_TOOL_ROUNDS = 6;
const MAX_HISTORY_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 4000;

interface RequestBody {
  messages?: unknown;
  time_zone?: unknown;
}

interface TraceEntry {
  tool: string;
  args: string;
  row_count: number;
  summary: string;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function bearerToken(header: string | null): string {
  if (!header) return '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? '';
}

function readAnonKey(): string {
  return (
    Deno.env.get('SUPABASE_ANON_KEY') ??
    Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ??
    ''
  ).trim();
}

function sanitizeHistory(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const role = obj['role'];
    if (role !== 'user' && role !== 'assistant') continue;
    const content =
      typeof obj['content'] === 'string'
        ? obj['content'].trim().slice(0, MAX_MESSAGE_CHARS)
        : '';
    if (!content) continue;
    out.push({ role, content });
  }
  return out.slice(-MAX_HISTORY_MESSAGES);
}

function buildSystemPrompt(timeZone: string): string {
  const today = todayIn(timeZone);
  const weekday = weekdayOf(today);
  return [
    'You are the assistant inside Jaxfr, a private internal CMS for 1 to 5 users.',
    `Today is ${today} (${weekday}) in timezone ${timeZone}. Use this to resolve relative dates like "last Christmas", "last month", or "past 6 months".`,
    'Reply in the same language the user writes in (Traditional Chinese if they write Chinese). Keep answers concise, direct, and grounded in tool output.',
    'Do not use em dashes.',
    'Available read-only tools:',
    '- search_articles: query saved articles (tyapp_article) by author, keyword, date range.',
    '- search_blog: search personal blog posts (tyapp_blog_post) by keyword, tag, or status.',
    '- attendance_stats: compute work hours/shifts/days-off/avg start time trends and generate a chart from tyapp_work_attendance.',
    '- yyhome_activity: look up yyHome bills and meal/consumption records (tyapp_yyhome_bill, tyapp_yyhome_eat) for a date range, optionally with a spending chart.',
    '- yyhome_fridge: check current yyHome fridge/pantry stock and expiring items.',
    '- yyhome_prices: look up historical item/product prices in yyHome.',
    '- query_daily_log: check moods, titles, and checklist completion in Daily Log, optionally with a chart.',
    '- query_workouts: read Workout (fit) sessions, exercises, and sets, optionally with a weekly chart.',
    '- query_ledger: read Ledger financial entries (deposits, savings, investments, FX, transfers) and maturing dates.',
    'Rules:',
    '- For cross-table questions, call multiple relevant tools before synthesizing one clear summary.',
    '- For pure text tasks (rewrite, translate, summarize text the user pasted), reply directly without calling a tool.',
    '- Never invent database records, dates, or numbers. Call the matching tool first.',
    '- Never do your own totals when a tool already returns totals or statistics; quote the tool numbers.',
    '- When a tool returns chart data, the web UI renders the chart automatically below your reply. Focus your reply on key takeaways instead of repeating a long table of numbers.',
    '- If a tool returns 0 rows, say clearly that no matching records were found for that filter.',
    '- You are read-only and cannot modify or delete records yet.',
  ].join('\n');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'invalid_request' }, 405);
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').trim();
  const anonKey = readAnonKey();
  if (!supabaseUrl || !anonKey) {
    return jsonResponse({ error: 'server_misconfigured' }, 500);
  }

  const jwt = bearerToken(req.headers.get('Authorization'));
  if (!jwt || jwt.startsWith('sb_')) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }

  // User-scoped client so Postgres RLS enforces every permission.
  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await supabase.auth.getUser(jwt);
  if (authError || !authData.user) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }

  const providerCfg = readProviderConfig();
  if (!providerCfg) {
    return jsonResponse(
      {
        error: 'provider_not_configured',
        detail:
          'Set AI_BASE_URL, AI_MODEL, and AI_API_KEY secrets on the ai-chat Edge Function.',
      },
      503,
    );
  }

  let body: RequestBody;
  try {
    body = (await req.json()) as RequestBody;
  } catch {
    return jsonResponse({ error: 'invalid_request' }, 400);
  }

  const history = sanitizeHistory(body.messages);
  if (history.length === 0 || history[history.length - 1].role !== 'user') {
    return jsonResponse({ error: 'invalid_request' }, 400);
  }

  const timeZone = safeTimeZone(body.time_zone);
  const conversation: ChatMessage[] = [
    { role: 'system', content: buildSystemPrompt(timeZone) },
    ...history,
  ];

  const trace: TraceEntry[] = [];
  const charts: ChartSpec[] = [];

  try {
    let reply = '';
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const assistantMsg = await chatCompletion(
        providerCfg,
        conversation,
        TOOL_SPECS,
      );

      let toolCalls = assistantMsg.tool_calls ?? [];
      if (toolCalls.length === 0) {
        const recovered = parseTextToolCall(
          assistantMsg.content,
          KNOWN_TOOL_NAMES,
          String(round),
        );
        if (recovered.length > 0) {
          toolCalls = recovered;
        }
      }

      if (toolCalls.length === 0) {
        reply = (assistantMsg.content ?? '').trim();
        break;
      }

      const normalizedCalls = toolCalls.map((call) => {
        const raw = call.function?.arguments as unknown;
        const argsStr =
          typeof raw === 'string'
            ? raw
            : raw && typeof raw === 'object'
              ? JSON.stringify(raw)
              : '{}';
        return {
          ...call,
          function: {
            ...call.function,
            arguments: argsStr,
          },
        };
      });

      // Empty string instead of null: Cloudflare Workers AI rejects null content in history.
      conversation.push({
        role: 'assistant',
        content: assistantMsg.content ?? '',
        tool_calls: normalizedCalls,
      });

      for (const call of normalizedCalls) {
        const name = call.function?.name ?? '';
        const rawArgs = call.function?.arguments;
        const result = await executeTool(
          supabase,
          name,
          rawArgs,
          authData.user.id,
          timeZone,
        );

        trace.push({
          tool: name,
          args: rawArgs,
          row_count: result.rowCount,
          summary: result.summary,
        });
        if (result.chart) charts.push(result.chart);

        conversation.push({
          role: 'tool',
          tool_call_id: call.id,
          content: JSON.stringify(result.payload),
        });
      }
    }

    if (!reply) {
      const finalMsg = await chatCompletion(providerCfg, conversation, null);
      reply = (finalMsg.content ?? '').trim();
    }

    return jsonResponse({
      reply: reply || 'No response generated.',
      model: providerCfg.model,
      trace,
      charts,
    });
  } catch (err) {
    if (err instanceof ProviderError) {
      const status = err.status === 429 ? 429 : 502;
      return jsonResponse(
        {
          error: err.status === 429 ? 'rate_limited' : 'provider_error',
          detail: err.detail,
        },
        status,
      );
    }
    return jsonResponse(
      {
        error: 'provider_error',
        detail: err instanceof Error ? err.message : 'Unknown error',
      },
      502,
    );
  }
});
