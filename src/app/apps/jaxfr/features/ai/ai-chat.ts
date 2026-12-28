import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { HeaderService } from '../../../../core/services/header.service';
import { AiChart } from './ai-chart';
import { AiQuickPrompt } from './ai.model';
import { AiService } from './ai.service';
import { formatToolArgs, renderAiMarkdown } from './ai.util';

const QUICK_PROMPTS: AiQuickPrompt[] = [
  {
    level: 'L1',
    label: '潤稿與摘要',
    prompt:
      '幫我把這段文字改寫得更精簡：「今天上班事情很多，下午開了兩個會，原本想早點下班但還是處理完報表才離開，回家覺得有點累。」',
  },
  {
    level: 'Article',
    label: '查文章',
    prompt: '幫我查最近 10 篇儲存的 article，列出版日期、作者和標題。',
  },
  {
    level: 'Attendance',
    label: '工時趨勢圖',
    prompt: '分析最近 6 個月我的 work attendance 工時與上班時間趨勢，用長條圖呈現。',
  },
  {
    level: 'yyHome',
    label: '去年聖誕節',
    prompt: '去年聖誕節（2025-12-25）我在 yyHome 有什麼消費或吃飯紀錄？',
  },
  {
    level: 'Fridge',
    label: '冰箱快過期',
    prompt: '幫我看 yyHome 冰箱目前有哪些庫存，特別列出 14 天內快過期或已過期的品項。',
  },
  {
    level: 'Price',
    label: '歷史價格',
    prompt: '查一下 yyHome 最近紀錄過的價格，例如雞蛋（egg / 蛋）在不同店的價格。',
  },
  {
    level: 'Daily Log',
    label: '近 7 天狀態',
    prompt: '整理我最近 7 天的 Daily Log 心情與完成率，順便畫一張完成項目長條圖。',
  },
  {
    level: 'Workout',
    label: '近 30 天運動',
    prompt: '整理最近 30 天我的 Workout 次數與最常練的動作，畫每週次數圖。',
  },
  {
    level: 'Ledger',
    label: '定期到期提醒',
    prompt: '列出 Ledger 未來 90 天內會到期的項目，以及各幣別目前總額。',
  },
  {
    level: 'Blog',
    label: '文章草稿清單',
    prompt: '列出我目前的 Blog 文章，區分已發佈與草稿。',
  },
  {
    level: 'Cross',
    label: '跨表月度回顧',
    prompt:
      '幫我做一份跨表回顧：整理上個月我的上班總時數、運動次數、Daily Log 心情與完成率，還有 yyHome 的主要花費總額。',
  },
];

@Component({
  selector: 'app-ai-chat',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    AiChart,
  ],
  templateUrl: './ai-chat.html',
  styleUrl: './ai-chat.scss',
})
export class AiChat implements OnInit, OnDestroy {
  public aiService = inject(AiService);
  private headerService = inject(HeaderService);

  /** True when embedded in the right-hand slide-over drawer. */
  compact = input(false);

  private threadRef = viewChild<ElementRef<HTMLDivElement>>('threadEl');

  draftText = '';
  expandedTraceIds = signal<Set<string>>(new Set());

  readonly quickPrompts = QUICK_PROMPTS;
  readonly canSend = computed(
    () => !this.aiService.loading() && this.draftText.trim().length > 0,
  );

  constructor() {
    effect(() => {
      const count = this.aiService.messages().length;
      const loading = this.aiService.loading();
      if (count > 0 || loading) {
        queueMicrotask(() => this.scrollToBottom());
      }
    });
  }

  ngOnInit(): void {
    if (this.compact()) return;
    this.headerService.setConfig({
      backLink: '/welcome',
      title: 'AI Assistant',
      actions: [
        {
          label: 'Clear',
          icon: 'delete_sweep',
          type: 'secondary',
          disabled: computed(
            () =>
              this.aiService.loading() ||
              this.aiService.messages().length === 0,
          ),
          onClick: () => this.onClear(),
        },
      ],
    });
  }

  ngOnDestroy(): void {
    if (!this.compact()) {
      this.headerService.clear();
    }
  }

  async onSend(): Promise<void> {
    const text = this.draftText.trim();
    if (!text || this.aiService.loading()) return;
    this.draftText = '';
    await this.aiService.sendMessage(text);
  }

  async onQuickPrompt(prompt: string): Promise<void> {
    if (this.aiService.loading()) return;
    this.draftText = '';
    await this.aiService.sendMessage(prompt);
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      void this.onSend();
    }
  }

  onClear(): void {
    this.aiService.clearConversation();
    this.expandedTraceIds.set(new Set());
  }

  toggleTrace(messageId: string): void {
    this.expandedTraceIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(messageId)) {
        next.delete(messageId);
      } else {
        next.add(messageId);
      }
      return next;
    });
  }

  isTraceExpanded(messageId: string): boolean {
    return this.expandedTraceIds().has(messageId);
  }

  renderMarkdown(content: string): string {
    return renderAiMarkdown(content);
  }

  formatArgs(raw: string): string {
    return formatToolArgs(raw);
  }

  private scrollToBottom(): void {
    const el = this.threadRef()?.nativeElement;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }
}
