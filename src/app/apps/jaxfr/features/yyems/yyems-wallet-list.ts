import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';

import { HeaderService } from '../../../../core/services/header.service';
import { UserService } from '../user/user.service';
import { YyemsService } from './yyems.service';
import { walletDisplayName, walletOwnerTag } from './yyems.util';

@Component({
  selector: 'app-yyems-wallet-list',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule],
  templateUrl: './yyems-wallet-list.html',
})
export class YyemsWalletList implements OnInit, OnDestroy {
  readonly yyems = inject(YyemsService);
  private header = inject(HeaderService);
  private users = inject(UserService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  rows = computed(() => {
    const fas = this.yyems.financialAccounts();
    const people = this.users.users();
    return this.yyems.wallets().map((w) => {
      const fa = fas.find((a) => a.tb_tyapp_yhfa_id === w.financial_account_id);
      const label = fa
        ? walletDisplayName(w.name, walletOwnerTag(fa.owner_user_id, people))
        : w.name;
      return { wallet: w, fa, label };
    });
  });

  ngOnInit() {
    const isLoading = computed(() => this.yyems.dictsLoading());
    this.header.setConfig({
      backLink: '/yyems',
      title: 'Wallets',
      actions: [
        {
          label: 'Accounts',
          icon: 'account_balance',
          type: 'secondary',
          disabled: isLoading,
          onClick: () =>
            this.router.navigateByUrl('/yyems/wallets/accounts/list'),
        },
        {
          label: 'New Wallet',
          icon: 'add',
          type: 'primary',
          disabled: isLoading,
          onClick: () =>
            this.router.navigate(['../new'], { relativeTo: this.route }),
        },
      ],
    });
    void this.yyems.fetchDicts();
    void this.users.fetchAllUsers();
  }

  ngOnDestroy() {
    this.header.clear();
  }
}
