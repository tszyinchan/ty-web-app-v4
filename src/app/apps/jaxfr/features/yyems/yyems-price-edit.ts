import { CommonModule } from '@angular/common';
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
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';

import {
  ConfirmDialogTone,
  openConfirmDialog,
} from '../../../../core/components/confirm-dialog/confirm-dialog';
import { RecordStatus } from '../../../../core/models/status.enum';
import { AuthService } from '../../../../core/services/auth.service';
import {
  HeaderAction,
  HeaderService,
} from '../../../../core/services/header.service';
import {
  fromDateTimeLocalValue,
  toDateTimeLocalValue,
} from '../../../../core/utils/date-time.util';
import {
  YYEMS_BARCODE_TYPES,
  YyemsBarcodeType,
  YyemsPrice,
} from './yyems.model';
import { YyemsService } from './yyems.service';
import { itemLabel } from './yyems.util';

type TriStateBool = '' | 'true' | 'false';

interface PriceForm {
  tb_tyapp_yhpr_id?: string;
  priced_local: string;
  item_id: string;
  vendor_id: string;
  currency: string;
  product_name: string;
  product_name_zh: string;
  brand: string;
  packed_price: number | null;
  tax_rate: number | null;
  discount_rate: number | null;
  marked_price: number | null;
  marked_amount: number | null;
  marked_unit: string;
  packed_amount: number | null;
  packed_unit: string;
  tag: string;
  is_organic: TriStateBool;
  has_msg: TriStateBool;
  origin: string;
  barcode: string;
  barcode_type: YyemsBarcodeType | '';
  remarks: string;
  nutri_basis_amount: number | null;
  nutri_basis_unit: string;
  protein_g: number | null;
  carb_g: number | null;
  fat_g: number | null;
  calories_kcal: number | null;
  fiber_g: number | null;
  sodium_mg: number | null;
  nutri_is_estimated: boolean;
}

function toTriState(value: boolean | null): TriStateBool {
  if (value === true) return 'true';
  if (value === false) return 'false';
  return '';
}

function fromTriState(value: TriStateBool): boolean | null {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

function toNullableNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isNaN(n) ? null : n;
}

@Component({
  selector: 'app-yyems-price-edit',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
  ],
  templateUrl: './yyems-price-edit.html',
})
export class YyemsPriceEdit implements OnInit, OnDestroy, DoCheck {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private dialog = inject(MatDialog);
  private header = inject(HeaderService);
  private auth = inject(AuthService);
  readonly yyems = inject(YyemsService);

  readonly barcodeTypes = YYEMS_BARCODE_TYPES;
  readonly itemLabel = itemLabel;

