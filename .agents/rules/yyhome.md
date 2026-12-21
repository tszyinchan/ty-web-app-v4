---
trigger: glob
description: yyHome cutover naming, table schema, ownership/split math, and leftover AppSheet/YY525 retirement rules.
globs: "**/src/app/apps/jaxfr/features/yyems/**, **/src/app/apps/jaxfr/archive/features/yy525/**, **/supabase/sql/*yy*.sql"
---

# yyHome

Display name is `yyHome`. Live **app** folder/routes are still `features/yyems/` and `/yyems` until a later rename pass. **Database** tables are `tyapp_yyhome_*`, bill PK `tb_tyapp_yhbl_id`.

## Table naming

| Entity | Table | PK |
|---|---|---|
| Bill | `tyapp_yyhome_bill` | `tb_tyapp_yhbl_id` |
| Item category | `tyapp_yyhome_item_category` | `tb_tyapp_yhic_id` |
| Item | `tyapp_yyhome_item` | `tb_tyapp_yhit_id` |
| Vendor category | `tyapp_yyhome_vendor_category` | `tb_tyapp_yhvc_id` |
| Vendor | `tyapp_yyhome_vendor` | `tb_tyapp_yhvd_id` |
| FA | `tyapp_yyhome_financial_account` | `tb_tyapp_yhfa_id` |
| Wallet | `tyapp_yyhome_wallet` | `tb_tyapp_yhwl_id` |
| FX | `tyapp_yyhome_fx_rate` | `tb_tyapp_yhfx_id` |
| Price | `tyapp_yyhome_price` | `tb_tyapp_yhpr_id` |
| Buy | `tyapp_yyhome_buy` | `tb_tyapp_yhby_id` |
| Eat | `tyapp_yyhome_eat` | `tb_tyapp_yhet_id` |
| File | `tyapp_yyhome_file` | `tb_tyapp_yhfl_id` |

Buy→bill FK and file→bill FK are `bill_id`. Currency table `tyapp_yyhome_currency`, PK `code`. There is **no** `tyapp_yyhome_bill_share` table.

Rebuild order in Supabase SQL editor:

1. `yyhome.drop-yyems.sql` (drops old `tyapp_yyems_*` / half-built `tyapp_yyhome_*`)
2. `yyems.schema.sql` (creates `tyapp_yyhome_*` including `tyapp_yyhome_bill.ownership`)
3. `yyems-split.schema.patch.sql` (and fridge patch when needed)
4. Import: `import_yyems_xlsx.py --through-bills --wipe` (dicts + bills)

## After production is stable (user must say so)

Then remove the AppSheet leftovers — do not do this during first cutover or UI tuning:

1. Stop reading `tyapp_user.appsheet_525_user_id` (`cty` / `frd` lookup only). Import and ownership codes map through that column until then.
2. Drop that column (and any import mapper that still keys on it).
3. Delete archived YY525: `src/app/apps/jaxfr/archive/features/yy525/`, `/archive/yy525` routes, and `YY525_SOURCE` in `app.constants.ts` (including the hardcoded GAS token).

Until the user explicitly starts that cleanup: do **not** expand use of `appsheet_525_user_id`, do **not** revive archive YY525, and do **not** re-flag the YY525 token in audits (still an accepted risk until retirement).

## Who paid vs who bears (AppSheet Ownership)

Two independent facts on a bill:

- **Paid by** = wallet → financial account `owner_user_id` (`NULL` = joint pot, not “the couple”).
- **Borne by** = `tyapp_yyhome_bill.ownership` text: `cty` | `frd` | `yyems` (AppSheet-compatible). UI is three buttons (person / person / Both). List labels map `cty`/`frd` via `appsheet_525_user_id` to display names; `yyems` shows as Both. Do **not** invent a Both user UUID and do **not** store share fractions.

Excel `Ownership`: `cty` / `frd` / `yyems`; blank → `yyems`.

Settlement amount = `wallet_amount` if set (FA currency), else `amount` (bill currency).

**Group on the bill** (`group_id` → `tyapp_user_group`): written when the bill is saved. Excel import (`legacy_id` set) stamps every row with the user group whose members are exactly the two users bound to `appsheet_525_user_id` `cty` and `frd`. Do not read Ownership to pick the group. In-app bills keep the group chosen at save.

## Split = AppSheet Stat

Split is payback only for a group of two. Per currency it only includes bills with **`ownership = 'yyems'`** in that group (`in` / `out` / `free`). Private `cty` / `frd` bills are excluded (same as AppSheet Stat). Aggregate what each person’s FA paid; settle as half-half:

- `viewerPays = (other_paid − self_paid) / 2` (positive = you pay the other; negative = they pay you).

Joint FA (`owner_user_id` null) does not enter the paid totals. The Split page still shows Himself / Other / Both columns; for this model paid amounts sit under Both. A future stats page is spending analysis — it does not settle debts and does not replace Split.

**New vendor / wallet from the bill:** the bill page embeds the same vendor and wallet edit forms. Desktop and tablet split the workspace: the bill shifts left (no animation) but stays the same max width as the centered form (720px); the new form fills the remaining right side. At `max-width: 768px` that form fills the screen; Back and Create move to the app toolbar. Compulsory fields stay above a Welcome-style triangle; short name, sort order, and remarks sit behind it. Create fills the bill field. The standalone `/yyems/vendors` and `/yyems/wallets` pages are the same forms, with their own toolbar Save and Delete.

If the household splits: deactivate the other user’s yyHome grant, stop using joint wallets, new bills are 100% one person (`cty` or `frd`). Do not rewrite historical ownership to match the new situation.

## Both on features that are not a split bill

Do not add a party child table for housework, tracker, or eat, and do not build one generic `parent_type` table.

Those rows store the people on the row itself: `who_user_ids uuid[]`, length 1 or 2, written when the row is saved.

- Yin → `{yin_id}`
- Yiu → `{yiu_id}`
- Both → `{yin_id, yiu_id}` for the two people chosen that day

No fake Both user, no NULL meaning Both, no stored word `'both'`. The ids are the record, so a later breakup does not rewrite old rows. UI is still three buttons. Eat’s `eaten_by_other = 'shared'` is the legacy Both string — replace it with `who_user_ids` when Eat is rebuilt. Do not build Housework or Tracker during the bill UI pass.
