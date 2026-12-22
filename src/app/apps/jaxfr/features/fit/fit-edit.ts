import { CommonModule } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import {
  ConfirmDialogTone,
  openConfirmDialog,
} from '../../../../core/components/confirm-dialog/confirm-dialog';
import {
  Component,
  DoCheck,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';

import {
  HeaderAction,
  HeaderService,
} from '../../../../core/services/header.service';

import {
  parseLocalDate,
  formatDate,
} from '../../../../core/utils/date-time.util';
import { FitService } from './fit.service';
import {
  FitEditEntryInput,
  FitEditSessionInput,
  FitEditSetInput,
  FitEntryType,
  FitSessionDetail,
} from './fit.model';
import { RecordStatus } from '../../../../core/models/status.enum';

type FitEditVm = Omit<FitEditSessionInput, 'session_date'> & {
  session_date: Date | string;
};

@Component({
  selector: 'app-fit-edit',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatDatepickerModule,
    MatSlideToggleModule,
    MatAutocompleteModule,
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
  ],
  providers: [provideNativeDateAdapter()],
  templateUrl: './fit-edit.html',
  styleUrl: './fit-edit.scss',
})
export class FitEdit implements OnInit, OnDestroy, DoCheck {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private dialog = inject(MatDialog);
  private headerService = inject(HeaderService);

  public fitService = inject(FitService);

  readonly RecordStatus = RecordStatus;

  item = signal<FitEditVm | null>(null);
  currentId: string | null = null;
  isPattern = signal(false);
  returnUrl = '/fit/list';

  originalDataStr = signal<string>('');
  isDirty = signal(false);
  isSaveDisabled = signal(true);

  exerciseNameSuggestions = signal<Array<{ name: string; type: FitEntryType }>>(
    [],
  );

  private lastCheckedItem: FitEditVm | null = null;
  private lastCheckedOriginal = '';
  private lastCheckedLoading = false;
  private lastSuggestionsRef: Array<{ name: string; type: FitEntryType }> | null =
    null;
  private filteredExercisesCache = new Map<string, string[]>();

  entryTypeOptions: { value: FitEntryType; label: string }[] = [
    { value: 'strength', label: '重量訓練' },
    { value: 'cardio', label: '有氧運動' },
    { value: 'mobility', label: '伸展活動' },
    { value: 'bodyweight', label: '自體重' },
  ];

  sideCodeOptions = [
    { value: 'left', label: '左側' },
    { value: 'right', label: '右側' },
    { value: 'both', label: '雙側' },
  ];

