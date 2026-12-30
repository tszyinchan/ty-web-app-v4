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
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';

import { RecordStatus } from '../../../../core/models/status.enum';
import { AuthService } from '../../../../core/services/auth.service';
import {
  HeaderAction,
  HeaderService,
} from '../../../../core/services/header.service';
import {
  YyemsBillSummary,
  YyemsBuy,
  YyemsPrice,
  YyemsPriceWithVendor,
} from './yyems.model';
import { YyemsService } from './yyems.service';
import { billSummaryLabel, itemLabel, priceSummaryLabel } from './yyems.util';

interface BuyForm {
  tb_tyapp_yhby_id?: string;
  item_id: string;
  price_id: string;
  bill_id: string;
  paid: number | null;
  home_amount: number | null;
  home_unit: string;
  marked_amount_count: number | null;
  expiry_date: string;
  remarks: string;
  paid_adjust_note: string;
  paid_adjust_reason: string;
  eat_priority: number;
  use_new_price: boolean;
  packed_price: number | null;
  packed_amount: number | null;
  packed_unit: string;
  barcode: string;
  vendor_id: string;
  currency: string;
}

function toNullableNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isNaN(n) ? null : n;
}

@Component({
  selector: 'app-yyems-buy-edit',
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
    MatRadioModule,
  ],
  templateUrl: './yyems-buy-edit.html',
})
export class YyemsBuyEdit implements OnInit, OnDestroy, DoCheck {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private dialog = inject(MatDialog);
  private header = inject(HeaderService);
  private auth = inject(AuthService);
  readonly yyems = inject(YyemsService);

  readonly itemLabel = itemLabel;
  readonly billSummaryLabel = billSummaryLabel;

  currentId: string | null = null;
  item = signal<BuyForm | null>(null);
  prices = signal<YyemsPriceWithVendor[]>([]);
  billOptions = signal<YyemsBillSummary[]>([]);
  itemFilter = signal('');
  originalDataStr = signal('');
  isDirty = signal(false);
  isSaveDisabled = signal(true);
  returnUrl = '/yyems/fridge';

