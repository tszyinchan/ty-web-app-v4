import { Injectable, NgZone, inject, signal } from '@angular/core';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { SupabaseService } from '../../../../core/services/supabase.service';
import {
  FitEditSessionInput,
  FitEditSetInput,
  FitEntry,
  FitEntrySet,
  FitEntryType,
  FitEntryWithSets,
  FitSession,
  FitSessionDetail,
} from './fit.model';
import { RecordStatus } from '../../../../core/models/status.enum';
import { formatDate } from '../../../../core/utils/date-time.util';

type FitEntryNestedRow = FitEntry & {
  sets: FitEntrySet[] | null;
};

type FitSessionNestedRow = FitSession & {
  entries: FitEntryNestedRow[] | null;
};

type FitUniqueExerciseRow = {
  exercise_name: string;
  entry_type: FitEntryType;
};

const FIT_SESSION_DETAIL_SELECT = `
  *,
  entries:tyapp_fit_entry(
    *,
    sets:tyapp_fit_entry_set(*)
  )
`;

@Injectable({ providedIn: 'root' })
export class FitService {
  private supabase = inject(SupabaseService).client;
  private authService = inject(AuthService);
  private notification = inject(NotificationService);
  private zone = inject(NgZone);

  sessions = signal<FitSession[]>([]);
  patterns = signal<FitSession[]>([]);
  loading = signal(false);

  async fetchAllSessions(force = false) {
    if (this.sessions().length > 0 && !force) return;

    const userId = this.authService.userProfile()?.user_id;
    if (!userId) return;

    this.loading.set(true);

    try {
      const { data, error } = await this.supabase
        .from('tyapp_fit_session')
        .select('*')
        .eq('user_id', userId)
        .eq('is_pattern', false)
        .is('deleted_at', null)
        .order('session_date', { ascending: false })
        .order('tb_tyapp_fit_ssn_seq_no', { ascending: false });

      if (error) throw error;

      this.zone.run(() => {
        this.sessions.set((data || []) as FitSession[]);
        this.loading.set(false);
      });
    } catch (error: unknown) {
      this.notification.handleError('Fetch Fit Sessions Failed', error);
      this.zone.run(() => this.loading.set(false));
    }
  }

  async fetchPatterns(force = false) {
    if (this.patterns().length > 0 && !force) return;

    const userId = this.authService.userProfile()?.user_id;
    if (!userId) return;

    this.loading.set(true);

    try {
      const { data, error } = await this.supabase
        .from('tyapp_fit_session')
        .select('*')
        .eq('user_id', userId)
        .eq('is_pattern', true)
        .is('deleted_at', null)
        .order('session_title', { ascending: true })
        .order('tb_tyapp_fit_ssn_seq_no', { ascending: true });

      if (error) throw error;

      this.zone.run(() => {
        this.patterns.set((data || []) as FitSession[]);
        this.loading.set(false);
      });
    } catch (error: unknown) {
      this.notification.handleError('Fetch Fit Patterns Failed', error);
      this.zone.run(() => this.loading.set(false));
    }
  }

  async fetchSessionDetail(id: string): Promise<FitSessionDetail | null> {
    this.loading.set(true);

    try {
      const { data, error } = await this.supabase
        .from('tyapp_fit_session')
        .select(FIT_SESSION_DETAIL_SELECT)
        .eq('tb_tyapp_fit_ssn_id', id)
        .is('deleted_at', null)
        .single();

      if (error) throw error;

      const detail = this.mapNestedRowToDetail(data as FitSessionNestedRow);

      return this.zone.run(() => {
        this.loading.set(false);
        return detail;
      });
    } catch (error: unknown) {
      this.notification.handleError('Fetch Fit Session Detail Failed', error);
      return this.zone.run(() => {
        this.loading.set(false);
        return null;
      });
    }
  }

