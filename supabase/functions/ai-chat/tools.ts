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
const MAX_DAILY_LOG_RANGE_DAYS = 93;
const MAX_WORKOUT_RANGE_DAYS = 180;
const MAX_WORKOUT_LIMIT = 25;
const MAX_FRIDGE_LIMIT = 60;
const MAX_PRICE_LIMIT = 30;
const MAX_LEDGER_LIMIT = 60;
const MAX_BLOG_LIMIT = 20;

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
      name: 'search_blog',
      description:
        'Search personal blog posts in tyapp_blog_post by keyword, tag, or status (draft, published, all). Does not expose private_notes.',
      parameters: {
        type: 'object',
        properties: {
          keyword: {
            type: 'string',
            description: 'Keyword matching title, summary, or body.',
          },
          tag: {
            type: 'string',
            description: 'Filter posts containing this tag.',
          },
          status: {
            type: 'string',
            enum: ['all', 'published', 'draft'],
            description: 'Post status filter. Default all.',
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
  {
    type: 'function',
    function: {
      name: 'yyhome_fridge',
      description:
        'Check current yyHome fridge/pantry stock (remaining items via tyapp_yyhome_fridge RPC). Supports keyword filter and expiring_within_days.',
      parameters: {
        type: 'object',
        properties: {
          keyword: {
            type: 'string',
            description:
              'Optional substring filter for item, product, brand, or vendor name.',
          },
          expiring_within_days: {
            type: 'number',
            description:
              'If set, only return items with an expiry_date on or before today + N days (includes already expired items).',
          },
          limit: {
            type: 'number',
            description: 'Max rows to return (1 to 60, default 30).',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'yyhome_prices',
      description:
        'Search historical product prices in tyapp_yyhome_price by item name, product name, brand, or vendor.',
      parameters: {
        type: 'object',
        properties: {
          keyword: {
            type: 'string',
            description:
              'Substring to match item name (zh/en), product name, brand, or vendor.',
          },
          limit: {
            type: 'number',
            description: 'Max rows to return (1 to 30, default 15).',
          },
        },
        required: ['keyword'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'query_daily_log',
      description:
        'Read the signed-in user Daily Log moods, titles, and checklist completion for a date range (max 93 days). Computes completion stats and can output a chart.',
      parameters: {
        type: 'object',
        properties: {
          date_from: {
            type: 'string',
            description:
              'Inclusive start log_date in YYYY-MM-DD format. Defaults to 6 days ago.',
          },
          date_to: {
            type: 'string',
            description:
              'Inclusive end log_date in YYYY-MM-DD format. Defaults to today.',
          },
          keyword: {
            type: 'string',
            description:
              'Optional substring filter for item text, title, or remarks.',
          },
          with_chart: {
            type: 'boolean',
            description:
              'Set true to include a bar chart of completed items per day.',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'query_workouts',
      description:
        'Read workout sessions, exercises, and sets from tyapp_fit_session for a date range (max 180 days). Computes session count and exercise frequency and can output a weekly bar chart.',
      parameters: {
        type: 'object',
        properties: {
          date_from: {
            type: 'string',
            description:
              'Inclusive start session_date in YYYY-MM-DD format. Defaults to 30 days ago.',
          },
          date_to: {
            type: 'string',
            description:
              'Inclusive end session_date in YYYY-MM-DD format. Defaults to today.',
          },
          exercise: {
            type: 'string',
            description:
              'Optional substring filter on exercise_name or session_title.',
          },
          limit: {
            type: 'number',
            description: 'Max sessions returned (1 to 25, default 15).',
          },
          with_chart: {
            type: 'boolean',
            description:
              'Set true to include a weekly workout session chart.',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'query_ledger',
      description:
        'Read Ledger financial entries (fixed deposits, savings, investments, FX conversions, transfers) and summarize totals by currency and type. Can filter by maturing_within_days or entry_type.',
      parameters: {
        type: 'object',
        properties: {
          entry_type: {
            type: 'string',
            enum: [
              'all',
              'fixed_deposit',
              'savings',
              'investment',
              'fx',
              'transfer_out',
            ],
            description: 'Optional entry type filter. Default all.',
          },
          currency: {
            type: 'string',
            enum: ['all', 'USD', 'CAD', 'HKD'],
            description: 'Optional currency filter. Default all.',
          },
          institution: {
            type: 'string',
            description: 'Optional substring filter on institution name.',
          },
          maturing_within_days: {
            type: 'number',
            description:
              'If set, only return entries whose end_date is between today and today + N days.',
          },
          limit: {
            type: 'number',
            description: 'Max detail rows returned (1 to 60, default 30).',
          },
        },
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

function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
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

function snippetOf(
  text: string | null | undefined,
  max = MAX_SNIPPET_LEN,
): string {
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

function clampDateRange(
  rawFrom: unknown,
  rawTo: unknown,
  defaultDaysBack: number,
  maxDays: number,
  timeZone: string,
): { dateFrom: string; dateTo: string } {
  const today = todayIn(timeZone);
  let dateTo = isDateString(rawTo) ? rawTo : today;
  let dateFrom = isDateString(rawFrom)
    ? rawFrom
    : addDays(dateTo, -defaultDaysBack);
  if (dateFrom > dateTo) {
    [dateFrom, dateTo] = [dateTo, dateFrom];
  }
  if (daysBetween(dateFrom, dateTo) > maxDays) {
    dateFrom = addDays(dateTo, -maxDays);
  }
  return { dateFrom, dateTo };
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

interface BlogRow {
  tb_tyapp_blog_pst_id: string;
  slug: string;
  title: string;
  summary: string;
  body: string | null;
  tags: string[] | null;
  status: number;
  published_at: string | null;
  remarks: string | null;
}

async function runSearchBlog(
  supabase: SupabaseClient,
  args: Record<string, unknown>,
): Promise<ToolExecutionResult> {
  const keyword = sanitizeSearchTerm(asTrimmedString(args['keyword']));
  const tag = asTrimmedString(args['tag']);
  const statusArg = asTrimmedString(args['status']);
  const limit = clampInt(args['limit'], 1, MAX_BLOG_LIMIT, 10);

  let query = supabase
    .from('tyapp_blog_post')
    .select(
      'tb_tyapp_blog_pst_id, slug, title, summary, body, tags, status, published_at, remarks',
    )
    .is('deleted_at', null)
    .order('published_at', { ascending: false, nullsFirst: true })
    .limit(limit);

  if (statusArg === 'published') query = query.eq('status', 1);
  if (statusArg === 'draft') query = query.eq('status', 0);
  if (tag) query = query.contains('tags', [tag]);
  if (keyword) {
    query = query.or(
      `title.ilike.%${keyword}%,summary.ilike.%${keyword}%,body.ilike.%${keyword}%`,
    );
  }

  const { data, error } = await query;
  if (error) {
    return {
      payload: { error: error.message },
      rowCount: 0,
      summary: `Blog query failed: ${error.message}`,
    };
  }

  const rows = ((data as BlogRow[] | null) ?? []).map((r) => ({
    slug: r.slug,
    title: r.title,
    status: r.status === 1 ? 'published' : 'draft',
    published_at: r.published_at,
    tags: r.tags ?? [],
    summary: r.summary,
    snippet: snippetOf(r.body),
  }));

  return {
    payload: { count: rows.length, posts: rows },
    rowCount: rows.length,
    summary: `Found ${rows.length} blog post(s)`,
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
  const { dateFrom, dateTo } = clampDateRange(
    args['date_from'],
    args['date_to'],
    180,
    MAX_ATTENDANCE_RANGE_DAYS,
    timeZone,
  );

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
  const empMap = new Map<
    string,
    { name: string; hours: number; shifts: number }
  >();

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
  const avgHoursPerShift =
    totalShifts > 0 ? round2(totalHours / totalShifts) : 0;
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
  if (
    withChart &&
    daysBetween(dateFrom, dateTo) >= 1 &&
    currencyOutTotal.size > 0
  ) {
    const dominantCurrency = Array.from(currencyOutTotal.entries()).sort(
      (a, b) => b[1] - a[1],
    )[0][0];
    const byDate = dailyOutByCurrency.get(dominantCurrency);
    if (byDate && byDate.size >= 2) {
      const labels = Array.from(byDate.keys())
        .sort()
        .slice(-MAX_ATTENDANCE_BUCKETS);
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

interface FridgeRpcRow {
  home_amount: number;
  home_unit: string | null;
  expiry_date: string | null;
  eat_priority: number;
  remaining: number;
  eaten: number;
  item_name_zh: string | null;
  item_name_en: string | null;
  vendor_name: string | null;
  product_name: string | null;
  product_name_zh: string | null;
  brand: string | null;
}

async function runYyhomeFridge(
  supabase: SupabaseClient,
  args: Record<string, unknown>,
  timeZone: string,
): Promise<ToolExecutionResult> {
  const keyword = asTrimmedString(args['keyword']).toLowerCase();
  const hasExpiryFilter =
    args['expiring_within_days'] !== undefined &&
    args['expiring_within_days'] !== null;
  const expiringDays = hasExpiryFilter
    ? clampInt(args['expiring_within_days'], 0, 365, 14)
    : null;
  const limit = clampInt(args['limit'], 1, MAX_FRIDGE_LIMIT, 30);

  const { data, error } = await supabase.rpc('tyapp_yyhome_fridge');
  if (error) {
    return {
      payload: { error: error.message },
      rowCount: 0,
      summary: `Fridge query failed: ${error.message}`,
    };
  }

  const today = todayIn(timeZone);
  const cutoff = expiringDays !== null ? addDays(today, expiringDays) : null;

  const all = ((data as FridgeRpcRow[] | null) ?? []).map((r) => ({
    item_zh: r.item_name_zh ?? '',
    item_en: r.item_name_en ?? '',
    product_name: r.product_name_zh || r.product_name || '',
    brand: r.brand ?? '',
    vendor: r.vendor_name ?? '',
    remaining: round2(Number(r.remaining) || 0),
    unit: r.home_unit ?? '',
    expiry_date: r.expiry_date,
    eat_priority: r.eat_priority,
    days_to_expiry: r.expiry_date ? daysBetween(today, r.expiry_date) : null,
  }));

  let filtered = all.filter((r) => r.remaining > 0);
  if (keyword) {
    filtered = filtered.filter((r) =>
      `${r.item_zh} ${r.item_en} ${r.product_name} ${r.brand} ${r.vendor}`
        .toLowerCase()
        .includes(keyword),
    );
  }
  if (cutoff) {
    filtered = filtered.filter(
      (r) => r.expiry_date !== null && r.expiry_date <= cutoff,
    );
  }

  filtered.sort((a, b) => {
    if (a.expiry_date && b.expiry_date)
      return a.expiry_date.localeCompare(b.expiry_date);
    if (a.expiry_date) return -1;
    if (b.expiry_date) return 1;
    return b.eat_priority - a.eat_priority;
  });

  const expiringSoonCount = all.filter(
    (r) => r.remaining > 0 && r.days_to_expiry !== null && r.days_to_expiry <= 7,
  ).length;

  return {
    payload: {
      total_in_stock: all.filter((r) => r.remaining > 0).length,
      expiring_within_7_days: expiringSoonCount,
      matched_count: filtered.length,
      items: filtered.slice(0, limit),
    },
    rowCount: filtered.length,
    summary: `Found ${filtered.length} fridge item(s)`,
  };
}

interface PriceEmbedRow {
  priced_at: string;
  product_name: string | null;
  product_name_zh: string | null;
  brand: string | null;
  currency: string;
  packed_price: number | null;
  marked_price: number | null;
  marked_amount: number | null;
  marked_unit: string | null;
  packed_amount: number | null;
  packed_unit: string | null;
  is_organic: boolean | null;
  remarks: string | null;
  item:
    | { name_zh: string; name_en: string | null }
    | { name_zh: string; name_en: string | null }[]
    | null;
  vendor: { name: string } | { name: string }[] | null;
}

async function runYyhomePrices(
  supabase: SupabaseClient,
  args: Record<string, unknown>,
): Promise<ToolExecutionResult> {
  const keyword = asTrimmedString(args['keyword']).toLowerCase();
  const limit = clampInt(args['limit'], 1, MAX_PRICE_LIMIT, 15);
  if (!keyword) {
    return {
      payload: { error: 'keyword_required' },
      rowCount: 0,
      summary: 'Keyword is required for price lookup',
    };
  }

  const { data, error } = await supabase
    .from('tyapp_yyhome_price')
    .select(
      'priced_at, product_name, product_name_zh, brand, currency, packed_price, marked_price, marked_amount, marked_unit, packed_amount, packed_unit, is_organic, remarks, item:tyapp_yyhome_item(name_zh, name_en), vendor:tyapp_yyhome_vendor(name)',
    )
    .is('deleted_at', null)
    .order('priced_at', { ascending: false })
    .limit(MAX_YYHOME_SCAN_ROWS);

  if (error) {
    return {
      payload: { error: error.message },
      rowCount: 0,
      summary: `Price query failed: ${error.message}`,
    };
  }

  const matched = ((data as PriceEmbedRow[] | null) ?? [])
    .map((p) => {
      const item = unwrapOne(p.item);
      const vendor = unwrapOne(p.vendor);
      return {
        priced_at: p.priced_at,
        item_zh: item?.name_zh ?? '',
        item_en: item?.name_en ?? '',
        product_name: p.product_name_zh || p.product_name || '',
        brand: p.brand ?? '',
        vendor: vendor?.name ?? '',
        currency: p.currency,
        packed_price: p.packed_price,
        packed_amount: p.packed_amount,
        packed_unit: p.packed_unit,
        marked_price: p.marked_price,
        marked_amount: p.marked_amount,
        marked_unit: p.marked_unit,
        is_organic: p.is_organic,
        remarks: p.remarks,
      };
    })
    .filter((p) =>
      `${p.item_zh} ${p.item_en} ${p.product_name} ${p.brand} ${p.vendor} ${p.remarks ?? ''}`
        .toLowerCase()
        .includes(keyword),
    );

  return {
    payload: {
      keyword,
      matched_count: matched.length,
      prices: matched.slice(0, limit),
    },
    rowCount: matched.length,
    summary: `Found ${matched.length} price record(s)`,
  };
}

interface DailyLogDayRow {
  log_date: string;
  mood_key: string | null;
  title: string | null;
}

interface DailyLogDayItemRow {
  log_date: string;
  item_id: string;
  completed_at: string | null;
  remarks: string | null;
}

interface DailyLogLibRow {
  tb_tyapp_dl_itm_id: string;
  item_text: string;
  emoji: string | null;
}

async function runQueryDailyLog(
  supabase: SupabaseClient,
  args: Record<string, unknown>,
  userId: string,
  timeZone: string,
): Promise<ToolExecutionResult> {
  const { dateFrom, dateTo } = clampDateRange(
    args['date_from'],
    args['date_to'],
    6,
    MAX_DAILY_LOG_RANGE_DAYS,
    timeZone,
  );
  const keyword = asTrimmedString(args['keyword']).toLowerCase();
  const withChart = args['with_chart'] === true;

  const [daysRes, itemsRes, libRes] = await Promise.all([
    supabase
      .from('tyapp_daily_log_day')
      .select('log_date, mood_key, title')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .gte('log_date', dateFrom)
      .lte('log_date', dateTo)
      .order('log_date', { ascending: true }),
    supabase
      .from('tyapp_daily_log_day_item')
      .select('log_date, item_id, completed_at, remarks')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .gte('log_date', dateFrom)
      .lte('log_date', dateTo)
      .order('log_date', { ascending: true })
      .order('sort_order', { ascending: true })
      .limit(500),
    supabase
      .from('tyapp_daily_log_item')
      .select('tb_tyapp_dl_itm_id, item_text, emoji')
      .eq('user_id', userId)
      .is('deleted_at', null),
  ]);

  if (daysRes.error || itemsRes.error || libRes.error) {
    const msg =
      daysRes.error?.message ||
      itemsRes.error?.message ||
      libRes.error?.message ||
      'error';
    return {
      payload: { error: msg },
      rowCount: 0,
      summary: `Daily Log query failed: ${msg}`,
    };
  }

  const libMap = new Map<string, DailyLogLibRow>();
  for (const l of (libRes.data as DailyLogLibRow[] | null) ?? []) {
    libMap.set(l.tb_tyapp_dl_itm_id, l);
  }

  interface DayAcc {
    date: string;
    mood: string | null;
    title: string | null;
    completed: number;
    total: number;
    items: { text: string; done: boolean; remarks: string | null }[];
  }

  const dayMap = new Map<string, DayAcc>();
  const moodCounts = new Map<string, number>();

  for (const d of (daysRes.data as DailyLogDayRow[] | null) ?? []) {
    dayMap.set(d.log_date, {
      date: d.log_date,
      mood: d.mood_key,
      title: d.title,
      completed: 0,
      total: 0,
      items: [],
    });
    if (d.mood_key)
      moodCounts.set(d.mood_key, (moodCounts.get(d.mood_key) ?? 0) + 1);
  }

  let totalItems = 0;
  let totalCompleted = 0;

  for (const row of (itemsRes.data as DailyLogDayItemRow[] | null) ?? []) {
    const lib = libMap.get(row.item_id);
    const label = lib
      ? `${lib.emoji ? `${lib.emoji} ` : ''}${lib.item_text}`
      : row.item_id;
    let day = dayMap.get(row.log_date);
    if (!day) {
      day = {
        date: row.log_date,
        mood: null,
        title: null,
        completed: 0,
        total: 0,
        items: [],
      };
      dayMap.set(row.log_date, day);
    }
    const done = Boolean(row.completed_at);
    if (
      keyword &&
      !`${label} ${row.remarks ?? ''} ${day.title ?? ''}`
        .toLowerCase()
        .includes(keyword)
    ) {
      continue;
    }
    day.total += 1;
    totalItems += 1;
    if (done) {
      day.completed += 1;
      totalCompleted += 1;
    }
    day.items.push({ text: label, done, remarks: row.remarks });
  }

  const days = Array.from(dayMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .filter(
      (d) =>
        !keyword ||
        d.items.length > 0 ||
        (d.title ?? '').toLowerCase().includes(keyword),
    );

  const completionRate =
    totalItems > 0 ? round2((totalCompleted / totalItems) * 100) : 0;

  const moodSummary: Record<string, number> = {};
  for (const [k, v] of moodCounts.entries()) moodSummary[k] = v;

  const chart: ChartSpec | undefined =
    withChart && days.length > 0
      ? {
          title: 'Daily Log Completed Items',
          subtitle: `${dateFrom} to ${dateTo}`,
          type: 'bar',
          unit: 'items',
          labels: days.slice(-MAX_ATTENDANCE_BUCKETS).map((d) => d.date),
          series: [
            {
              name: 'Completed',
              values: days
                .slice(-MAX_ATTENDANCE_BUCKETS)
                .map((d) => d.completed),
            },
          ],
          stats: [
            { label: 'Days', value: `${days.length}` },
            { label: 'Completed', value: `${totalCompleted}/${totalItems}` },
            { label: 'Rate', value: `${completionRate}%` },
          ],
        }
      : undefined;

  return {
    payload: {
      date_from: dateFrom,
      date_to: dateTo,
      days_count: days.length,
      total_items: totalItems,
      total_completed: totalCompleted,
      completion_rate_pct: completionRate,
      mood_counts: moodSummary,
      days: days.slice(-31).map((d) => ({
        date: d.date,
        mood: d.mood,
        title: d.title,
        completed: d.completed,
        total: d.total,
        items: d.items.slice(0, 12),
      })),
    },
    rowCount: days.length,
    summary: `Found ${days.length} daily log day(s), ${totalCompleted}/${totalItems} done`,
    chart,
  };
}

interface FitSetRow {
  set_no: number;
  weight_value: number | null;
  weight_unit: string | null;
  reps_value: number | null;
  duration_sec: number | null;
  distance_value: number | null;
  distance_unit: string | null;
  calories_value: number | null;
  deleted_at: string | null;
}

interface FitEntryRow {
  exercise_name: string;
  entry_type: string;
  remarks: string | null;
  deleted_at: string | null;
  sets: FitSetRow[] | null;
}

interface FitSessionRow {
  session_date: string;
  session_title: string | null;
  location: string | null;
  remarks: string | null;
  entries: FitEntryRow[] | null;
}

async function runQueryWorkouts(
  supabase: SupabaseClient,
  args: Record<string, unknown>,
  userId: string,
  timeZone: string,
): Promise<ToolExecutionResult> {
  const { dateFrom, dateTo } = clampDateRange(
    args['date_from'],
    args['date_to'],
    30,
    MAX_WORKOUT_RANGE_DAYS,
    timeZone,
  );
  const exerciseFilter = asTrimmedString(args['exercise']).toLowerCase();
  const limit = clampInt(args['limit'], 1, MAX_WORKOUT_LIMIT, 15);
  const withChart = args['with_chart'] === true;

  const { data, error } = await supabase
    .from('tyapp_fit_session')
    .select(
      'session_date, session_title, location, remarks, entries:tyapp_fit_entry(exercise_name, entry_type, remarks, deleted_at, sets:tyapp_fit_entry_set(set_no, weight_value, weight_unit, reps_value, duration_sec, distance_value, distance_unit, calories_value, deleted_at))',
    )
    .eq('user_id', userId)
    .eq('is_pattern', false)
    .is('deleted_at', null)
    .gte('session_date', dateFrom)
    .lte('session_date', dateTo)
    .order('session_date', { ascending: false })
    .limit(100);

  if (error) {
    return {
      payload: { error: error.message },
      rowCount: 0,
      summary: `Workout query failed: ${error.message}`,
    };
  }

  const weekCounts = new Map<string, number>();
  const exerciseCounts = new Map<string, number>();

  const sessions = ((data as FitSessionRow[] | null) ?? [])
    .map((s) => {
      const liveEntries = (s.entries ?? [])
        .filter((e) => !e.deleted_at)
        .map((e) => {
          const liveSets = (e.sets ?? [])
            .filter((st) => !st.deleted_at)
            .sort((a, b) => a.set_no - b.set_no)
            .map((st) => ({
              set_no: st.set_no,
              weight:
                st.weight_value !== null
                  ? `${st.weight_value}${st.weight_unit ?? ''}`
                  : null,
              reps: st.reps_value,
              duration_sec: st.duration_sec,
              distance:
                st.distance_value !== null
                  ? `${st.distance_value}${st.distance_unit ?? ''}`
                  : null,
              calories: st.calories_value,
            }));
          return {
            exercise: e.exercise_name,
            type: e.entry_type,
            set_count: liveSets.length,
            sets: liveSets.slice(0, 6),
          };
        });
      return {
        date: s.session_date,
        title: s.session_title,
        location: s.location,
        remarks: s.remarks ? snippetOf(s.remarks, 100) : null,
        exercises: liveEntries,
      };
    })
    .filter((s) => {
      if (!exerciseFilter) return true;
      return (
        (s.title ?? '').toLowerCase().includes(exerciseFilter) ||
        s.exercises.some((e) =>
          e.exercise.toLowerCase().includes(exerciseFilter),
        )
      );
    });

  for (const s of sessions) {
    const wk = weekStartOf(s.date);
    weekCounts.set(wk, (weekCounts.get(wk) ?? 0) + 1);
    for (const e of s.exercises) {
      exerciseCounts.set(e.exercise, (exerciseCounts.get(e.exercise) ?? 0) + 1);
    }
  }

  const topExercises = Array.from(exerciseCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, count]) => ({ name, count }));

  const weekLabels = Array.from(weekCounts.keys())
    .sort()
    .slice(-MAX_ATTENDANCE_BUCKETS);
  const chart: ChartSpec | undefined =
    withChart && weekLabels.length > 0
      ? {
          title: 'Workouts per Week',
          subtitle: `${dateFrom} to ${dateTo}`,
          type: 'bar',
          unit: 'sessions',
          labels: weekLabels,
          series: [
            {
              name: 'Sessions',
              values: weekLabels.map((wk) => weekCounts.get(wk) ?? 0),
            },
          ],
          stats: [
            { label: 'Sessions', value: `${sessions.length}` },
            { label: 'Weeks', value: `${weekLabels.length}` },
          ],
        }
      : undefined;

  return {
    payload: {
      date_from: dateFrom,
      date_to: dateTo,
      session_count: sessions.length,
      top_exercises: topExercises,
      sessions: sessions.slice(0, limit),
    },
    rowCount: sessions.length,
    summary: `Found ${sessions.length} workout session(s)`,
    chart,
  };
}

interface LedgerRow {
  entry_major: number;
  entry_minor: number | null;
  entry_type: number;
  money_owner: number;
  institution: string;
  currency: string;
  amount: number;
  start_date: string;
  end_date: string | null;
  term_label: string | null;
  annual_rate: number | null;
  interest: number | null;
  fx_to_currency: string | null;
  fx_to_amount: number | null;
  needs_review: boolean;
  remarks: string | null;
}

const LEDGER_TYPE_NAME: Record<number, string> = {
  1: 'fixed_deposit',
  2: 'savings',
  3: 'investment',
  4: 'fx',
  5: 'transfer_out',
};

const LEDGER_TYPE_CODE: Record<string, number> = {
  fixed_deposit: 1,
  savings: 2,
  investment: 3,
  fx: 4,
  transfer_out: 5,
};

async function runQueryLedger(
  supabase: SupabaseClient,
  args: Record<string, unknown>,
  timeZone: string,
): Promise<ToolExecutionResult> {
  const typeArg = asTrimmedString(args['entry_type']);
  const currencyArg = asTrimmedString(args['currency']);
  const institutionFilter = asTrimmedString(args['institution']).toLowerCase();
  const hasMaturing =
    args['maturing_within_days'] !== undefined &&
    args['maturing_within_days'] !== null;
  const maturingDays = hasMaturing
    ? clampInt(args['maturing_within_days'], 0, 730, 60)
    : null;
  const limit = clampInt(args['limit'], 1, MAX_LEDGER_LIMIT, 30);

  let query = supabase
    .from('tyapp_ledger_entry')
    .select(
      'entry_major, entry_minor, entry_type, money_owner, institution, currency, amount, start_date, end_date, term_label, annual_rate, interest, fx_to_currency, fx_to_amount, needs_review, remarks',
    )
    .is('deleted_at', null)
    .eq('status', RECORD_ACTIVE)
    .order('end_date', { ascending: true, nullsFirst: false })
    .order('start_date', { ascending: false })
    .limit(200);

  if (typeArg && typeArg !== 'all' && LEDGER_TYPE_CODE[typeArg]) {
    query = query.eq('entry_type', LEDGER_TYPE_CODE[typeArg]);
  }
  if (currencyArg && currencyArg !== 'all') {
    query = query.eq('currency', currencyArg);
  }

  const { data, error } = await query;
  if (error) {
    return {
      payload: { error: error.message },
      rowCount: 0,
      summary: `Ledger query failed: ${error.message}`,
    };
  }

  const today = todayIn(timeZone);
  const cutoff = maturingDays !== null ? addDays(today, maturingDays) : null;

  const filtered = ((data as LedgerRow[] | null) ?? [])
    .filter((r) => {
      if (
        institutionFilter &&
        !r.institution.toLowerCase().includes(institutionFilter)
      ) {
        return false;
      }
      if (cutoff) {
        if (!r.end_date) return false;
        if (r.end_date < today || r.end_date > cutoff) return false;
      }
      return true;
    })
    .map((r) => ({
      ref:
        r.entry_minor !== null
          ? `${r.entry_major}.${r.entry_minor}`
          : `${r.entry_major}`,
      type: LEDGER_TYPE_NAME[r.entry_type] ?? String(r.entry_type),
      owner: r.money_owner === 1 ? 'parents' : 'self',
      institution: r.institution,
      currency: r.currency,
      amount: round2(Number(r.amount) || 0),
      start_date: r.start_date,
      end_date: r.end_date,
      term_label: r.term_label,
      annual_rate: r.annual_rate,
      interest: r.interest,
      fx_to: r.fx_to_currency
        ? `${r.fx_to_amount ?? ''} ${r.fx_to_currency}`.trim()
        : null,
      needs_review: r.needs_review,
      remarks: r.remarks ? snippetOf(r.remarks, 100) : null,
    }));

  const totalsByCurrencyType = new Map<string, number>();
  for (const r of filtered) {
    const key = `${r.type}:${r.currency}`;
    totalsByCurrencyType.set(
      key,
      round2((totalsByCurrencyType.get(key) ?? 0) + r.amount),
    );
  }
  const totalsObj: Record<string, number> = {};
  for (const [k, v] of totalsByCurrencyType.entries()) totalsObj[k] = v;

  return {
    payload: {
      count: filtered.length,
      totals_by_type_currency: totalsObj,
      entries: filtered.slice(0, limit),
    },
    rowCount: filtered.length,
    summary: `Found ${filtered.length} ledger entry(s)`,
  };
}

export async function executeTool(
  supabase: SupabaseClient,
  name: string,
  rawArgs: string,
  userId: string,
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
    case 'search_blog':
      return runSearchBlog(supabase, args);
    case 'attendance_stats':
      return runAttendanceStats(supabase, args, timeZone);
    case 'yyhome_activity':
      return runYyhomeActivity(supabase, args, timeZone);
    case 'yyhome_fridge':
      return runYyhomeFridge(supabase, args, timeZone);
    case 'yyhome_prices':
      return runYyhomePrices(supabase, args);
    case 'query_daily_log':
      return runQueryDailyLog(supabase, args, userId, timeZone);
    case 'query_workouts':
      return runQueryWorkouts(supabase, args, userId, timeZone);
    case 'query_ledger':
      return runQueryLedger(supabase, args, timeZone);
    default:
      return {
        payload: { error: `unknown_tool: ${name}` },
        rowCount: 0,
        summary: `Unknown tool: ${name}`,
      };
  }
}