  currentId: string | null = null;
  item = signal<PriceForm | null>(null);
  itemFilter = signal('');
  originalDataStr = signal('');
  isDirty = signal(false);
  isSaveDisabled = signal(true);
  returnUrl = '/yyems/prices/list';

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
    const disabled =
      this.yyems.busy() ||
      (!!this.currentId && !currentlyDirty) ||
      !current.item_id ||
      !current.currency ||
      !fromDateTimeLocalValue(current.priced_local);
    if (this.isSaveDisabled() !== disabled) this.isSaveDisabled.set(disabled);
  }

  async ngOnInit() {
    this.currentId = this.route.snapshot.paramMap.get('id');
    const qBuyId = this.route.snapshot.queryParamMap.get('buyId');
    if (qBuyId) this.returnUrl = `/yyems/buys/edit/${qBuyId}`;

    await this.yyems.fetchDicts();

    if (this.currentId) {
      const price = await this.yyems.fetchPriceById(this.currentId);
      if (!price) {
        void this.router.navigateByUrl(this.returnUrl);
        return;
      }
      this.item.set({
        tb_tyapp_yhpr_id: price.tb_tyapp_yhpr_id,
        priced_local: toDateTimeLocalValue(price.priced_at),
        item_id: price.item_id,
        vendor_id: price.vendor_id || '',
        currency: price.currency,
        product_name: price.product_name || '',
        product_name_zh: price.product_name_zh || '',
        brand: price.brand || '',
        packed_price: price.packed_price,
        tax_rate: price.tax_rate,
        discount_rate: price.discount_rate,
        marked_price: price.marked_price,
        marked_amount: price.marked_amount,
        marked_unit: price.marked_unit || '',
        packed_amount: price.packed_amount,
        packed_unit: price.packed_unit || '',
        tag: price.tag || '',
        is_organic: toTriState(price.is_organic),
        has_msg: toTriState(price.has_msg),
        origin: price.origin || '',
        barcode: price.barcode || '',
        barcode_type: price.barcode_type || '',
        remarks: price.remarks || '',
        nutri_basis_amount: price.nutri_basis_amount,
        nutri_basis_unit: price.nutri_basis_unit || '',
        protein_g: price.protein_g,
        carb_g: price.carb_g,
        fat_g: price.fat_g,
        calories_kcal: price.calories_kcal,
        fiber_g: price.fiber_g,
        sodium_mg: price.sodium_mg,
        nutri_is_estimated: price.nutri_is_estimated,
      });
    } else {
      const qItemId = this.route.snapshot.queryParamMap.get('itemId') || '';
      this.item.set({
        priced_local: toDateTimeLocalValue(new Date().toISOString()),
        item_id: qItemId,
        vendor_id: '',
        currency: 'CAD',
        product_name: '',
        product_name_zh: '',
        brand: '',
        packed_price: null,
        tax_rate: null,
        discount_rate: null,
        marked_price: null,
        marked_amount: null,
        marked_unit: '',
        packed_amount: null,
        packed_unit: '',
        tag: '',
        is_organic: '',
        has_msg: '',
        origin: '',
        barcode: '',
        barcode_type: '',
        remarks: '',
        nutri_basis_amount: null,
        nutri_basis_unit: '',
        protein_g: null,
        carb_g: null,
        fat_g: null,
        calories_kcal: null,
        fiber_g: null,
        sodium_mg: null,
        nutri_is_estimated: false,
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
      label: this.currentId ? 'Save Changes' : 'Create Price',
      icon: 'check',
      type: 'primary',
      disabled: this.isSaveDisabled,
      onClick: () => void this.onSave(),
    });
    this.header.setConfig({
      backLink: this.returnUrl,
      title: this.currentId ? 'Edit price' : 'New price',
      syncStatus: this.syncStatus,
      actions,
    });
  }

  async onSave() {
    const form = this.item();
    const userId = this.auth.userProfile()?.user_id;
    const pricedAt = form ? fromDateTimeLocalValue(form.priced_local) : null;
    if (!form || !pricedAt || !form.item_id || !form.currency) return;
    if (!this.currentId && !userId) return;

    const payload: Partial<YyemsPrice> = {
      tb_tyapp_yhpr_id: form.tb_tyapp_yhpr_id,
      priced_at: pricedAt,
      item_id: form.item_id,
      vendor_id: form.vendor_id || null,
      currency: form.currency,
      product_name: form.product_name.trim() || null,
      product_name_zh: form.product_name_zh.trim() || null,
      brand: form.brand.trim() || null,
      packed_price: toNullableNumber(form.packed_price),
      tax_rate: toNullableNumber(form.tax_rate),
      discount_rate: toNullableNumber(form.discount_rate),
      marked_price: toNullableNumber(form.marked_price),
      marked_amount: toNullableNumber(form.marked_amount),
      marked_unit: form.marked_unit.trim() || null,
      packed_amount: toNullableNumber(form.packed_amount),
      packed_unit: form.packed_unit.trim() || null,
      tag: form.tag.trim() || null,
      is_organic: fromTriState(form.is_organic),
      has_msg: fromTriState(form.has_msg),
      origin: form.origin.trim() || null,
      barcode: form.barcode.trim() || null,
      barcode_type: form.barcode_type || null,
      remarks: form.remarks.trim() || null,
      nutri_basis_amount: toNullableNumber(form.nutri_basis_amount),
      nutri_basis_unit: form.nutri_basis_unit.trim() || null,
      protein_g: toNullableNumber(form.protein_g),
      carb_g: toNullableNumber(form.carb_g),
      fat_g: toNullableNumber(form.fat_g),
      calories_kcal: toNullableNumber(form.calories_kcal),
      fiber_g: toNullableNumber(form.fiber_g),
      sodium_mg: toNullableNumber(form.sodium_mg),
      nutri_is_estimated: form.nutri_is_estimated,
      status: RecordStatus.Active,
    };
    if (!this.currentId && userId) payload.created_by = userId;

    const saved = await this.yyems.savePrice(payload);
    if (!saved) return;
    this.originalDataStr.set(JSON.stringify(this.item()));
    this.isDirty.set(false);
    void this.router.navigateByUrl(this.returnUrl);
  }

  async onDelete() {
    if (!this.currentId) return;
    const confirmed = await openConfirmDialog(this.dialog, {
      message: 'Soft-delete this price record? Buys pointing to it will keep their link.',
      tone: ConfirmDialogTone.Delete,
    });
    if (!confirmed) return;
    const ok = await this.yyems.deletePrice(this.currentId);
    if (ok) void this.router.navigateByUrl(this.returnUrl);
  }

  ngOnDestroy() {
    this.header.clear();
  }
}