  async createSession(payload: FitEditSessionInput): Promise<string | null> {
    const userId = this.authService.userProfile()?.user_id;
    if (!userId) return null;

    this.loading.set(true);

    try {
      const { data: sessionId, error } = await this.supabase.rpc(
        'tyapp_fit_save_session',
        {
          p_payload: {
            ...payload,
            id: null,
            is_pattern: payload.is_pattern ?? false,
          },
        },
      );

      if (error) throw error;

      const createdId = sessionId as string;

      if (payload.is_pattern) {
        await this.fetchPatterns(true);
      } else {
        await this.fetchAllSessions(true);
      }

      return this.zone.run(() => {
        this.loading.set(false);
        this.notification.showSuccess(
          payload.is_pattern
            ? '課表已建立'
            : 'Fit session created successfully',
        );
        return createdId;
      });
    } catch (error: unknown) {
      this.notification.handleError('Create Fit Session Failed', error);
      return this.zone.run(() => {
        this.loading.set(false);
        return null;
      });
    }
  }

  async updateSession(payload: FitEditSessionInput): Promise<boolean> {
    if (!payload.id) return false;

    this.loading.set(true);

    try {
      const { error } = await this.supabase.rpc('tyapp_fit_save_session', {
        p_payload: payload,
      });

      if (error) throw error;

      if (payload.is_pattern) {
        await this.fetchPatterns(true);
      } else {
        await this.fetchAllSessions(true);
      }

      return this.zone.run(() => {
        this.loading.set(false);
        this.notification.showSuccess(
          payload.is_pattern
            ? '課表已更新'
            : 'Fit session updated successfully',
        );
        return true;
      });
    } catch (error: unknown) {
      this.notification.handleError('Update Fit Session Failed', error);
      return this.zone.run(() => {
        this.loading.set(false);
        return false;
      });
    }
  }

  async deleteSession(id: string): Promise<boolean> {
    this.loading.set(true);

    try {
      const { error } = await this.supabase.rpc(
        'tyapp_fit_soft_delete_session',
        { p_session_id: id },
      );

      if (error) throw error;

      this.zone.run(() => {
        this.sessions.update((list) =>
          list.filter((item) => item.tb_tyapp_fit_ssn_id !== id),
        );
        this.patterns.update((list) =>
          list.filter((item) => item.tb_tyapp_fit_ssn_id !== id),
        );
      });

      return this.zone.run(() => {
        this.loading.set(false);
        this.notification.showSuccess('Fit session deleted');
        return true;
      });
    } catch (error: unknown) {
      this.notification.handleError('Delete Fit Session Failed', error);
      return this.zone.run(() => {
        this.loading.set(false);
        return false;
      });
    }
  }

  async saveSession(payload: FitEditSessionInput): Promise<boolean> {
    if (payload.id) {
      return this.updateSession(payload);
    }

    const createdId = await this.createSession(payload);
    return !!createdId;
  }

  async applyPatternToToday(patternId: string): Promise<string | null> {
    const detail = await this.fetchSessionDetail(patternId);
    if (!detail) return null;

    if (!detail.session.is_pattern) {
      this.notification.handleError(
        '套用課表失敗',
        new Error('這不是課表'),
      );
      return null;
    }

    if (!detail.entries.length) {
      this.notification.handleError(
        '套用課表失敗',
        new Error('課表還沒有訓練項目'),
      );
      return null;
    }

    return this.createSession(this.cloneDetailAsTodaySession(detail));
  }

  private cloneDetailAsTodaySession(
    detail: FitSessionDetail,
  ): FitEditSessionInput {
    return {
      id: null,
      session_date: formatDate(new Date()),
      session_title: detail.session.session_title,
      location: detail.session.location,
      remarks: detail.session.remarks,
      is_pattern: false,
      status: detail.session.status ?? RecordStatus.Active,
      entries: (detail.entries || []).map((entry, entryIndex) => ({
        id: null,
        sort_order: entry.sort_order ?? entryIndex + 1,
        entry_type: entry.entry_type,
        exercise_name: entry.exercise_name || '',
        source_url: entry.source_url,
        remarks: entry.remarks,
        status: entry.status ?? RecordStatus.Active,
        sets: (entry.sets || []).map((set, setIndex) => ({
          id: null,
          set_no: set.set_no ?? setIndex + 1,
          weight_value: set.weight_value ?? null,
          weight_unit: set.weight_unit,
          reps_value: set.reps_value ?? null,
          duration_sec: set.duration_sec ?? null,
          calories_value: set.calories_value ?? null,
          distance_value: set.distance_value ?? null,
          distance_unit: set.distance_unit,
          incline_value: set.incline_value ?? null,
          level_text: set.level_text,
          side_code: set.side_code ?? null,
          remarks: set.remarks,
          status: set.status ?? RecordStatus.Active,
        })),
      })),
    };
  }

