export type AiChatRole = 'user' | 'assistant';

export interface AiChatTurn {
  role: AiChatRole;
  content: string;
}

export interface AiToolTrace {
  tool: string;
  args: string;
  row_count: number;
  summary: string;
}

export interface AiChartSeries {
  name: string;
  values: number[];
}

export interface AiChartStat {
  label: string;
  value: string;
}

export interface AiChartSpec {
  title: string;
  subtitle?: string;
  type: 'bar' | 'line';
  unit: string;
  labels: string[];
  series: AiChartSeries[];
  stats?: AiChartStat[];
}

export interface AiChatResponse {
  reply: string;
  model: string;
  trace: AiToolTrace[];
  charts: AiChartSpec[];
}

export interface AiUiMessage {
  id: string;
  role: AiChatRole;
  content: string;
  model?: string;
  trace?: AiToolTrace[];
  charts?: AiChartSpec[];
  isError?: boolean;
  createdAt: number;
}

export interface AiQuickPrompt {
  level: string;
  label: string;
  prompt: string;
}
