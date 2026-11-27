"""One-off import of the family fixed-deposit Excel into tyapp_ledger_*.

Reads the latest snapshot block of sheet `For_family`, applies the hand-checked
SOURCES map (where each entry's money came from), verifies that every entry's
sources add up to its amount and that no entry hands out more than it paid out,
then writes SQL for the Supabase SQL Editor.

Usage:
  python import_ledger_xlsx.py "<path to xlsx>" [output.sql]

Default output is tmp/ledger-import.sql (git-ignored: it contains family data).
"""

from __future__ import annotations

import datetime as dt
import re
import sys
import uuid
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import openpyxl

OWNER_USER_ID = "6747f28b-22a4-4ef8-9cab-16fc412d20ba"
HOLDERS = {
    "細B": "6747f28b-22a4-4ef8-9cab-16fc412d20ba",
    "媽媽": "50b8c272-bea5-4008-8df9-4a6afb017cde",
}
CURRENCIES = {"美元": "USD", "港元": "HKD", "加元": "CAD"}

FIXED_DEPOSIT, SAVINGS, INVESTMENT, FX_CONVERSION, TRANSFER_OUT = 1, 2, 3, 4, 5
SRC_ENTRY, SRC_NEW_MONEY, SRC_ACCOUNT_BALANCE = 1, 2, 3

# Entries in the sheet that are not real holdings (leftover cash rows).
SKIP = {"11.2"}
NEEDS_REVIEW = {"10"}
AS_OF = dt.date(2026, 11, 23)

NEW = "NEW"
BAL = "BAL"

# target -> [(source entry no | NEW | BAL, amount)]
SOURCES: dict[str, list[tuple[str, str]]] = {
    "1": [(NEW, "39852.23")],
    "2": [(NEW, "5000.84")],
    "3": [(NEW, "5000.00")],
    "4": [(NEW, "4000.00")],
    "5": [("4", "4018.33"), (BAL, "0.66")],
    "6": [(NEW, "4000.00")],
    "7.1": [("1", "40707.72"), ("2", "5108.77"), ("3", "5057.11"), ("6", "4018.89")],
    "7.2": [("7.1", "76167.47")],
    "8.1": [(NEW, "30824.78")],
    "8.2": [("8.1", "5500.00")],
    "9.1": [(NEW, "55000.00")],
    "9.2": [("9.1", "7054.79")],
    "10": [("5", "4060.07"), (BAL, "46.78")],
    "11.1": [("7.2", "70000.00")],
    "12.1": [(NEW, "54000.00")],
    "12.2": [("12.1", "6927.41")],
    "13.1": [(NEW, "28546.24")],
    "13.2": [("13.1", "3668.89")],
    "14": [("9.2", "7121.81"), ("10", "4145.87")],
    "15.1": [(NEW, "23482.56")],
    "15.2": [("15.1", "3000.00")],
    "16": [("13.2", "3682.65")],
    "17": [("12.2", "6996.15")],
    "18": [("15.2", "3012.38")],
    "19": [("14", "11367.37")],
    "20": [("16", "3715.59")],
    "21": [("17", "7056.94")],
    "22.1": [(NEW, "48000.00")],
    "22.2": [("22.1", "6153.41")],
    "23": [("18", "3039.32"), (BAL, "6.20")],
    "24.1": [(NEW, "30000.00")],
    "24.2": [("24.1", "3851.21"), ("22.2", "17.95")],
    "25": [("22.2", "6153.41")],
    "26": [("19", "11477.76"), (BAL, "5.24")],
    "27.1": [(NEW, "36000.00")],
    "27.2": [("27.1", "4612.34"), ("20", "36.08")],
    "28": [("20", "3715.59")],
    "29": [("21", "7124.73")],
    "30": [("23", "3045.52")],
    "31.1": [(NEW, "47409.14")],
    "31.2": [("31.1", "6079.46"), ("23", "29.25")],
    "32": [("26", "11579.84"), (BAL, "2.25")],
    "33.1": [("11.1", "72450.00"), ("7.2", "6368.89"), ("8.2", "181.11")],
    "33.2": [("8.2", "5333.43")],
    "33.3": [(NEW, "5000.00")],
    "34.1": [(NEW, "52000.00")],
    "34.2": [("34.1", "6623.74")],
    "35": [("29", "7182.36")],
    "36": [("25", "6256.07"), ("24.2", "68.30"), (BAL, "0.19")],
    "37": [("24.2", "3869.32")],
    "38": [(NEW, "38000.00")],
    "39.1": [("27.2", "4731.12"), ("28", "3776.03")],
    "39.2": [("39.1", "66466.80")],
    "40.1": [("30", "3093.25"), ("31.2", "6216.80"), ("34.2", "1153.94")],
    "40.2": [("40.1", "81807.00")],
    "41": [("34.2", "5525.66")],
    "42": [("32", "11762.61"), (BAL, "0.26")],
    "43": [("36", "6430.65")],
    "44": [("37", "3934.23")],
    "45": [("35", "7314.71")],
    "46": [("42", "11864.23")],
}