  buildRepeatedSets(input: {
    setCount: number;
    reps?: number | null;
    weight?: number | null;
    weightUnit?: string | null;
    durationSec?: number | null;
    inclineValue?: number | null;
    calories?: number | null;
    distance?: number | null;
    distanceUnit?: string | null;
    levelText?: string | null;
    sideCode?: 'left' | 'right' | 'both' | null;
    remarks?: string | null;
  }): FitEditSetInput[] {
    return Array.from({ length: input.setCount }).map((_, index) => ({
      id: null,
      set_no: index + 1,
      weight_value: input.weight ?? null,
      weight_unit: input.weightUnit ?? null,
      reps_value: input.reps ?? null,
      duration_sec: input.durationSec ?? null,
      calories_value: input.calories ?? null,
      distance_value: input.distance ?? null,
      distance_unit: input.distanceUnit ?? null,
      incline_value: input.inclineValue ?? null,
      level_text: input.levelText ?? null,
      side_code: input.sideCode ?? null,
      remarks: input.remarks ?? null,
      status: RecordStatus.Active,
    }));
  }

  async fetchUniqueExerciseNames(): Promise<
    Array<{ name: string; type: FitEntryType }>
  > {
    const userId = this.authService.userProfile()?.user_id;
    if (!userId) return [];

    try {
      const { data, error } = await this.supabase.rpc(
        'tyapp_fit_unique_exercise_names',
      );

      if (error) throw error;

      const rows = (data || []) as FitUniqueExerciseRow[];
      return rows.map((row) => ({
        name: row.exercise_name,
        type: row.entry_type,
      }));
    } catch (error: unknown) {
      this.notification.handleError('Fetch Exercise Names Failed', error);
      return [];
    }
  }

  async fetchRecentThreadDetails(limit = 15): Promise<FitSessionDetail[]> {
    const userId = this.authService.userProfile()?.user_id;
    if (!userId) return [];

    try {
      const { data, error } = await this.supabase
        .from('tyapp_fit_session')
        .select(FIT_SESSION_DETAIL_SELECT)
        .eq('user_id', userId)
        .eq('is_pattern', false)
        .is('deleted_at', null)
        .order('session_date', { ascending: false })
        .order('tb_tyapp_fit_ssn_seq_no', { ascending: false })
        .limit(limit);

      if (error) throw error;

      const rows = (data || []) as FitSessionNestedRow[];
      return rows.map((row) => this.mapNestedRowToDetail(row));
    } catch (error: unknown) {
      this.notification.handleError('Fetch Recent Threads Failed', error);
      return [];
    }
  }

  private mapNestedRowToDetail(row: FitSessionNestedRow): FitSessionDetail {
    const { entries: rawEntries, ...session } = row;

    const entries: FitEntryWithSets[] = (rawEntries || [])
      .filter((entry) => !entry.deleted_at)
      .sort(
        (a, b) =>
          (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
          (a.tb_tyapp_fit_ntry_seq_no ?? 0) -
            (b.tb_tyapp_fit_ntry_seq_no ?? 0),
      )
      .map((entry): FitEntryWithSets => {
        const { sets: rawSets, ...entryFields } = entry;
        const sets = (rawSets || [])
          .filter((set) => !set.deleted_at)
          .sort(
            (a, b) =>
              (a.set_no ?? 0) - (b.set_no ?? 0) ||
              (a.tb_tyapp_fit_set_seq_no ?? 0) -
                (b.tb_tyapp_fit_set_seq_no ?? 0),
          );

        return {
          ...entryFields,
          sets,
        };
      });

    return {
      session,
      entries,
    };
  }
}
