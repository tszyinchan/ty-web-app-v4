import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { ToolSpec } from './provider.ts';
import {
  addDays,
  daysBetween,
  formatHour,
  isDateString,
  localDateOf,
  localDayStartIso,
  localHourOf,
  todayIn,
  weekStartOf,
} from './time.ts';

const RECORD_ACTIVE = 1;
const MAX_ARTICLE_LIMIT = 20;
const MAX_YYHOME_LIMIT = 50;
const MAX_YYHOME_RANGE_DAYS = 93;
const MAX_ATTENDANCE_RANGE_DAYS = 730;
const MAX_ATTENDANCE_ROWS = 1000;
const MAX_ATTENDANCE_BUCKETS = 60;
const MAX_SNIPPET_LEN = 240;
const MAX_YYHOME_SCAN_ROWS = 200;

export interface ChartSeries {
  name: string;
  values: number[];
}

export interface ChartSpec {
  title: string;
  subtitle?: string;
  type: 'bar' | 'line';
  unit: string;
  labels: string[];
  series: ChartSeries[];
  stats?: { label: string; value: string }[];
}

export interface ToolExecutionResult {
  payload: Record<string, unknown>;
  rowCount: number;
  summary: string;
  chart?: ChartSpec;
}

export const TOOL_SPECS: ToolSpec[] = [
  {
    type: 'function',
    function: {
      name: 'search_articles',
      description:
        'Search saved articles in tyapp_article by author, keyword (matches title/content/remarks), and publish_date range. Read-only.',
      parameters: {
        type: 'object',
        properties: {
          author: {
            type: 'string',
            description: 'Partial or full author name to match.',
          },
          keyword: {
            type: 'string',
            description: 'Keyword to search in title, content, or remarks.',
          },
          date_from: {
            type: 'string',
            description: 'Inclusive start publish_date in YYYY-MM-DD format.',
          },
          date_to: {
            type: 'string',
            description: 'Inclusive end publish_date in YYYY-MM-DD format.',
          },
          limit: {
            type: 'number',
            description: 'Max rows to return (1 to 20, default 10).',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'attendance_stats',
      description:
        'Compute work attendance statistics (total hours, shifts, days off, average hours, average start time) from tyapp_work_attendance and optionally produce a chart. All math is done in code; never exposes secret logs.',
      parameters: {
        type: 'object',
        properties: {
          date_from: {
            type: 'string',
            description:
              'Inclusive start work_date in YYYY-MM-DD format. Defaults to 180 days ago.',
          },
          date_to: {
            type: 'string',
            description:
              'Inclusive end work_date in YYYY-MM-DD format. Defaults to today.',
          },
          group_by: {
            type: 'string',
            enum: ['day', 'week', 'month'],
            description: 'Bucket size for trend grouping. Default month.',
          },
          chart_type: {
            type: 'string',
            enum: ['bar', 'line', 'none'],
            description: 'Chart visualization type. Default bar.',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'yyhome_activity',
      description:
        'Look up yyHome bills (expenses/income) and meal/consumption (eat) records for a date range (max 93 days). Use for questions like what happened/was eaten/was spent on a specific day or week.',
      parameters: {
        type: 'object',
        properties: {
          date_from: {
            type: 'string',
            description: 'Inclusive start date in YYYY-MM-DD format.',
          },
          date_to: {
            type: 'string',
            description:
              'Inclusive end date in YYYY-MM-DD format. Defaults to date_from.',
          },
          include: {
            type: 'string',
            enum: ['both', 'bills', 'eat'],
            description: 'Which records to fetch. Default both.',
          },
          keyword: {
            type: 'string',
            description:
              'Optional substring filter for vendor, remark, description, or item name.',
          },
          limit: {
            type: 'number',
            description: 'Max detail rows per table (1 to 50, default 30).',
          },
          with_chart: {
            type: 'boolean',
            description:
              'Set true to include a daily spending bar chart when spanning multiple days.',
          },
        },
        required: ['date_from'],
        additionalProperties: false,
      },
    },
  },
];

export const KNOWN_TOOL_NAMES: ReadonlySet<string> = new Set(
  TOOL_SPECS.map((t) => t.function.name),
);

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

/** Remove PostgREST filter-syntax characters before interpolating into `.or()`. */
function sanitizeSearchTerm(value: string): string {
  return value.replace(/[%_*,()"\\]/g, ' ').replace(/\s+/g, ' ').trim();
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function snippetOf(text: string | null | undefined, max = MAX_SNIPPET_LEN): string {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1)}…`;
}

function calculateWorkingHours(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
  mealStartIso: string | null | undefined,
  mealEndIso: string | null | undefined,
  isDayOff: boolean,
): number {
  if (isDayOff || !startIso || !endIso) return 0;
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  let diffMs = end - start;
  if (mealStartIso && mealEndIso) {
    const mStart = new Date(mealStartIso).getTime();
    const mEnd = new Date(mealEndIso).getTime();
    if (!Number.isNaN(mStart) && !Number.isNaN(mEnd) && mEnd > mStart) {
      diffMs -= mEnd - mStart;
    }
  }
  const hours = diffMs / (1000 * 60 * 60);
  if (hours < 0) return 0;
  return round2(hours);
}

/** PostgREST may return embedded relations as an object or a single-element array. */
function unwrapOne<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

interface ArticleRow {
  tb_tyapp_atcl_id: string;
  publish_date: string;
  author: string;
  platform: string;
  title: string;
  content: string | null;
  remarks: string | null;
  url_link: string | null;
}

async function runSearchArticles(
  supabase: SupabaseClient,
  args: Record<string, unknown>,
): Promise<ToolExecutionResult> {
  const author = sanitizeSearchTerm(asTrimmedString(args['author']));
  const keyword = sanitizeSearchTerm(asTrimmedString(args['keyword']));
  const dateFrom = isDateString(args['date_from']) ? args['date_from'] : '';
  const dateTo = isDateString(args['date_to']) ? args['date_to'] : '';
  const limit = clampInt(args['limit'], 1, MAX_ARTICLE_LIMIT, 10);

  let query = supabase
    .from('tyapp_article')
    .select(
      'tb_tyapp_atcl_id, publish_date, author, platform, title, content, remarks, url_link',
    )
    .is('deleted_at', null)
    .order('publish_date', { ascending: false })
    .limit(limit);

  if (author) query = query.ilike('author', `%${author}%`);
  if (dateFrom) query = query.gte('publish_date', dateFrom);
  if (dateTo) query = query.lte('publish_date', dateTo);
  if (keyword) {
    query = query.or(
      `title.ilike.%${keyword}%,content.ilike.%${keyword}%,remarks.ilike.%${keyword}%`,
    );
  }

  const { data, error } = await query;
  if (error) {
    return {
      payload: { error: error.message },
      rowCount: 0,
      summary: `Query failed: ${error.message}`,
    };
  }

  const rows = ((data as ArticleRow[] | null) ?? []).map((r) => ({
    id: r.tb_tyapp_atcl_id,
    publish_date: r.publish_date,
    author: r.author,
    platform: r.platform,
    title: r.title,
    snippet: snippetOf(r.content),
    remarks: r.remarks ? snippetOf(r.remarks, 120) : null,
    url_link: r.url_link ?? null,
  }));

  return {
    payload: {
      filters: {
        author: author || null,
        keyword: keyword || null,
        date_from: dateFrom || null,
        date_to: dateTo || null,
      },
      count: rows.length,
      articles: rows,
    },
    rowCount: rows.length,
    summary: `Found ${rows.length} article(s)`,
  };
}

interface AttendanceRow {
  work_date: string;
  start_time: string | null;
  meal_start_time: string | null;
  meal_end_time: string | null;
  end_time: string | null;
  is_day_off: boolean;
  mplm_id: string | null;
}

interface EmploymentRow {
  tb_tyapp_wk_mplm_id: string;
  employer_name_en: string;
  position_title_en: string;
}

async function runAttendanceStats(
  supabase: SupabaseClient,
  args: Record<string, unknown>,
  timeZone: string,
): Promise<ToolExecutionResult> {
  const today = todayIn(timeZone);
  let dateTo = isDateString(args['date_to']) ? args['date_to'] : today;
  let dateFrom = isDateString(args['date_from'])
    ? args['date_from']
    : addDays(dateTo, -180);

  if (dateFrom > dateTo) {
    [dateFrom, dateTo] = [dateTo, dateFrom];
  }
  if (daysBetween(dateFrom, dateTo) > MAX_ATTENDANCE_RANGE_DAYS) {
    dateFrom = addDays(dateTo, -MAX_ATTENDANCE_RANGE_DAYS);
  }

  const rawGroup = asTrimmedString(args['group_by']);
  const groupBy: 'day' | 'week' | 'month' =
    rawGroup === 'day' || rawGroup === 'week' || rawGroup === 'month'
      ? rawGroup
      : 'month';

  const rawChart = asTrimmedString(args['chart_type']);
  const chartType: 'bar' | 'line' | 'none' =
    rawChart === 'line' || rawChart === 'none' || rawChart === 'bar'
      ? rawChart
      : 'bar';

  const [{ data, error }, { data: empData }] = await Promise.all([
    supabase
      .from('tyapp_work_attendance')
      .select(
        'work_date, start_time, meal_start_time, meal_end_time, end_time, is_day_off, mplm_id',
      )
      .is('deleted_at', null)
      .eq('status', RECORD_ACTIVE)
      .gte('work_date', dateFrom)
      .lte('work_date', dateTo)
      .order('work_date', { ascending: true })
      .limit(MAX_ATTENDANCE_ROWS),
    supabase
      .from('tyapp_work_employment')
      .select('tb_tyapp_wk_mplm_id, employer_name_en, position_title_en')
      .is('deleted_at', null),
  ]);

  if (error) {
    return {
      payload: { error: error.message },
      rowCount: 0,
      summary: `Query failed: ${error.message}`,
    };
  }

  const rows = (data as AttendanceRow[] | null) ?? [];
  const empNames = new Map<string, string>();
  for (const e of (empData as EmploymentRow[] | null) ?? []) {
    empNames.set(
      e.tb_tyapp_wk_mplm_id,
      `${e.employer_name_en} (${e.position_title_en})`,
    );
  }

  interface BucketAcc {
    label: string;
    hours: number;
    shifts: number;
    daysOff: number;
    startHourSum: number;
    startHourCount: number;
  }

  const bucketMap = new Map<string, BucketAcc>();
  const empMap = new Map<string, { name: string; hours: number; shifts: number }>();

  let totalHours = 0;
  let totalShifts = 0;
  let daysOff = 0;
  let startHourSum = 0;
  let startHourCount = 0;

  for (const row of rows) {
    const bucketKey =
      groupBy === 'day'
        ? row.work_date
        : groupBy === 'week'
          ? weekStartOf(row.work_date)
          : row.work_date.slice(0, 7);

    let bucket = bucketMap.get(bucketKey);
    if (!bucket) {
      bucket = {
        label: bucketKey,
        hours: 0,
        shifts: 0,
        daysOff: 0,
        startHourSum: 0,
        startHourCount: 0,
      };
      bucketMap.set(bucketKey, bucket);
    }

    if (row.is_day_off) {
      daysOff += 1;
      bucket.daysOff += 1;
      continue;
    }

    const hours = calculateWorkingHours(
      row.start_time,
      row.end_time,
      row.meal_start_time,
      row.meal_end_time,
      false,
    );
    totalHours += hours;
    totalShifts += 1;
    bucket.hours += hours;
    bucket.shifts += 1;

    if (row.start_time) {
      const startHour = localHourOf(row.start_time, timeZone);
      if (startHour !== null) {
        startHourSum += startHour;
        startHourCount += 1;
        bucket.startHourSum += startHour;
        bucket.startHourCount += 1;
      }
    }

    const empKey = row.mplm_id ?? 'unassigned';
    const empName = row.mplm_id
      ? (empNames.get(row.mplm_id) ?? 'Unknown')
      : 'Unassigned';
    let empAcc = empMap.get(empKey);
    if (!empAcc) {
      empAcc = { name: empName, hours: 0, shifts: 0 };
      empMap.set(empKey, empAcc);
    }
    empAcc.hours += hours;
    empAcc.shifts += 1;
  }

  const allBuckets = Array.from(bucketMap.values())
    .sort((a, b) => a.label.localeCompare(b.label))
    .slice(-MAX_ATTENDANCE_BUCKETS)
    .map((b) => ({
      period: b.label,
      hours: round2(b.hours),
      shifts: b.shifts,
      days_off: b.daysOff,
      avg_start_time:
        b.startHourCount > 0
          ? formatHour(b.startHourSum / b.startHourCount)
          : null,
    }));

  const roundedTotal = round2(totalHours);
  const avgHoursPerShift = totalShifts > 0 ? round2(totalHours / totalShifts) : 0;
  const avgStartTime =
    startHourCount > 0 ? formatHour(startHourSum / startHourCount) : null;

  const byEmployment = Array.from(empMap.values())
    .map((e) => ({ name: e.name, hours: round2(e.hours), shifts: e.shifts }))
    .sort((a, b) => b.hours - a.hours);

  const chart: ChartSpec | undefined =
    chartType !== 'none' && allBuckets.length > 0
      ? {
          title: `Work Hours by ${groupBy === 'day' ? 'Day' : groupBy === 'week' ? 'Week' : 'Month'}`,
          subtitle: `${dateFrom} to ${dateTo}`,
          type: chartType,
          unit: 'hrs',
          labels: allBuckets.map((b) => b.period),
          series: [{ name: 'Hours', values: allBuckets.map((b) => b.hours) }],
          stats: [
            { label: 'Total', value: `${roundedTotal} hrs` },
            { label: 'Shifts', value: `${totalShifts}` },
            { label: 'Avg/shift', value: `${avgHoursPerShift} hrs` },
            ...(avgStartTime ? [{ label: 'Avg start', value: avgStartTime }] : []),
            ...(daysOff > 0 ? [{ label: 'Days off', value: `${daysOff}` }] : []),
          ],
        }
      : undefined;

  return {
    payload: {
      date_from: dateFrom,
      date_to: dateTo,
      group_by: groupBy,
      total_hours: roundedTotal,
      total_shifts: totalShifts,
      days_off: daysOff,
      avg_hours_per_shift: avgHoursPerShift,
      avg_start_time: avgStartTime,
      truncated_at_row_limit: rows.length >= MAX_ATTENDANCE_ROWS,
      by_employment: byEmployment,
      buckets: allBuckets,
    },
    rowCount: rows.length,
    summary: `Analyzed ${rows.length} attendance row(s), ${allBuckets.length} bucket(s)`,
    chart,
  };
}

interface BillEmbedRow {
  tb_tyapp_yhbl_id: string;
  occurred_at: string;
  in_or_out: string;
  ownership: string;
  currency: string;
  amount: number;
  wallet_amount: number | null;
  remark: string | null;
  description: string | null;
  vendor:
    | {
        name: string;
        category: { display_name: string } | { display_name: string }[] | null;
      }
    | {
        name: string;
        category: { display_name: string } | { display_name: string }[] | null;
      }[]
    | null;
  wallet: { name: string } | { name: string }[] | null;
}

interface EatEmbedRow {
  tb_tyapp_yhet_id: string;
  eat_date: string;
  meal: string;
  home_amount: number;
  eaten_by_other: string | null;
  description: string | null;
  buy:
    | {
        home_unit: string | null;
        price:
          | {
              item:
                | { name_zh: string; name_en: string | null }
                | { name_zh: string; name_en: string | null }[]
                | null;
            }
          | {
              item:
                | { name_zh: string; name_en: string | null }
                | { name_zh: string; name_en: string | null }[]
                | null;
            }[]
          | null;
      }
    | {
        home_unit: string | null;
        price:
          | {
              item:
                | { name_zh: string; name_en: string | null }
                | { name_zh: string; name_en: string | null }[]
                | null;
            }
          | {
              item:
                | { name_zh: string; name_en: string | null }
                | { name_zh: string; name_en: string | null }[]
                | null;
            }[]
          | null;
      }[]
    | null;
}

async function runYyhomeActivity(
  supabase: SupabaseClient,
  args: Record<string, unknown>,
  timeZone: string,
): Promise<ToolExecutionResult> {
  const today = todayIn(timeZone);
  let dateFrom = isDateString(args['date_from']) ? args['date_from'] : today;
  let dateTo = isDateString(args['date_to']) ? args['date_to'] : dateFrom;
  if (dateFrom > dateTo) {
    [dateFrom, dateTo] = [dateTo, dateFrom];
  }
  if (daysBetween(dateFrom, dateTo) > MAX_YYHOME_RANGE_DAYS) {
    dateTo = addDays(dateFrom, MAX_YYHOME_RANGE_DAYS);
  }

  const rawInclude = asTrimmedString(args['include']);
  const include: 'both' | 'bills' | 'eat' =
    rawInclude === 'bills' || rawInclude === 'eat' || rawInclude === 'both'
      ? rawInclude
      : 'both';
  const keyword = asTrimmedString(args['keyword']).toLowerCase();
  const limit = clampInt(args['limit'], 1, MAX_YYHOME_LIMIT, 30);
  const withChart = args['with_chart'] === true;

  const billTotals = new Map<string, number>();
  const dailyOutByCurrency = new Map<string, Map<string, number>>();
  const currencyOutTotal = new Map<string, number>();
  let billsOut: Record<string, unknown>[] = [];
  let billCount = 0;

  if (include === 'both' || include === 'bills') {
    const { data, error } = await supabase
      .from('tyapp_yyhome_bill')
      .select(
        'tb_tyapp_yhbl_id, occurred_at, in_or_out, ownership, currency, amount, wallet_amount, remark, description, vendor:tyapp_yyhome_vendor(name, category:tyapp_yyhome_vendor_category!category_id(display_name)), wallet:tyapp_yyhome_wallet(name)',
      )
      .is('deleted_at', null)
      .gte('occurred_at', localDayStartIso(dateFrom, timeZone))
      .lt('occurred_at', localDayStartIso(addDays(dateTo, 1), timeZone))
      .order('occurred_at', { ascending: false })
      .limit(MAX_YYHOME_SCAN_ROWS);

    if (error) {
      return {
        payload: { error: error.message },
        rowCount: 0,
        summary: `Bill query failed: ${error.message}`,
      };
    }

    const mapped = ((data as BillEmbedRow[] | null) ?? []).map((b) => {
      const vendor = unwrapOne(b.vendor);
      const category = unwrapOne(vendor?.category);
      const wallet = unwrapOne(b.wallet);
      const date = localDateOf(b.occurred_at, timeZone);
      const amt = Number(b.amount) || 0;
      return {
        date,
        in_or_out: b.in_or_out,
        ownership: b.ownership,
        vendor: vendor?.name ?? '',
        category: category?.display_name ?? '',
        wallet: wallet?.name ?? '',
        currency: b.currency,
        amount: amt,
        remark: b.remark ?? null,
        description: b.description ?? null,
      };
    });

    const filtered = keyword
      ? mapped.filter((b) =>
          `${b.vendor} ${b.category} ${b.remark ?? ''} ${b.description ?? ''}`
            .toLowerCase()
            .includes(keyword),
        )
      : mapped;

    billCount = filtered.length;
    for (const b of filtered) {
      const key = `${b.in_or_out}:${b.currency}`;
      billTotals.set(key, round2((billTotals.get(key) ?? 0) + b.amount));
      if (b.in_or_out === 'out') {
        currencyOutTotal.set(
          b.currency,
          round2((currencyOutTotal.get(b.currency) ?? 0) + b.amount),
        );
        let byDate = dailyOutByCurrency.get(b.currency);
        if (!byDate) {
          byDate = new Map<string, number>();
          dailyOutByCurrency.set(b.currency, byDate);
        }
        byDate.set(b.date, round2((byDate.get(b.date) ?? 0) + b.amount));
      }
    }
    billsOut = filtered.slice(0, limit);
  }

  let eatsOut: Record<string, unknown>[] = [];
  let eatCount = 0;

  if (include === 'both' || include === 'eat') {
    const { data, error } = await supabase
      .from('tyapp_yyhome_eat')
      .select(
        'tb_tyapp_yhet_id, eat_date, meal, home_amount, eaten_by_other, description, buy:tyapp_yyhome_buy(home_unit, price:tyapp_yyhome_price(item:tyapp_yyhome_item(name_zh, name_en)))',
      )
      .is('deleted_at', null)
      .gte('eat_date', dateFrom)
      .lte('eat_date', dateTo)
      .order('eat_date', { ascending: true })
      .order('meal', { ascending: true })
      .limit(MAX_YYHOME_SCAN_ROWS);

    if (error) {
      return {
        payload: { error: error.message },
        rowCount: 0,
        summary: `Eat query failed: ${error.message}`,
      };
    }

    const mapped = ((data as EatEmbedRow[] | null) ?? []).map((e) => {
      const buy = unwrapOne(e.buy);
      const price = unwrapOne(buy?.price);
      const item = unwrapOne(price?.item);
      return {
        date: e.eat_date,
        meal: e.meal,
        item_zh: item?.name_zh ?? '',
        item_en: item?.name_en ?? '',
        amount: e.home_amount,
        unit: buy?.home_unit ?? '',
        eaten_by_other: e.eaten_by_other ?? null,
        description: e.description ?? null,
      };
    });

    const filtered = keyword
      ? mapped.filter((e) =>
          `${e.item_zh} ${e.item_en} ${e.description ?? ''}`
            .toLowerCase()
            .includes(keyword),
        )
      : mapped;

    eatCount = filtered.length;
    eatsOut = filtered.slice(0, limit);
  }

  let chart: ChartSpec | undefined;
  if (withChart && daysBetween(dateFrom, dateTo) >= 1 && currencyOutTotal.size > 0) {
    const dominantCurrency = Array.from(currencyOutTotal.entries()).sort(
      (a, b) => b[1] - a[1],
    )[0][0];
    const byDate = dailyOutByCurrency.get(dominantCurrency);
    if (byDate && byDate.size >= 2) {
      const labels = Array.from(byDate.keys()).sort().slice(-MAX_ATTENDANCE_BUCKETS);
      const values = labels.map((d) => byDate.get(d) ?? 0);
      chart = {
        title: `yyHome Spending (${dominantCurrency})`,
        subtitle: `${dateFrom} to ${dateTo}`,
        type: 'bar',
        unit: dominantCurrency,
        labels,
        series: [{ name: 'Out', values }],
        stats: [
          {
            label: 'Total out',
            value: `${currencyOutTotal.get(dominantCurrency) ?? 0} ${dominantCurrency}`,
          },
          { label: 'Bills', value: `${billCount}` },
        ],
      };
    }
  }

  const totalsObj: Record<string, number> = {};
  for (const [k, v] of billTotals.entries()) totalsObj[k] = v;

  return {
    payload: {
      date_from: dateFrom,
      date_to: dateTo,
      keyword: keyword || null,
      bill_count: billCount,
      bill_totals_by_direction_currency: totalsObj,
      bills: billsOut,
      eat_count: eatCount,
      eats: eatsOut,
    },
    rowCount: billCount + eatCount,
    summary: `Found ${billCount} bill(s) and ${eatCount} eat record(s)`,
    chart,
  };
}

export async function executeTool(
  supabase: SupabaseClient,
  name: string,
  rawArgs: string,
  timeZone: string,
): Promise<ToolExecutionResult> {
  let args: Record<string, unknown> = {};
  if (rawArgs && rawArgs.trim()) {
    try {
      const parsed: unknown = JSON.parse(rawArgs);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        args = parsed as Record<string, unknown>;
      }
    } catch {
      return {
        payload: { error: 'invalid_tool_arguments' },
        rowCount: 0,
        summary: 'Failed to parse JSON arguments',
      };
    }
  }

  switch (name) {
    case 'search_articles':
      return runSearchArticles(supabase, args);
    case 'attendance_stats':
      return runAttendanceStats(supabase, args, timeZone);
    case 'yyhome_activity':
      return runYyhomeActivity(supabase, args, timeZone);
    default:
      return {
        payload: { error: `unknown_tool: ${name}` },
        rowCount: 0,
        summary: `Unknown tool: ${name}`,
      };
  }
}
