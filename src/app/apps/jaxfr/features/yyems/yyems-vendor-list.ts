import { CommonModule } from '@angular/common';
import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';

import { HeaderService } from '../../../../core/services/header.service';
import { YyemsService } from './yyems.service';

@Component({
  selector: 'app-yyems-vendor-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './yyems-vendor-list.html',
})
export class YyemsVendorList implements OnInit, OnDestroy {
  readonly yyems = inject(YyemsService);
  private header = inject(HeaderService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  searchQuery = signal('');

  private categoryNames = computed(
    () =>
      new Map(
        this.yyems
          .vendorCategories()
          .map((c) => [c.tb_tyapp_yhvc_id, c.display_name] as const),
      ),
  );

  rows = computed(() => {
    const names = this.categoryNames();
    return this.yyems.vendors().map((v) => ({
      vendor: v,
      category: names.get(v.category_id) ?? '',
    }));
  });

  filtered = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const list = this.rows();
    if (!q) return list;
    return list.filter((r) =>
      `${r.vendor.name} ${r.vendor.name_short || ''} ${r.category}`
        .toLowerCase()
        .includes(q),
    );
  });

  ngOnInit() {
    const isLoading = computed(() => this.yyems.dictsLoading());
    this.header.setConfig({
      backLink: '/yyems',
      title: 'Vendors',
      actions: [
        {
          label: 'Categories',
          icon: 'category',
          type: 'secondary',
          disabled: isLoading,
          onClick: () =>
            this.router.navigateByUrl('/yyems/vendors/categories/list'),
        },
        {
          label: 'New Vendor',
          icon: 'add',
          type: 'primary',
          disabled: isLoading,
          onClick: () =>
            this.router.navigate(['../new'], { relativeTo: this.route }),
        },
      ],
    });
    void this.yyems.fetchDicts();
  }

  ngOnDestroy() {
    this.header.clear();
  }
}