# WealthSimple savings (#33.2) monthly interest payouts, from the Excel remark.
INCOMES: dict[str, list[tuple[dt.date, str]]] = {
    "33.2": [
        (dt.date(2026, 4, 1), "6.90"),
        (dt.date(2026, 5, 1), "9.29"),
        (dt.date(2026, 6, 1), "18.64"),
        (dt.date(2026, 7, 1), "19.17"),
        (dt.date(2026, 8, 1), "19.85"),
        (dt.date(2026, 9, 1), "19.89"),
        (dt.date(2026, 10, 1), "19.28"),
        (dt.date(2026, 11, 1), "19.96"),
    ],
}

# Remarks whose content moved into structured fields.
REMARK_OVERRIDES: dict[str, str | None] = {
    "33.1": "這筆錢來自第11筆存款，這類投資建議持有起碼3至5年，金額會隨著每天市場交易而有波動。",
    "33.2": None,
}

CENT = Decimal("0.01")
EXCEL_EPOCH = dt.date(1899, 12, 30)
FX_NOTE = re.compile(r"兌換成(美元|港元|加元)([\d,]+(?:\.\d+)?)")


def money(value: object) -> Decimal:
    return Decimal(str(value)).quantize(CENT, rounding=ROUND_HALF_UP)


def excel_date(value: object) -> dt.date | None:
    if isinstance(value, dt.datetime):
        return value.date()
    if isinstance(value, (int, float)):
        return EXCEL_EPOCH + dt.timedelta(days=int(value))
    return None


@dataclass
class Entry:
    no: str
    entry_type: int
    holder: str
    institution: str
    currency: str
    amount: Decimal
    start_date: dt.date
    end_date: dt.date | None = None
    term_label: str | None = None
    annual_rate: Decimal | None = None
    rate_note: str | None = None
    interest: Decimal | None = None
    value_as_of: dt.date | None = None
    fx_to_currency: str | None = None
    fx_to_amount: Decimal | None = None
    remarks: str | None = None
    entry_id: str = field(default_factory=lambda: str(uuid.uuid4()))

    @property
    def major(self) -> int:
        return int(self.no.split(".")[0])

    @property
    def minor(self) -> int | None:
        parts = self.no.split(".")
        return int(parts[1]) if len(parts) > 1 else None

    @property
    def payout_currency(self) -> str:
        return self.fx_to_currency if self.entry_type == FX_CONVERSION else self.currency

    def payout(self) -> Decimal:
        if self.entry_type == FX_CONVERSION:
            return self.fx_to_amount or Decimal(0)
        if self.entry_type == TRANSFER_OUT:
            return Decimal(0)
        if self.entry_type == SAVINGS:
            return self.amount + sum((money(a) for _, a in INCOMES.get(self.no, [])), Decimal(0))
        return self.amount + (self.interest or Decimal(0))


def entry_no(value: object) -> str:
    text = str(value)
    return text[:-2] if text.endswith(".0") else text


