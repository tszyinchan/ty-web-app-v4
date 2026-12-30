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
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';

import { RecordStatus } from '../../../../core/models/status.enum';
import { AuthService } from '../../../../core/services/auth.service';
import {
  HeaderAction,
  HeaderService,
} from '../../../../core/services/header.service';
import { DisplayNamePipe } from '../../../../core/pipes/display-name.pipe';
import { UserService } from '../user/user.service';
import { formatDate } from '../../../../core/utils/date-time.util';
import {
  YYEMS_EATEN_OTHER,
  YYEMS_MEALS,
  YyemsBuyEmbed,
  YyemsEat,
  YyemsMeal,
} from './yyems.model';
import { YyemsService } from './yyems.service';
import {
  buySummaryLabel,
  eatenByKey,
  itemLabel,
  parseEatenByKey,
  remainingOf,
} from './yyems.util';

interface EatForm {
  tb_tyapp_yhet_id?: string;
  buy_id: string;
  home_amount: number | null;
  meal: YyemsMeal;
  eaten_by_key: string;
  eat_date: string;
  description: string;
}

@Component({
  selector: 'app-yyems-eat-edit',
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
    DisplayNamePipe,
  ],
  templateUrl: './yyems-eat-edit.html',
  styleUrl: './yyems-eat-edit.scss',
})
export class YyemsEatEdit implements OnInit, OnDestroy, DoCheck {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private dialog = inject(MatDialog);
  private header = inject(HeaderService);
  private auth = inject(AuthService);
  readonly yyems = inject(YyemsService);
  readonly users = inject(UserService);

  readonly meals = YYEMS_MEALS;
  readonly YYEMS_EATEN_OTHER = YYEMS_EATEN_OTHER;
  readonly itemLabel = itemLabel;
  readonly buySummaryLabel = buySummaryLabel;

  currentId: string | null = null;
  item = signal<EatForm | null>(null);
  buyLabel = signal('Select a buy');
  buyOptions = signal<YyemsBuyEmbed[]>([]);
  buyFilter = signal('');
  remaining = signal(0);
  showBuyPicker = signal(false);
  originalDataStr = signal('');
  isDirty = signal(false);
  isSaveDisabled = signal(true);
  returnUrl = '/yyems/fridge';

  filteredBuys = computed(() => {
    const q = this.buyFilter().toLowerCase().trim();
    const selectedId = this.item()?.buy_id ?? '';
    const rows = this.buyOptions();
    const matches = q
      ? rows.filter((b) => buySummaryLabel(b).toLowerCase().includes(q)).slice(0, 80)
      : rows.slice(0, 80);
    if (selectedId && !matches.some((b) => b.tb_tyapp_yhby_id === selectedId)) {
      const selected = rows.find((b) => b.tb_tyapp_yhby_id === selectedId);
      if (selected) return [selected, ...matches];
    }
    return matches;
  });

  householdUsers = computed(() =>
    this.users.users().filter((u) => !!u.appsheet_525_user_id),
  );