  syncStatus = computed<'loading' | 'up-to-date' | 'unsaved' | 'none'>(() => {
    if (this.fitService.loading()) return 'loading';
    if (this.isDirty()) return 'unsaved';
    if (this.currentId) return 'up-to-date';
    return 'none';
  });

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent) {
    if (this.isDirty()) {
      event.preventDefault();
      return false;
    }
    return true;
  }

  ngDoCheck() {
    const current = this.item();
    const original = this.originalDataStr();
    const loading = this.fitService.loading();

    if (!current || !original) return;

    if (
      current === this.lastCheckedItem &&
      original === this.lastCheckedOriginal &&
      loading === this.lastCheckedLoading
    ) {
      return;
    }

    this.lastCheckedItem = current;
    this.lastCheckedOriginal = original;
    this.lastCheckedLoading = loading;

    const normalizedCurrentStr = JSON.stringify(this.normalizePayload(current));
    const currentlyDirty = normalizedCurrentStr !== original;

    if (this.isDirty() !== currentlyDirty) {
      this.isDirty.set(currentlyDirty);
    }

    const disabled =
      loading ||
      (!!this.currentId && !currentlyDirty) ||
      !current.session_date ||
      (this.isPattern() && !current.session_title?.trim()) ||
      !(current.entries || []).length ||
      !this.hasValidEntries(current);

    if (this.isSaveDisabled() !== disabled) {
      this.isSaveDisabled.set(disabled);
    }
  }

  async ngOnInit() {
    this.isPattern.set(this.route.snapshot.data['isPattern'] === true);
    this.currentId = this.route.snapshot.paramMap.get('id');
    this.returnUrl =
      this.route.snapshot.queryParamMap.get('returnUrl') ||
      (this.isPattern() ? '/fit/patterns' : '/fit/list');

    const actions: HeaderAction[] = [
      {
        label: '展開全部',
        icon: 'unfold_more',
        type: 'secondary',
        onClick: () => this.expandAll(),
      },
      {
        label: '新增項目',
        icon: 'add',
        type: 'secondary',
        onClick: () => this.addEntry('strength'),
      },
    ];

    if (this.currentId) {
      actions.push({
        label: 'Delete',
        icon: 'delete_outline',
        type: 'secondary',
        onClick: () => this.onDelete(),
      });
    }

    if (this.isPattern() && this.currentId) {
      actions.push({
        label: '套用今日',
        icon: 'play_arrow',
        type: 'secondary',
        disabled: this.fitService.loading,
        onClick: () => this.onApplyToday(),
      });
    }

    actions.push({
      label: this.currentId
        ? 'Save Changes'
        : this.isPattern()
          ? 'Create Pattern'
          : 'Create Session',
      icon: 'check',
      type: 'primary',
      disabled: this.isSaveDisabled,
      onClick: () => this.onSave(),
    });

    this.headerService.setConfig({
      backLink: this.returnUrl,
      syncStatus: this.syncStatus,
      actions,
    });

    const suggestionsPromise = this.fitService.fetchUniqueExerciseNames();

    if (this.currentId) {
      const detail = await this.fitService.fetchSessionDetail(this.currentId);

      if (!detail) {
        this.router.navigateByUrl(this.returnUrl);
        return;
      }

      if (detail.session.is_pattern && !this.isPattern()) {
        this.router.navigate(['/fit/patterns/edit', this.currentId], {
          replaceUrl: true,
        });
        return;
      }

      if (!detail.session.is_pattern && this.isPattern()) {
        this.router.navigate(['/fit/edit', this.currentId], {
          replaceUrl: true,
        });
        return;
      }

      const vm = this.mapDetailToVm(detail);
      this.item.set(vm);
      this.originalDataStr.set(JSON.stringify(this.normalizePayload(vm)));
    } else {
      const newItem = this.createNewItem();
      this.item.set(newItem);
      this.originalDataStr.set(JSON.stringify(this.normalizePayload(newItem)));
    }

    this.exerciseNameSuggestions.set(await suggestionsPromise);
  }

  ngOnDestroy() {
    this.headerService.clear();
  }

  canDeactivate() {
    return !this.isDirty();
  }

  getFilteredExercises(currentName: string | null | undefined): string[] {
    const allObjects = this.exerciseNameSuggestions();
    if (allObjects !== this.lastSuggestionsRef) {
      this.lastSuggestionsRef = allObjects;
      this.filteredExercisesCache.clear();
    }

    const search = (currentName || '').toLowerCase().trim();
    const cached = this.filteredExercisesCache.get(search);
    if (cached) return cached;

    const allNames = allObjects.map((o) => o.name);
    const result = search
      ? allNames.filter((name) => name.toLowerCase().includes(search))
      : allNames;

    this.filteredExercisesCache.set(search, result);
    return result;
  }

  onExerciseNameChange(entryIndex: number, name: string) {
    this.updateEntryField(entryIndex, 'exercise_name', name);

    if (!name) return;

    const matched = this.exerciseNameSuggestions().find(
      (o) => o.name.toLowerCase() === name.toLowerCase().trim(),
    );

    if (matched && matched.type) {
      this.onEntryTypeChange(entryIndex, matched.type);
    }
  }

  expandAll() {
    this.item.update((current) => {
      if (!current) return current;
      return {
        ...current,
        entries: (current.entries || []).map((entry) => ({
          ...entry,
          isExpanded: true,
          showAdvanced: true,
        })),
      };
    });
  }

  formatSecToMmSs(sec: number | null | undefined): string {
    if (sec === null || sec === undefined || Number.isNaN(sec)) return '';
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  updateSetDuration(entryIndex: number, setIndex: number, value: string) {
    if (!value?.trim()) {
      this.updateSetField(entryIndex, setIndex, 'duration_sec', null);
      return;
    }

    let totalSec = 0;
    if (value.includes(':')) {
      const parts = value.split(':');
      const mins = parseInt(parts[0], 10) || 0;
      const secs = parseInt(parts[1], 10) || 0;
      totalSec = mins * 60 + secs;
    } else {
      const mins = parseInt(value, 10) || 0;
      totalSec = mins * 60;
    }

    this.updateSetField(entryIndex, setIndex, 'duration_sec', totalSec);
  }

  addEntry(type: FitEntryType = 'strength') {
    this.item.update((current) => {
      if (!current) return current;

      const nextEntries: FitEditEntryInput[] = (current.entries || []).map(
        (entry) => ({
          ...entry,
          isExpanded: false,
        }),
      );

      nextEntries.push(this.createNewEntry(type, nextEntries.length + 1));

      return {
        ...current,
        entries: nextEntries,
      };
    });
  }

  removeEntry(index: number) {
    this.item.update((current) => {
      if (!current) return current;

      const nextEntries = [...(current.entries || [])];
      nextEntries.splice(index, 1);

      return {
        ...current,
        entries: nextEntries.map((entry, i) => ({
          ...entry,
          sort_order: i + 1,
          sets: (entry.sets || []).map((set, setIndex) => ({
            ...set,
            set_no: setIndex + 1,
          })),
        })),
      };
    });
  }

  moveEntry(index: number, direction: -1 | 1) {
    this.item.update((current) => {
      if (!current) return current;

      const nextEntries = [...(current.entries || [])];
      const swapIndex = index + direction;
      if (index < 0 || swapIndex < 0 || swapIndex >= nextEntries.length) {
        return current;
      }

      const temp = nextEntries[index];
      nextEntries[index] = nextEntries[swapIndex];
      nextEntries[swapIndex] = temp;

      return {
        ...current,
        entries: this.reindexEntries(nextEntries),
      };
    });
  }

  onEntryDrop(event: CdkDragDrop<FitEditEntryInput[]>) {
    if (event.previousIndex === event.currentIndex) return;

    this.item.update((current) => {
      if (!current) return current;

      const nextEntries = [...(current.entries || [])];
      moveItemInArray(nextEntries, event.previousIndex, event.currentIndex);

      return {
        ...current,
        entries: this.reindexEntries(nextEntries),
      };
    });
  }

  private reindexEntries(entries: FitEditEntryInput[]): FitEditEntryInput[] {
    return entries.map((entry, i) => ({
      ...entry,
      sort_order: i + 1,
    }));
  }

  addSet(entryIndex: number) {
    this.item.update((current) => {
      if (!current) return current;

      const nextEntries = [...(current.entries || [])];
      const target = nextEntries[entryIndex];
      if (!target) return current;

      const nextSets = [...(target.sets || [])];
      const lastSet =
        nextSets.length > 0 ? nextSets[nextSets.length - 1] : null;

      const newSet: FitEditSetInput = lastSet
        ? {
            ...structuredClone(lastSet),
            id: null,
            set_no: nextSets.length + 1,
            remarks: '',
          }
        : this.createNewSet(nextSets.length + 1);

      nextSets.push(newSet);

      nextEntries[entryIndex] = {
        ...target,
        sets: nextSets,
      };

      return {
        ...current,
        entries: nextEntries,
      };
    });
  }

  removeSet(entryIndex: number, setIndex: number) {
    this.item.update((current) => {
      if (!current) return current;

      const nextEntries = [...(current.entries || [])];
      const target = nextEntries[entryIndex];
      if (!target) return current;

      const nextSets = [...(target.sets || [])];
      nextSets.splice(setIndex, 1);

      nextEntries[entryIndex] = {
        ...target,
        sets: nextSets.map((set, i) => ({
          ...set,
          set_no: i + 1,
        })),
      };

      return {
        ...current,
        entries: nextEntries,
      };
    });
  }

  duplicateFirstSet(entryIndex: number, count: number) {
    if (count <= 1) return;

    this.item.update((current) => {
      if (!current) return current;

      const nextEntries = [...(current.entries || [])];
      const target = nextEntries[entryIndex];
      if (!target) return current;

      const firstSet = target.sets?.[0];
      if (!firstSet) return current;

      const nextSets: FitEditSetInput[] = Array.from(
        { length: count },
        (_, i) => ({
          ...structuredClone(firstSet),
          id: null,
          set_no: i + 1,
        }),
      );

      nextEntries[entryIndex] = {
        ...target,
        sets: nextSets,
      };

      return {
        ...current,
        entries: nextEntries,
      };
    });
  }

  updateSessionField<K extends keyof FitEditVm>(field: K, value: FitEditVm[K]) {
    this.item.update((current) => {
      if (!current) return current;
      return {
        ...current,
        [field]: value,
      };
    });
  }

  onEntryTypeChange(entryIndex: number, type: FitEntryType) {
    this.item.update((current) => {
      if (!current) return current;

      const nextEntries = [...(current.entries || [])];
      const target = nextEntries[entryIndex];
      if (!target) return current;

      nextEntries[entryIndex] = {
        ...target,
        entry_type: type,
      };

      return {
        ...current,
        entries: nextEntries,
      };
    });
  }

  updateEntryField(
    entryIndex: number,
    field: keyof FitEditEntryInput,
    value: string | number | boolean | null,
  ) {
    this.item.update((current) => {
      if (!current) return current;

      const nextEntries = [...(current.entries || [])];
      const target = nextEntries[entryIndex];
      if (!target) return current;

      nextEntries[entryIndex] = {
        ...target,
        [field]: value,
      };

      return {
        ...current,
        entries: nextEntries,
      };
    });
  }

  updateSetField(
    entryIndex: number,
    setIndex: number,
    field: keyof FitEditSetInput,
    value: string | number | null,
  ) {
    this.item.update((current) => {
      if (!current) return current;

      const nextEntries = [...(current.entries || [])];
      const targetEntry = nextEntries[entryIndex];
      if (!targetEntry) return current;

      const nextSets = [...(targetEntry.sets || [])];
      const targetSet = nextSets[setIndex];
      if (!targetSet) return current;

      nextSets[setIndex] = {
        ...targetSet,
        [field]: value,
      };

      nextEntries[entryIndex] = {
        ...targetEntry,
        sets: nextSets,
      };

      return {
        ...current,
        entries: nextEntries,
      };
    });
  }

  async onSave() {
    const current = this.item();
    if (!current || this.isSaveDisabled()) return;

    const payload = this.normalizePayload(current);
    const success = await this.fitService.saveSession(payload);

    if (success) {
      this.originalDataStr.set(JSON.stringify(payload));
      this.isDirty.set(false);
      this.router.navigateByUrl(this.returnUrl);
    }
  }

  async onDelete() {
    if (!this.currentId) return;

    const confirmMessage = this.isPattern()
      ? '確定要刪除這份課表？不會刪除已套用過的當日紀錄。'
      : 'Are you sure you want to delete this fit session?';

    if (
      await openConfirmDialog(this.dialog, {
        message: confirmMessage,
        tone: ConfirmDialogTone.Delete,
      })
    ) {
      const success = await this.fitService.deleteSession(this.currentId);
      if (success) {
        this.isDirty.set(false);
        this.router.navigateByUrl(this.returnUrl);
      }
    }
  }

  async onApplyToday() {
    if (!this.currentId || !this.isPattern()) return;

    if (this.isDirty()) {
      await openConfirmDialog(this.dialog, {
        message: '課表有未儲存的變更，請先儲存再套用。',
        tone: ConfirmDialogTone.Confirm,
      });
      return;
    }

    const newId = await this.fitService.applyPatternToToday(this.currentId);
    if (newId) {
      this.router.navigate(['/fit/edit', newId], {
        queryParams: { returnUrl: '/fit/list' },
      });
    }
  }

  private createNewItem(): FitEditVm {
    return {
      id: null,
      session_date: new Date(),
      session_title: '',
      location: '',
      remarks: '',
      is_pattern: this.isPattern(),
      status: RecordStatus.Active,
      entries: [this.createNewEntry('strength', 1)],
    };
  }

  private createNewEntry(
    type: FitEntryType,
    sortOrder: number,
  ): FitEditEntryInput {
    return {
      id: null,
      sort_order: sortOrder,
      entry_type: type,
      exercise_name: '',
      source_url: '',
      remarks: '',
      status: RecordStatus.Active,
      showAdvanced: false,
      isExpanded: true,
      sets: [this.createNewSet(1)],
    };
  }

  private createNewSet(setNo: number): FitEditSetInput {
    return {
      id: null,
      set_no: setNo,
      weight_value: null,
      weight_unit: null,
      reps_value: null,
      duration_sec: null,
      calories_value: null,
      distance_value: null,
      distance_unit: null,
      incline_value: null,
      level_text: '',
      side_code: null,
      remarks: '',
      status: RecordStatus.Active,
    };
  }

  private mapDetailToVm(detail: FitSessionDetail): FitEditVm {
    return {
      id: detail.session.tb_tyapp_fit_ssn_id,
      session_date: detail.session.session_date
        ? parseLocalDate(detail.session.session_date) || new Date()
        : new Date(),
      session_title: detail.session.session_title || '',
      location: detail.session.location || '',
      remarks: detail.session.remarks || '',
      is_pattern: detail.session.is_pattern ?? this.isPattern(),
      status: detail.session.status ?? RecordStatus.Active,
      entries: (detail.entries || []).map((entry, entryIndex) => ({
        id: entry.tb_tyapp_fit_ntry_id,
        sort_order: entry.sort_order ?? entryIndex + 1,
        entry_type: entry.entry_type,
        exercise_name: entry.exercise_name || '',
        source_url: entry.source_url || '',
        remarks: entry.remarks || '',
        status: entry.status ?? RecordStatus.Active,
        sets: (entry.sets || []).map((set, setIndex) => ({
          id: set.tb_tyapp_fit_set_id,
          set_no: set.set_no ?? setIndex + 1,
          weight_value: set.weight_value ?? null,
          weight_unit: set.weight_unit || null,
          reps_value: set.reps_value ?? null,
          duration_sec: set.duration_sec ?? null,
          calories_value: set.calories_value ?? null,
          distance_value: set.distance_value ?? null,
          distance_unit: set.distance_unit || null,
          incline_value: set.incline_value ?? null,
          level_text: set.level_text || '',
          side_code: set.side_code || null,
          remarks: set.remarks || '',
          status: set.status ?? RecordStatus.Active,
        })),
      })),
    };
  }

  private normalizePayload(current: FitEditVm): FitEditSessionInput {
    let dateStr = '';
    if (current.session_date instanceof Date) {
      dateStr = formatDate(current.session_date);
    } else {
      dateStr = current.session_date || '';
    }

    return {
      id: current.id ?? null,
      session_date: dateStr,
      session_title: this.normalizeText(current.session_title),
      location: this.normalizeText(current.location),
      remarks: this.normalizeText(current.remarks),
      is_pattern: this.isPattern(),
      status: current.status ?? RecordStatus.Active,
      entries: (current.entries || []).map((entry, entryIndex) => ({
        id: entry.id ?? null,
        sort_order: entryIndex + 1,
        entry_type: entry.entry_type,
        exercise_name: this.normalizeText(entry.exercise_name) || '',
        source_url: this.normalizeText(entry.source_url),
        remarks: this.normalizeText(entry.remarks),
        status: entry.status ?? RecordStatus.Active,
        sets: (entry.sets || []).map((set, setIndex) => ({
          id: set.id ?? null,
          set_no: setIndex + 1,
          weight_value: this.normalizeNumber(set.weight_value),
          weight_unit: this.normalizeText(set.weight_unit),
          reps_value: this.normalizeInteger(set.reps_value),
          duration_sec: this.normalizeInteger(set.duration_sec),
          calories_value: this.normalizeNumber(set.calories_value),
          distance_value: this.normalizeNumber(set.distance_value),
          distance_unit: this.normalizeText(set.distance_unit),
          incline_value: this.normalizeNumber(set.incline_value),
          level_text: this.normalizeText(set.level_text),
          side_code: set.side_code ?? null,
          remarks: this.normalizeText(set.remarks),
          status: set.status ?? RecordStatus.Active,
        })),
      })),
    };
  }

  private hasValidEntries(current: FitEditVm): boolean {
    return (current.entries || []).every(
      (entry) =>
        !!entry.entry_type &&
        !!entry.exercise_name?.trim() &&
        !!entry.sets?.length,
    );
  }

  private normalizeText(value: unknown): string | null {
    if (value === null || value === undefined) return null;
    const text = String(value).trim();
    return text ? text : null;
  }

  private normalizeNumber(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const num = Number(value);
    return Number.isNaN(num) ? null : num;
  }

  private normalizeInteger(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const num = Number(value);
    return Number.isNaN(num) ? null : Math.trunc(num);
  }

  getEntryTypeLabel(type: string | null | undefined): string {
    const found = this.entryTypeOptions.find((o) => o.value === type);
    return found ? found.label : '未分類';
  }
}