  filteredItems = computed(() => {
    const q = this.itemFilter().toLowerCase().trim();
    const selectedId = this.item()?.item_id ?? '';
    const items = this.yyems.items();
    const matches = q
      ? items.filter((it) => itemLabel(it).toLowerCase().includes(q)).slice(0, 80)
      : items.slice(0, 80);
    if (selectedId && !matches.some((it) => it.tb_tyapp_yhit_id === selectedId)) {
      const selected = items.find((it) => it.tb_tyapp_yhit_id === selectedId);
      if (selected) return [selected, ...matches];
    }
    return matches;
  });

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
    const hasPrice = current.use_new_price
      ? toNullableNumber(current.packed_price) !== null
      : !!current.price_id;
    const disabled =
      this.yyems.busy() ||
      (!!this.currentId && !currentlyDirty) ||
      !current.item_id ||
      !hasPrice ||
      toNullableNumber(current.home_amount) === null;
    if (this.isSaveDisabled() !== disabled) this.isSaveDisabled.set(disabled);
  }

  async ngOnInit() {
    this.currentId = this.route.snapshot.paramMap.get('id');
    const billId = this.route.snapshot.queryParamMap.get('billId');
    const from = this.route.snapshot.queryParamMap.get('from');
    this.returnUrl =
      from === 'list'
        ? '/yyems/buys/list'
        : billId
          ? `/yyems/bills/edit/${billId}`
          : '/yyems/fridge';

    await this.yyems.fetchDicts();
    const recentBills = await this.yyems.fetchRecentBills(200);
    let linkedBillId = billId || '';

    if (this.currentId) {
      const buy = await this.yyems.fetchBuyById(this.currentId);
      if (!buy) {
        void this.router.navigateByUrl(this.returnUrl);
        return;
      }
      const itemId = buy.price?.item_id || '';
      linkedBillId = buy.bill_id || billId || '';
      this.item.set({
        tb_tyapp_yhby_id: buy.tb_tyapp_yhby_id,
        item_id: itemId,
        price_id: buy.price_id,
        bill_id: linkedBillId,
        paid: buy.paid,
        home_amount: buy.home_amount,
        home_unit: buy.home_unit || '',
        marked_amount_count: buy.marked_amount_count,
        expiry_date: buy.expiry_date || '',
        remarks: buy.remarks || '',
        paid_adjust_note: buy.paid_adjust_note || '',
        paid_adjust_reason: buy.paid_adjust_reason || '',
        eat_priority: buy.eat_priority,
        use_new_price: false,
        packed_price: null,
        packed_amount: null,
        packed_unit: buy.home_unit || '',
        barcode: '',
        vendor_id: buy.price?.vendor_id || '',
        currency: buy.price?.currency || 'CAD',
      });
      if (itemId) this.prices.set(await this.yyems.fetchPricesForItem(itemId));
      if (from !== 'list' && buy.bill_id) {
        this.returnUrl = `/yyems/bills/edit/${buy.bill_id}`;
      }
    } else {
      this.item.set({
        item_id: '',
        price_id: '',
        bill_id: linkedBillId,
        paid: null,
        home_amount: null,
        home_unit: '',
        marked_amount_count: null,
        expiry_date: '',
        remarks: '',
        paid_adjust_note: '',
        paid_adjust_reason: '',
        eat_priority: 50,
        use_new_price: false,
        packed_price: null,
        packed_amount: null,
        packed_unit: '',
        barcode: '',
        vendor_id: '',
        currency: 'CAD',
      });
    }

    if (
      linkedBillId &&
      !recentBills.some((b) => b.tb_tyapp_yhbl_id === linkedBillId)
    ) {
      const linked = await this.yyems.fetchBillSummaryById(linkedBillId);
      if (linked) recentBills.unshift(linked);
    }
    this.billOptions.set(recentBills);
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
      label: this.currentId ? 'Save Changes' : 'Create Buy',
      icon: 'check',
      type: 'primary',
      disabled: this.isSaveDisabled,
      onClick: () => void this.onSave(),
    });
    this.header.setConfig({
      backLink: this.returnUrl,
      title: this.currentId ? 'Edit buy' : 'New buy',
      syncStatus: this.syncStatus,
      actions,
    });
  }

  async onItemChange(itemId: string) {
    const form = this.item();
    if (!form) return;
    form.item_id = itemId;
    form.price_id = '';
    this.prices.set(itemId ? await this.yyems.fetchPricesForItem(itemId) : []);
  }

  priceCaption(p: YyemsPriceWithVendor): string {
    return priceSummaryLabel(p, p.vendor);
  }

  async onSave() {
    const form = this.item();
    const userId = this.auth.userProfile()?.user_id;
    const homeAmount = form ? toNullableNumber(form.home_amount) : null;
    if (!form || homeAmount === null) return;
    if ((!this.currentId || form.use_new_price) && !userId) return;

    let priceId = form.price_id;
    if (form.use_new_price) {
      const pricePayload: Partial<YyemsPrice> = {
        priced_at: new Date().toISOString(),
        vendor_id: form.vendor_id || null,
        item_id: form.item_id,
        currency: form.currency || 'CAD',
        packed_price: toNullableNumber(form.packed_price),
        packed_amount: toNullableNumber(form.packed_amount),
        packed_unit: form.packed_unit.trim() || null,
        barcode: form.barcode.trim() || null,
        created_by: userId,
        status: RecordStatus.Active,
        nutri_is_estimated: false,
      };
      const savedPrice = await this.yyems.savePrice(pricePayload);
      if (!savedPrice) return;
      priceId = savedPrice.tb_tyapp_yhpr_id;
    }
    if (!priceId) return;

    const payload: Partial<YyemsBuy> = {
      tb_tyapp_yhby_id: form.tb_tyapp_yhby_id,
      price_id: priceId,
      bill_id: form.bill_id || null,
      paid: toNullableNumber(form.paid),
      home_amount: homeAmount,
      home_unit: form.home_unit.trim() || null,
      marked_amount_count: toNullableNumber(form.marked_amount_count),
      expiry_date: form.expiry_date || null,
      remarks: form.remarks.trim() || null,
      paid_adjust_note: form.paid_adjust_note.trim() || null,
      paid_adjust_reason: form.paid_adjust_reason.trim() || null,
      eat_priority: toNullableNumber(form.eat_priority) ?? 50,
      status: RecordStatus.Active,
    };
    if (!this.currentId && userId) payload.created_by = userId;
    const saved = await this.yyems.saveBuy(payload);
    if (!saved) return;
    this.originalDataStr.set(JSON.stringify(this.item()));
    this.isDirty.set(false);
    void this.router.navigateByUrl(this.returnUrl);
  }

  async onDelete() {
    if (!this.currentId) return;
    const confirmed = await openConfirmDialog(this.dialog, {
      message: 'Soft-delete this buy? Eat records that point at it will stay.',
      tone: ConfirmDialogTone.Delete,
    });
    if (!confirmed) return;
    const ok = await this.yyems.deleteBuy(this.currentId);
    if (ok) void this.router.navigateByUrl(this.returnUrl);
  }

  ngOnDestroy() {
    this.header.clear();
  }
}