def read_latest_block(path: Path) -> list[Entry]:
    ws = openpyxl.load_workbook(path)["For_family"]
    header_row = max(r for r in range(1, ws.max_row + 1) if ws.cell(r, 14).value == "編號")
    col = {ws.cell(header_row, c).value: c for c in range(14, 27)}

    entries: list[Entry] = []
    for r in range(header_row + 1, ws.max_row + 1):
        raw_no = ws.cell(r, col["編號"]).value
        if not isinstance(raw_no, (int, float)):
            continue
        no = entry_no(raw_no)
        if no in SKIP:
            continue

        def cell(name: str) -> object:
            return ws.cell(r, col[name]).value

        method = cell("理財方法")
        term = cell("時長")
        fx_match = FX_NOTE.search(term) if isinstance(term, str) else None
        remarks = cell("備註")

        if method == "轉出":
            entry_type = TRANSFER_OUT
            remarks = "\n".join(t for t in (term, remarks) if t)
            term = None
        elif method == "貨幣兌換" or fx_match:
            entry_type = FX_CONVERSION
            term = None
        elif method == "組合投資":
            entry_type = INVESTMENT
        elif method == "活期存款":
            entry_type = SAVINGS
        else:
            entry_type = FIXED_DEPOSIT

        e = Entry(
            no=no,
            entry_type=entry_type,
            holder=HOLDERS[cell("戶口持有人")],
            institution=str(cell("銀行/機構")).strip(),
            currency=CURRENCIES[cell("貨幣")],
            amount=money(cell("存入金額")),
            start_date=excel_date(cell("定期開始日")),
            term_label=term if isinstance(term, str) else None,
            remarks=str(remarks).strip() if remarks else None,
        )

        rate = cell("年利息")
        if isinstance(rate, (int, float)):
            e.annual_rate = Decimal(str(rate))
        elif isinstance(rate, str):
            e.rate_note = rate

        if entry_type == FX_CONVERSION:
            e.fx_to_currency = CURRENCIES[fx_match.group(1)]
            e.fx_to_amount = money(fx_match.group(2).replace(",", ""))
        elif entry_type == FIXED_DEPOSIT:
            e.end_date = excel_date(cell("定期結束日"))
            interest = cell("所得利息")
            payout = cell("取回金額")
            if isinstance(interest, (int, float)):
                e.interest = money(interest)
            elif isinstance(interest, str) and interest == "=" + "T{0}*V{0}".format(r):
                e.interest = money(e.amount * e.annual_rate)
            elif isinstance(payout, (int, float)):
                e.interest = money(payout) - e.amount
            else:
                raise ValueError(f"#{no}: cannot read interest")
        elif entry_type == INVESTMENT:
            e.interest = money(str(cell("所得利息")).replace("+", ""))
            e.value_as_of = AS_OF

        if no in REMARK_OVERRIDES:
            e.remarks = REMARK_OVERRIDES[no]
        entries.append(e)
    return entries


def validate(entries: dict[str, Entry]) -> None:
    errors: list[str] = []
    consumed: dict[str, Decimal] = {no: Decimal(0) for no in entries}

    for no in entries:
        if no not in SOURCES:
            errors.append(f"#{no}: missing from SOURCES")
    for no, sources in SOURCES.items():
        if no not in entries:
            errors.append(f"SOURCES #{no}: not in sheet")
            continue
        target = entries[no]
        total = Decimal(0)
        for src, amount in sources:
            value = money(amount)
            total += value
            if src in (NEW, BAL):
                continue
            if src not in entries:
                errors.append(f"#{no}: unknown source #{src}")
                continue
            if entries[src].payout_currency != target.currency:
                errors.append(f"#{no}: source #{src} currency mismatch")
            consumed[src] += value
        if total != target.amount:
            errors.append(f"#{no}: sources {total} != amount {target.amount}")

    for no, used in consumed.items():
        payout = entries[no].payout()
        if used > payout:
            errors.append(f"#{no}: hands out {used} but pays out {payout}")

    if errors:
        raise SystemExit("Validation failed:\n  " + "\n  ".join(errors))

    print("Remaining (unallocated or still held) per entry:")
    totals: dict[tuple[str, str], Decimal] = {}
    holder_names = {v: k for k, v in HOLDERS.items()}
    for no, e in entries.items():
        remaining = e.payout() - consumed[no]
        if remaining > 0 and e.entry_type != TRANSFER_OUT:
            print(f"  #{no:<5} {holder_names[e.holder]} {e.payout_currency} {remaining:>12,.2f}")
            key = (holder_names[e.holder], e.payout_currency)
            totals[key] = totals.get(key, Decimal(0)) + remaining
    print("Totals:")
    for (holder, ccy), amount in sorted(totals.items()):
        print(f"  {holder} {ccy} {amount:>12,.2f}")


