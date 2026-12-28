import { Injectable, NgZone, inject, signal } from '@angular/core';
import { NotificationService } from '../../../../core/services/notification.service';
import { SupabaseService } from '../../../../core/services/supabase.service';
import { AiChatResponse, AiChatTurn, AiUiMessage } from './ai.model';
import { readBrowserTimeZone } from './ai.util';

interface EdgeErrorBody {
  error?: unknown;
  detail?: unknown;
}

const MAX_CONTEXT_TURNS = 12;

function friendlyErrorMessage(code: string, detail?: string): string {
  switch (code) {
    case 'provider_not_configured':
      return 'AI provider is not configured yet. Set AI_BASE_URL, AI_MODEL, and AI_API_KEY on the ai-chat Edge Function.';
    case 'unauthorized':
      return 'Your session expired. Please sign in again.';
    case 'rate_limited':
      return 'Daily or per-minute AI rate limit reached. Try again later.';
    case 'provider_error':
      return detail ? `AI provider error: ${detail}` : 'AI provider request failed.';
    case 'server_misconfigured':
      return 'Edge Function is missing Supabase URL or anon key.';
    case 'invalid_request':
      return 'Invalid request payload.';
    default:
      return detail || 'AI request failed. Make sure the ai-chat Edge Function is deployed.';
  }
}

@Injectable({ providedIn: 'root' })
export class AiService {
  private supabase = inject(SupabaseService).client;
  private notification = inject(NotificationService);
  private zone = inject(NgZone);

  messages = signal<AiUiMessage[]>([]);
  loading = signal(false);
  activeModel = signal<string | null>(null);
  setupRequired = signal(false);

  private seq = 0;

  clearConversation(): void {
    this.messages.set([]);
    this.setupRequired.set(false);
  }

  async sendMessage(rawText: string): Promise<void> {
    const content = rawText.trim();
    if (!content || this.loading()) return;

    const userMsg: AiUiMessage = {
      id: this.nextId('u'),
      role: 'user',
      content,
      createdAt: Date.now(),
    };

    const history: AiChatTurn[] = [...this.messages(), userMsg]
      .filter((m) => !m.isError)
      .slice(-MAX_CONTEXT_TURNS)
      .map((m) => ({ role: m.role, content: m.content }));

    this.messages.update((list) => [...list, userMsg]);
    this.loading.set(true);
    this.setupRequired.set(false);

    try {
      const { data, error } = await this.supabase.functions.invoke<AiChatResponse>(
        'ai-chat',
        {
          body: {
            messages: history,
            time_zone: readBrowserTimeZone(),
          },
        },
      );

      if (error) {
        const parsed = await this.readErrorBody(error);
        const code = typeof parsed?.error === 'string' ? parsed.error : '';
        const detail = typeof parsed?.detail === 'string' ? parsed.detail : undefined;
        const msg = friendlyErrorMessage(code, detail);

        this.zone.run(() => {
          if (code === 'provider_not_configured') {
            this.setupRequired.set(true);
          } else {
            this.notification.handleError('AI request failed', new Error(msg));
          }
          this.messages.update((list) => [
            ...list,
            {
              id: this.nextId('e'),
              role: 'assistant',
              content: msg,
              isError: true,
              createdAt: Date.now(),
            },
          ]);
          this.loading.set(false);
        });
        return;
      }

      if (!data || typeof data.reply !== 'string') {
        throw new Error('Empty response from ai-chat.');
      }

      this.zone.run(() => {
        this.activeModel.set(data.model || null);
        this.messages.update((list) => [
          ...list,
          {
            id: this.nextId('a'),
            role: 'assistant',
            content: data.reply,
            model: data.model,
            trace: Array.isArray(data.trace) ? data.trace : [],
            charts: Array.isArray(data.charts) ? data.charts : [],
            createdAt: Date.now(),
          },
        ]);
        this.loading.set(false);
      });
    } catch (err: unknown) {
      const fallback =
        err instanceof Error
          ? err.message
          : 'AI request failed. Check that ai-chat is deployed.';
      this.notification.handleError('AI request failed', err);
      this.zone.run(() => {
        this.messages.update((list) => [
          ...list,
          {
            id: this.nextId('e'),
            role: 'assistant',
            content: fallback,
            isError: true,
            createdAt: Date.now(),
          },
        ]);
        this.loading.set(false);
      });
    }
  }

  private async readErrorBody(error: unknown): Promise<EdgeErrorBody | null> {
    if (!error || typeof error !== 'object' || !('context' in error)) {
      return null;
    }
    const ctx = (error as { context: unknown }).context;
    if (!ctx || typeof ctx !== 'object' || !('json' in ctx)) {
      return null;
    }
    const jsonFn = (ctx as { json: unknown }).json;
    if (typeof jsonFn !== 'function') return null;
    try {
      return (await jsonFn.call(ctx)) as EdgeErrorBody;
    } catch {
      return null;
    }
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}_${Date.now()}_${this.seq}`;
  }
}