  syncStatus = computed<'loading' | 'up-to-date' | 'unsaved' | 'none'>(() => {
    if (this.yyems.busy()) return 'loading';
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
    if (!current || !original) return;
    const currentlyDirty = JSON.stringify(current) !== original;
    if (this.isDirty() !== currentlyDirty) this.isDirty.set(currentlyDirty);
    const amt = Number(current.home_amount);
    const disabled =
      this.yyems.busy() ||
      (!!this.currentId && !currentlyDirty) ||
      !current.buy_id ||
      !current.eat_date ||
      !current.meal ||
      !amt ||
      amt <= 0 ||
      amt > this.remaining() + 0.0001;
    if (this.isSaveDisabled() !== disabled) this.isSaveDisabled.set(disabled);
  }

  async ngOnInit() {
    this.currentId = this.route.snapshot.paramMap.get('id');
    const qBuy = this.route.snapshot.queryParamMap.get('buyId');
    const qMeal = this.route.snapshot.queryParamMap.get('meal') as YyemsMeal | null;
    const qDate = this.route.snapshot.queryParamMap.get('date');
    const from = this.route.snapshot.queryParamMap.get('from');
    this.returnUrl =
      from === 'list'
        ? '/yyems/eats/list'
        : qDate
          ? `/yyems/home?date=${qDate}`
          : '/yyems/fridge';

    await this.users.fetchAllUsers();

    if (this.currentId) {
      const eat = await this.yyems.fetchEatById(this.currentId);
      if (!eat) {
        void this.router.navigateByUrl(this.returnUrl);
        return;
      }
      this.buyLabel.set(itemLabel(eat.buy?.price?.item));
      const amounts = await this.yyems.fetchEatAmountsForBuy(eat.buy_id);
      const buyAmt = Number(eat.buy?.home_amount ?? 0);
      this.remaining.set(remainingOf(buyAmt, amounts, eat.tb_tyapp_yhet_id));
      this.item.set({
        tb_tyapp_yhet_id: eat.tb_tyapp_yhet_id,
        buy_id: eat.buy_id,
        home_amount: eat.home_amount,
        meal: eat.meal,
        eaten_by_key: eatenByKey(eat.eaten_by_user_id, eat.eaten_by_other),
        eat_date: eat.eat_date,
        description: eat.description || '',
      });
    } else if (qBuy) {
      const buy = await this.yyems.fetchBuyById(qBuy);
      if (!buy) {
        void this.router.navigateByUrl(this.returnUrl);
        return;
      }
      this.buyLabel.set(itemLabel(buy.price?.item));
      const amounts = await this.yyems.fetchEatAmountsForBuy(qBuy);
      this.remaining.set(remainingOf(Number(buy.home_amount), amounts));
      const me = this.auth.userProfile()?.user_id || YYEMS_EATEN_OTHER.Shared;
      this.item.set({
        buy_id: qBuy,
        home_amount: this.remaining(),
        meal: qMeal && this.meals.includes(qMeal) ? qMeal : '5晚',
        eaten_by_key: me,
        eat_date: qDate || formatDate(new Date()),
        description: '',
      });
    } else {
      this.showBuyPicker.set(true);
      this.buyOptions.set(await this.yyems.fetchRecentBuys(200));
      const me = this.auth.userProfile()?.user_id || YYEMS_EATEN_OTHER.Shared;
      this.item.set({
        buy_id: '',
        home_amount: null,
        meal: qMeal && this.meals.includes(qMeal) ? qMeal : '5晚',
        eaten_by_key: me,
        eat_date: qDate || formatDate(new Date()),
        description: '',
      });
    }
    this.originalDataStr.set(JSON.stringify(this.item()));

    const actions: HeaderAction[] = [];
    if (this.currentId) {
      actions.push({
        label: 'Delete',
        icon: 'delete_outline',
        type: 'secondary',
        onClick: () => void this.onDelete(),
      });
    }
    actions.push({
      label: this.currentId ? 'Save Changes' : 'Record Eat',
      icon: 'check',
      type: 'primary',
      disabled: this.isSaveDisabled,
      onClick: () => void this.onSave(),
    });
    this.header.setConfig({
      backLink: this.returnUrl,
      title: this.currentId ? 'Edit eat' : 'Eat',
      syncStatus: this.syncStatus,
      actions,
    });
  }

  async onBuyChange(buyId: string) {
    const form = this.item();
    if (!form) return;
    form.buy_id = buyId;
    if (!buyId) {
      this.buyLabel.set('Select a buy');
      this.remaining.set(0);
      form.home_amount = null;
      return;
    }
    const buy =
      this.buyOptions().find((b) => b.tb_tyapp_yhby_id === buyId) ??
      (await this.yyems.fetchBuyById(buyId));
    if (!buy) return;
    this.buyLabel.set(itemLabel(buy.price?.item));
    const amounts = await this.yyems.fetchEatAmountsForBuy(buyId);
    const rem = remainingOf(Number(buy.home_amount), amounts);
    this.remaining.set(rem);
    form.home_amount = rem > 0 ? rem : null;
  }

  async onSave() {
    const form = this.item();
    const userId = this.auth.userProfile()?.user_id;
    if (!form || !form.buy_id || form.home_amount === null) return;
    if (!this.currentId && !userId) return;
    const who = parseEatenByKey(form.eaten_by_key);
    const payload: Partial<YyemsEat> = {
      tb_tyapp_yhet_id: form.tb_tyapp_yhet_id,
      buy_id: form.buy_id,
      home_amount: Number(form.home_amount),
      meal: form.meal,
      eaten_by_user_id: who.eaten_by_user_id,
      eaten_by_other: who.eaten_by_other,
      eat_date: form.eat_date,
      description: form.description.trim() || null,
      status: RecordStatus.Active,
    };
    if (!this.currentId && userId) {
      payload.created_by = userId;
      payload.added_at = new Date().toISOString();
    }
    const saved = await this.yyems.saveEat(payload);
    if (!saved) return;
    this.originalDataStr.set(JSON.stringify(this.item()));
    this.isDirty.set(false);
    void this.router.navigateByUrl(this.returnUrl);
  }

  async onDelete() {
    if (!this.currentId) return;
    const confirmed = await openConfirmDialog(this.dialog, {
      message: 'Soft-delete this eat record?',
      tone: ConfirmDialogTone.Delete,
    });
    if (!confirmed) return;
    const ok = await this.yyems.deleteEat(this.currentId);
    if (ok) void this.router.navigateByUrl(this.returnUrl);
  }

  ngOnDestroy() {
    this.header.clear();
  }
}