def sql_text(value: object) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, Decimal)):
        return str(value)
    if isinstance(value, dt.date):
        return f"'{value.isoformat()}'"
    return "'" + str(value).replace("'", "''") + "'"


def write_sql(entries: dict[str, Entry], out: Path) -> None:
    lines = [
        "-- Generated by import_ledger_xlsx.py. Run once in the Supabase SQL Editor",
        "-- after ledger.schema.sql. Contains family financial data: do not commit.",
        "BEGIN;",
        "DO $$ BEGIN",
        "  IF EXISTS (SELECT 1 FROM public.tyapp_ledger_entry",
        f"            WHERE user_id = '{OWNER_USER_ID}' AND deleted_at IS NULL) THEN",
        "    RAISE EXCEPTION 'Ledger already has entries; import aborted';",
        "  END IF;",
        "END $$;",
        "",
    ]
    cols = (
        "tb_tyapp_ldg_ent_id, user_id, entry_major, entry_minor, entry_type, holder_user_id, "
        "money_owner, institution, currency, amount, start_date, end_date, term_label, "
        "annual_rate, rate_note, interest, value_as_of, fx_to_currency, fx_to_amount, "
        "needs_review, remarks"
    )
    for e in entries.values():
        values = [
            e.entry_id, OWNER_USER_ID, e.major, e.minor, e.entry_type, e.holder, 1,
            e.institution, e.currency, e.amount, e.start_date, e.end_date, e.term_label,
            e.annual_rate, e.rate_note, e.interest, e.value_as_of, e.fx_to_currency,
            e.fx_to_amount, e.no in NEEDS_REVIEW, e.remarks,
        ]
        lines.append(
            f"INSERT INTO public.tyapp_ledger_entry ({cols}) VALUES ("
            + ", ".join(sql_text(v) for v in values)
            + ");"
        )
    lines.append("")
    for no, sources in SOURCES.items():
        for src, amount in sources:
            kind = SRC_NEW_MONEY if src == NEW else SRC_ACCOUNT_BALANCE if src == BAL else SRC_ENTRY
            src_id = entries[src].entry_id if kind == SRC_ENTRY else None
            lines.append(
                "INSERT INTO public.tyapp_ledger_source (user_id, entry_id, source_kind, source_entry_id, amount) VALUES ("
                + ", ".join(sql_text(v) for v in (OWNER_USER_ID, entries[no].entry_id, kind, src_id, money(amount)))
                + ");"
            )
    lines.append("")
    for no, incomes in INCOMES.items():
        for day, amount in incomes:
            lines.append(
                "INSERT INTO public.tyapp_ledger_income (user_id, entry_id, income_date, amount) VALUES ("
                + ", ".join(sql_text(v) for v in (OWNER_USER_ID, entries[no].entry_id, day, money(amount)))
                + ");"
            )
    lines += ["", "COMMIT;", ""]
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {len(entries)} entries to {out}")


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    xlsx = Path(sys.argv[1])
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("tmp/ledger-import.sql")
    entries = {e.no: e for e in read_latest_block(xlsx)}
    validate(entries)
    write_sql(entries, out)


if __name__ == "__main__":
    main()
