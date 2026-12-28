import { CommonModule } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { AiChartSpec } from './ai.model';

interface YTick {
  value: number;
  label: string;
  y: number;
}

interface BarRect {
  label: string;
  value: number;
  tooltip: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface LinePoint {
  label: string;
  value: number;
  tooltip: string;
  cx: number;
  cy: number;
}

interface XLabel {
  text: string;
  x: number;
  y: number;
}

const VIEW_W = 640;
const VIEW_H = 240;
const PAD_LEFT = 52;
const PAD_RIGHT = 18;
const PAD_TOP = 18;
const PAD_BOTTOM = 44;
const PLOT_W = VIEW_W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = VIEW_H - PAD_TOP - PAD_BOTTOM;
const TICK_COUNT = 4;

function computeNiceMax(rawMax: number): number {
  if (rawMax <= 0) return 10;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const norm = rawMax / magnitude;
  if (norm <= 1) return magnitude;
  if (norm <= 2) return 2 * magnitude;
  if (norm <= 5) return 5 * magnitude;
  return 10 * magnitude;
}

function formatTickValue(val: number): string {
  if (val === 0) return '0';
  if (Number.isInteger(val)) return String(val);
  return String(Math.round(val * 10) / 10);
}

function shortLabel(raw: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw.slice(5);
  return raw;
}

@Component({
  selector: 'app-ai-chart',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ai-chart.html',
  styleUrl: './ai-chart.scss',
})
export class AiChart {
  spec = input.required<AiChartSpec>();

  readonly viewBox = `0 0 ${VIEW_W} ${VIEW_H}`;
  readonly padLeft = PAD_LEFT;
  readonly plotRight = VIEW_W - PAD_RIGHT;
  readonly baselineY = PAD_TOP + PLOT_H;

  readonly model = computed(() => {
    const s = this.spec();
    const values = s.series[0]?.values ?? [];
    const labels = s.labels ?? [];
    const count = Math.min(labels.length, values.length);
    const maxVal = computeNiceMax(
      count > 0 ? Math.max(...values.slice(0, count), 0) : 0,
    );

    const yTicks: YTick[] = [];
    for (let i = 0; i <= TICK_COUNT; i++) {
      const value = (maxVal / TICK_COUNT) * i;
      const y = PAD_TOP + PLOT_H - (value / maxVal) * PLOT_H;
      yTicks.push({ value, label: formatTickValue(value), y });
    }

    const bars: BarRect[] = [];
    const points: LinePoint[] = [];
    const xLabels: XLabel[] = [];

    const maxLabels = 8;
    const labelStep = count > maxLabels ? Math.ceil(count / maxLabels) : 1;

    if (count > 0) {
      const slotW = PLOT_W / count;
      const barW = Math.max(4, Math.min(44, slotW * 0.62));

      for (let i = 0; i < count; i++) {
        const val = Number.isFinite(values[i]) ? Math.max(0, values[i]) : 0;
        const lbl = labels[i];
        const ratio = val / maxVal;
        const h = ratio * PLOT_H;
        const cx =
          s.type === 'line' && count > 1
            ? PAD_LEFT + (PLOT_W * i) / (count - 1)
            : PAD_LEFT + slotW * i + slotW / 2;
        const cy = PAD_TOP + PLOT_H - h;
        const tooltip = `${lbl}: ${val} ${s.unit}`;

        bars.push({
          label: lbl,
          value: val,
          tooltip,
          x: PAD_LEFT + slotW * i + (slotW - barW) / 2,
          y: cy,
          width: barW,
          height: h,
        });

        points.push({ label: lbl, value: val, tooltip, cx, cy });

        const showLabel =
          i === 0 || i === count - 1 || i % labelStep === 0;
        if (showLabel) {
          xLabels.push({
            text: shortLabel(lbl),
            x: cx,
            y: PAD_TOP + PLOT_H + 18,
          });
        }
      }
    }

    const linePath = points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.cx.toFixed(1)},${p.cy.toFixed(1)}`)
      .join(' ');

    const areaPath =
      points.length > 0
        ? `${linePath} L${points[points.length - 1].cx.toFixed(1)},${(PAD_TOP + PLOT_H).toFixed(1)} L${points[0].cx.toFixed(1)},${(PAD_TOP + PLOT_H).toFixed(1)} Z`
        : '';

    return { yTicks, bars, points, xLabels, linePath, areaPath, count };
  });
}
