"""Shared expense presentation helpers for the TUI screens.

The expenses resource is the one surface end users browse by hand, so the
TUI renders it with a curated table (no raw ``payload.*`` dotted paths, no
ISO timestamps, no bare amounts), a summary strip for the loaded rows, and
a hero card on the detail screen. Classic output (``--format json``) is
untouched — these helpers are a TUI-only affordance.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from rich.text import Text

EXPENSE_COLUMNS = ["Date", "Description", "Category", "Merchant", "Amount"]

_DATE_FORMATS = (
    "%Y-%m-%dT%H:%M:%S.%fZ",
    "%Y-%m-%dT%H:%M:%SZ",
    "%Y-%m-%dT%H:%M:%S",
    "%Y-%m-%d",
)


def format_expense_date(value: Any) -> str:
    """`2026-12-05` → `5 Dec 2026`; ISO timestamps add `HH:MM` unless midnight.

    Anything unparseable passes through verbatim; empty values read `No date`.
    """
    text = str(value or "").strip()
    parsed: datetime | None = None
    for fmt in _DATE_FORMATS:
        try:
            parsed = datetime.strptime(text, fmt)
            break
        except ValueError:
            continue
    if parsed is None:
        return text or "No date"
    day = parsed.strftime("%d %b %Y").lstrip("0")
    if (parsed.hour, parsed.minute) == (0, 0):
        return day
    return f"{day}, {parsed.strftime('%H:%M')}"


def expense_kind(record: dict[str, Any]) -> str:
    """`income` or `expense` for the record's payload (or the record itself)."""
    payload = record.get("payload")
    if not isinstance(payload, dict):
        payload = record
    return "income" if payload.get("type") == "income" else "expense"


def _amount_text(payload: dict[str, Any]) -> str:
    try:
        amount = f"{Decimal(str(payload.get('amount'))):,.2f}"
    except (InvalidOperation, ValueError):
        amount = str(payload.get("amount") or "—")
    currency = str(payload.get("currency") or "")
    return f"{currency} {amount}".strip()


def expense_cells(record: dict[str, Any]) -> list[str | Text]:
    """Curated table cells for one expense record, matching EXPENSE_COLUMNS.

    Income amounts carry a green `+` so the ledger reads at a glance.
    """
    payload = record.get("payload")
    if not isinstance(payload, dict):
        payload = record
    amount = Text(_amount_text(payload))
    if expense_kind(record) == "income":
        amount = Text(f"+{amount.plain}", style="green")
    return [
        format_expense_date(payload.get("date")),
        str(payload.get("description") or "—"),
        str(payload.get("category") or "—"),
        str(payload.get("merchant") or "—"),
        amount,
    ]


def expense_summary(records: list[dict[str, Any]]) -> Text:
    """Summarize only visible rows, keeping currencies and income separate."""
    if not records:
        return Text("No matching transactions on this page.", style="dim")
    totals: dict[tuple[str, str], Decimal] = {}
    for record in records:
        payload = record.get("payload")
        if not isinstance(payload, dict):
            payload = record
        try:
            amount = Decimal(str(payload.get("amount")))
            if not amount.is_finite():
                continue
        except (InvalidOperation, ValueError):
            continue
        currency = str(payload.get("currency") or "—")
        kind = "Income" if payload.get("type") == "income" else "Spent"
        totals[(kind, currency)] = totals.get((kind, currency), Decimal(0)) + amount
    result = Text("VISIBLE TRANSACTIONS  ", style="bold")
    result.append(f"{len(records)}", style="bold")
    for (kind, currency), amount in sorted(totals.items()):
        if kind == "Income":
            result.append(f"    {kind}  {currency} {amount:,.2f}", style="green")
        else:
            result.append(f"    {kind}  {currency} {amount:,.2f}")
    result.append("\nCurrent page · search narrows these totals", style="dim")
    return result


def expense_hero(record: dict[str, Any]) -> Text:
    """Human summary card for an expense record: amount, kind, meta, date."""
    payload = record.get("payload")
    if not isinstance(payload, dict):
        return Text("No transaction payload.", style="dim")
    kind = expense_kind(record)
    hero = Text(_amount_text(payload), style="bold")
    hero.append(
        f"  ·  {kind.title()}",
        style="green" if kind == "income" else "",
    )
    if payload.get("recurring_source_id"):
        hero.append("  ·  Scheduled", style="cyan")
    hero.append("\n")
    hero.append(
        f"{payload.get('description') or 'Untitled transaction'}"
        f"  ·  {payload.get('category') or 'Uncategorized'}",
        style="bold",
    )
    hero.append(f"\n{format_expense_date(payload.get('date'))}", style="dim")
    return hero


def expense_field_rows(
    record: dict[str, Any],
) -> list[tuple[str, Any]]:
    """Remaining expense fields for the detail table, minus what the hero shows.

    Flattens ``payload`` so end users never see a raw JSON blob, drops the
    fields the hero already presents, and skips empty values.
    """
    payload = record.get("payload")
    flat: dict[str, Any] = record
    skip: set[str] = set()
    if isinstance(payload, dict):
        flat = {**payload, **{k: v for k, v in record.items() if k != "payload"}}
        skip = {"amount", "currency", "type", "description", "category", "date"}
    return [
        (key, value)
        for key, value in flat.items()
        if key not in skip and value not in (None, "")
    ]
