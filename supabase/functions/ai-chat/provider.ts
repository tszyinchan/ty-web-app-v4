/**
 * OpenAI-compatible chat completions client.
 *
 * Works with any provider that speaks the OpenAI `/chat/completions` format:
 * Gemini (OpenAI compatibility endpoint), Cloudflare Workers AI, Groq,
 * OpenRouter, Ollama, LM Studio. Switch providers with env vars only:
 *
 *   AI_BASE_URL     e.g. https://generativelanguage.googleapis.com/v1beta/openai
 *   AI_API_KEY      provider key (leave empty for a keyless local Ollama)
 *   AI_MODEL        e.g. gemini-3.1-flash-lite
 *   AI_TEMPERATURE  optional number, or "off" to omit (some reasoning models reject it)
 */

export interface ChatToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
  /** Provider extras (e.g. Gemini thought signatures) must be echoed back untouched. */
  [key: string]: unknown;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ChatToolCall[];
  tool_call_id?: string;
  [key: string]: unknown;
}

export interface ToolSpec {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ProviderConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number | null;
}

export class ProviderError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
  ) {
    super(`provider ${status}: ${detail}`);
  }
}

const DEFAULT_TEMPERATURE = 0.2;

export function readProviderConfig(): ProviderConfig | null {
  const baseUrl = (Deno.env.get('AI_BASE_URL') ?? '').trim().replace(/\/+$/, '');
  const model = (Deno.env.get('AI_MODEL') ?? '').trim();
  if (!baseUrl || !model) return null;

  const rawTemp = (Deno.env.get('AI_TEMPERATURE') ?? '').trim().toLowerCase();
  let temperature: number | null = DEFAULT_TEMPERATURE;
  if (rawTemp === 'off') {
    temperature = null;
  } else if (rawTemp) {
    const parsed = Number(rawTemp);
    temperature = Number.isFinite(parsed) ? parsed : DEFAULT_TEMPERATURE;
  }

  return {
    baseUrl,
    apiKey: (Deno.env.get('AI_API_KEY') ?? '').trim(),
    model,
    temperature,
  };
}

interface CompletionResponse {
  choices?: { message?: ChatMessage }[];
}

export async function chatCompletion(
  cfg: ProviderConfig,
  messages: ChatMessage[],
  tools: ToolSpec[] | null,
): Promise<ChatMessage> {
  const body: Record<string, unknown> = { model: cfg.model, messages };
  if (tools && tools.length > 0) {
    body['tools'] = tools;
    body['tool_choice'] = 'auto';
  }
  if (cfg.temperature !== null) body['temperature'] = cfg.temperature;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;

  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new ProviderError(res.status, text.slice(0, 500));
  }

  const json = (await res.json()) as CompletionResponse;
  const message = json.choices?.[0]?.message;
  if (!message) throw new ProviderError(502, 'empty response');
  return message;
}

/**
 * Small models sometimes write the tool call as text instead of using native
 * tool calling, e.g. `{"name":"search_articles","arguments":{...}}` or
 * `<tool_call>{...}</tool_call>`. Recover those so weak models still work.
 */
export function parseTextToolCall(
  content: string | null,
  knownTools: ReadonlySet<string>,
  idSeed: string,
): ChatToolCall[] {
  if (!content) return [];
  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  if (start < 0 || end <= start) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(content.slice(start, end + 1));
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== 'object') return [];

  const obj = parsed as Record<string, unknown>;
  const name =
    typeof obj['name'] === 'string'
      ? obj['name']
      : typeof obj['tool'] === 'string'
        ? obj['tool']
        : '';
  if (!knownTools.has(name)) return [];

  const rawArgs = obj['arguments'] ?? obj['parameters'] ?? obj['args'] ?? {};
  const args = typeof rawArgs === 'string' ? rawArgs : JSON.stringify(rawArgs);

  return [
    {
      id: `text_call_${idSeed}`,
      type: 'function',
      function: { name, arguments: args },
    },
  ];
}
