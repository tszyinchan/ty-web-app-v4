import { Injectable, inject, NgZone, signal } from '@angular/core';
import { NotificationService } from '../../../../core/services/notification.service';
import { SupabaseService } from '../../../../core/services/supabase.service';
import {
  LedgerEntry,
  LedgerEntrySavePayload,
  LedgerIncome,
  LedgerIncomeSavePayload,
  LedgerSnapshot,
  LedgerSnapshotPayload,
  LedgerSource,
  LedgerSourceSavePayload,
} from './ledger.model';

@Injectable({ providedIn: 'root' })
export class LedgerService {
  private supabase = inject(SupabaseService).client;
  private notification = inject(NotificationService);
  private zone = inject(NgZone);

  entries = signal<LedgerEntry[]>([]);
  sources = signal<LedgerSource[]>([]);
  incomes = signal<LedgerIncome[]>([]);
  snapshots = signal<LedgerSnapshot[]>([]);
  loading = signal(false);
  loaded = signal(false);

  async fetchAll(force = false) {
    if (this.loaded() && !force) return;

    this.loading.set(true);
    try {
      const [entries, sources, incomes, snapshots] = await Promise.all([
        this.supabase.from('tyapp_ledger_entry').select('*').is('deleted_at', null),
        this.supabase
          .from('tyapp_ledger_source')
          .select('tb_tyapp_ldg_src_id, entry_id, source_kind, source_entry_id, amount')
          .is('deleted_at', null),
        this.supabase
          .from('tyapp_ledger_income')
          .select('tb_tyapp_ldg_inc_id, entry_id, income_date, amount, remarks')
          .is('deleted_at', null),
        this.supabase
          .from('tyapp_ledger_snapshot')
          .select('tb_tyapp_ldg_snp_id, published_at, payload, remarks')
          .is('deleted_at', null)
          .order('published_at', { ascending: false }),
      ]);

      const error = entries.error || sources.error || incomes.error || snapshots.error;
      if (error) throw error;

      this.zone.run(() => {
        this.entries.set((entries.data ?? []) as LedgerEntry[]);
        this.sources.set((sources.data ?? []) as LedgerSource[]);
        this.incomes.set((incomes.data ?? []) as LedgerIncome[]);
        this.snapshots.set((snapshots.data ?? []) as LedgerSnapshot[]);
        this.loaded.set(true);
        this.loading.set(false);
      });
    } catch (error: unknown) {
      this.notification.handleError('Fetch Ledger Failed', error);
      this.zone.run(() => this.loading.set(false));
    }
  }

  async saveEntry(
    entry: LedgerEntrySavePayload,
    sources: LedgerSourceSavePayload[],
    incomes: LedgerIncomeSavePayload[],
  ): Promise<string | null> {
    this.loading.set(true);
    try {
      const { data, error } = await this.supabase.rpc('tyapp_ledger_entry_save', {
        p_entry: entry,
        p_sources: sources,
        p_incomes: incomes,
      });
      if (error) throw error;

      await this.fetchAll(true);
      this.zone.run(() => this.notification.showSuccess('已儲存'));
      return data as string;
    } catch (error: unknown) {
      this.notification.handleError('Save Ledger Entry Failed', error);
      this.zone.run(() => this.loading.set(false));
      return null;
    }
  }

  async deleteEntry(id: string): Promise<boolean> {
    this.loading.set(true);
    try {
      const { error } = await this.supabase.rpc(
        'tyapp_ledger_entry_soft_delete_single_record',
        { record_id: id },
      );
      if (error) throw error;

      await this.fetchAll(true);
      this.zone.run(() => this.notification.showSuccess('已刪除'));
      return true;
    } catch (error: unknown) {
      this.notification.handleError('Delete Ledger Entry Failed', error);
      this.zone.run(() => this.loading.set(false));
      return false;
    }
  }

  async publishSnapshot(payload: LedgerSnapshotPayload, userId: string): Promise<LedgerSnapshot | null> {
    this.loading.set(true);
    try {
      const { data, error } = await this.supabase
        .from('tyapp_ledger_snapshot')
        .insert({ user_id: userId, published_at: payload.publishedAt, payload })
        .select('tb_tyapp_ldg_snp_id, published_at, payload, remarks')
        .single();
      if (error) throw error;

      return this.zone.run(() => {
        const saved = data as LedgerSnapshot;
        this.snapshots.update((list) => [saved, ...list]);
        this.loading.set(false);
        this.notification.showSuccess('已發佈快照');
        return saved;
      });
    } catch (error: unknown) {
      this.notification.handleError('Publish Snapshot Failed', error);
      this.zone.run(() => this.loading.set(false));
      return null;
    }
  }

  async deleteSnapshot(id: string): Promise<boolean> {
    this.loading.set(true);
    try {
      const { error } = await this.supabase.rpc(
        'tyapp_ledger_snapshot_soft_delete_single_record',
        { record_id: id },
      );
      if (error) throw error;

      return this.zone.run(() => {
        this.snapshots.update((list) => list.filter((s) => s.tb_tyapp_ldg_snp_id !== id));
        this.loading.set(false);
        this.notification.showSuccess('已刪除快照');
        return true;
      });
    } catch (error: unknown) {
      this.notification.handleError('Delete Snapshot Failed', error);
      this.zone.run(() => this.loading.set(false));
      return false;
    }
  }
}
