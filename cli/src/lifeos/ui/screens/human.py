"""Human presentation helpers shared by the TUI screens and Rich CLI.

Catalog identifiers (`payload.date`, `monthly_budget`, ISO timestamps, raw
booleans, internal `is_*` / `*_id` keys) are for machines. These helpers
turn them into natural labels, dates, colored badges, hero summaries,
and one-line previews. Classic ``--format json`` and piped plain text
remain untouched — presentation only, never a second grammar.
"""

from __future__ import annotations

import json
import re
from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from rich.text import Text

from ..theme import COLOR_LABEL_STYLE, DOMAIN_STATUS_STYLE, MOOD_STYLE, PRIORITY_STYLE

_DATE_FORMATS = (
    "%Y-%m-%dT%H:%M:%S.%fZ",
    "%Y-%m-%dT%H:%M:%SZ",
    "%Y-%m-%dT%H:%M:%S",
    "%Y-%m-%d",
)

_BASE64_RE = re.compile(r"^[A-Za-z0-9+/=\s]+$")

# Machine-only record fields that never help an end user in a table.
MACHINE_KEYS = {"version", "module_type", "recurring_source_id"}

# Natural table column headers (suppresses internal prefixes like `is_`, `*_id`, `payload.`).
TABLE_HEADER_LABELS: dict[str, str] = {
    "id": "ID",
    "is_public": "Visibility",
    "is_favorite": "Favorite",
    "is_read": "Read",
    "is_archived": "Archived",
    "is_active": "Active",
    "is_recurring": "Recurring",
    "promoted_to_portfolio": "Promoted",
    "crop_id": "Crop",
    "area_id": "Area",
    "list_id": "List",
    "schedule_period": "Period",
    "estimated_reading_time": "Read time",
    "source_domain": "Source",
    "seo_description": "SEO description",
    "category_tags": "Tags",
    "color_label": "Color",
    "service_type": "Service",
    "frequency_months": "Every",
    "target_count": "Target count",
    "completions": "Completions",
    "updated_at": "Updated",
    "created_at": "Created",
    "published_at": "Published",
    "completed_at": "Completed at",
    "started_at": "Started",
    "finished_at": "Finished",
    "purchased_at": "Purchased",
    "target_date": "Target",
    "due_date": "Due",
    "next_due": "Next due",
    "last_completed": "Last done",
    "last_contacted": "Last contact",
    "date_of_birth": "Born",
    "blood_group": "Blood",
    "current_page": "Page",
    "total_pages": "Pages",
    "rainfall_amount": "Rainfall",
    "rainfall_unit": "Unit",
    "target_price": "Target price",
    "url": "URL",
    "isbn": "ISBN",
    "effective_status": "Effective status",
    "full_name": "Full name",
    "hero_title": "Headline",
    "available_for_hire": "Available",
    "billing_cycle": "Cycle",
    "next_renewal_date": "Next renewal",
    "auto_post": "Auto-post",
    "number_format": "Number format",
    "space_key": "Space",
    "paid_to": "Paid to",
    "payment_method": "Payment",
    "category_id": "Category",
    "subcategory_id": "Subcategory",
    "receipt_url": "Receipt URL",
    "cadence": "Cadence",
    "lender_name": "Lender",
    "monthly_emi": "Monthly EMI",
    "annual_interest_rate": "Rate (%)",
    "interest_type": "Rate type",
    "tenure_months": "Tenure (mo)",
    "due_day_of_month": "Due day",
    "borrower_name": "Borrower",
    "lent_on": "Lent on",
    "due_on": "Due on",
    "paid_on": "Paid on",
    "categoryId": "Category",
    "shortName": "Short name",
    "device_type": "Device",
    "is_admin": "Admin",
    "session_id": "Session",
    "is_completed": "Completed",
    "input_tokens": "Input tokens",
    "output_tokens": "Output tokens",
    "cache_read_tokens": "Cache read",
    "cache_write_tokens": "Cache write",
    "num_requests": "Requests",
    "bucket_width": "Bucket",
    "api_key_label": "API key",
    "session_label": "Session label",
    "synced": "Synced",
    "fuel_type": "Fuel",
    "odometer_reading": "Odometer",
    "registration_number": "Reg no.",
    "visibility": "Visibility",
    "format": "Format",
    "topic": "Topic",
    "bill_date": "Bill date",
    "folder_id": "Folder",
    "parent_id": "Parent folder",
    "ownership_status": "Ownership",
    "brand": "Brand",
    "warranty_key": "Warranty key",
    "serial_number": "Serial no.",
    "purchase_date": "Purchased",
    "purchase_price": "Price",
    "order_number": "Order no.",
    "linked_bills": "Linked bills",
    "service_history": "Service history",
    "coverages": "Coverages",
    "archived": "Archived",
    "poster_url": "Poster URL",
    "current_season": "Season",
    "current_episode": "Episode",
    "total_seasons": "Seasons",
    "rewatch_count": "Rewatches",
    "weight_kg": "Weight (kg)",
    "duration_minutes": "Duration (min)",
    "distance_km": "Distance (km)",
    "body_fat_percent": "Body fat (%)",
    "skeletal_muscle_mass_kg": "SMM (kg)",
    "body_fat_mass_kg": "Body fat (kg)",
    "bmi": "BMI",
    "whr": "WHR",
    "smi": "SMI",
    "ffmi": "FFMI",
    "asmi": "ASMI",
    "bmr_kcal": "BMR (kcal)",
    "tdee_kcal": "TDEE (kcal)",
    "visceral_fat_level": "Visceral fat",
    "ecw_ratio": "ECW ratio",
    "ecw_ratio_recheck": "ECW recheck",
    "lean_kg": "Lean (kg)",
    "fat_kg": "Fat (kg)",
}

_RESOURCE_PART_LABELS: dict[str, str] = {
    "bca": "BCA",
    "weigh-ins": "Weigh-ins",
}

_STATUS_FIELDS = {"status", "effective_status", "type", "ownership_status"}
_PRIORITY_FIELDS = {"priority"}


def human_date(value: Any) -> str:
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
        try:
            parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
        except ValueError:
            parsed = None
    if parsed is None:
        return text or "No date"
    day = parsed.strftime("%d %b %Y").lstrip("0")
    if (parsed.hour, parsed.minute) == (0, 0):
        return day
    return f"{day}, {parsed.strftime('%H:%M')}"


def is_dateish_key(key: str) -> bool:
    """True when a field key should render as a human date.

    Covers ISO timestamps and calendar dates across modules: `*_date`,
    `*_at`, `*_expiry` (vehicle insurance / pollution certificates),
    service-due keys, plus the named calendar tails below.
    """
    tail = key.split(".")[-1].lower()
    if tail.startswith("date") or tail.endswith(("_date", "_at", "_expiry")):
        return True
    return tail in {
        "last_completed",
        "next_due",
        "next_service_due",
        "birthday",
        "last_contacted",
        "lent_on",
        "due_on",
        "paid_on",
    }


def human_label(column: str) -> str:
    """`payload.category` → `Category`; `monthlyBudget` → `Monthly budget`;
    `crop-history` → `Crop history`."""
    tail = column.split(".")[-1]
    spaced = re.sub(r"(?<!^)(?=[A-Z])", " ", tail).replace("_", " ").replace("-", " ")
    return spaced.capitalize()


def table_header_label(column: str) -> str:
    """Short, natural column header for tables (hides internal `is_*`, `*_id`, `payload.`)."""
    tail = column.split(".")[-1]
    if tail in TABLE_HEADER_LABELS:
        return TABLE_HEADER_LABELS[tail]
    return human_label(column)


def detail_field_label(key: str, *, table: bool = False) -> str:
    """Human label for a flattened detail row, preserving area/summary context
    for nested crop-history maps (`source_data.<area>.<field>` / `summary_data.<field>`)."""
    parts = key.split(".")
    if "source_data" in parts:
        rest = parts[parts.index("source_data") + 1 :]
        if len(rest) >= 2:
            return f"{human_label(rest[0])} · {human_label('.'.join(rest[1:]))}"
    if "summary_data" in parts:
        rest = parts[parts.index("summary_data") + 1 :]
        if rest:
            return f"Summary · {human_label('.'.join(rest))}"
    if "segments" in parts:
        rest = parts[parts.index("segments") + 1 :]
        if len(rest) >= 2:
            return f"{human_label(rest[0])} · {table_header_label(rest[-1])}"
    if "budget" in parts:
        rest = parts[parts.index("budget") + 1 :]
        if rest:
            return f"Budget · {table_header_label(rest[-1])}"
    return table_header_label(key) if table else human_label(key)


def human_enum(value: str) -> str:
    """`in_progress` → `In progress`; `want_to_read` → `Want to read`; `p1` → `P1`."""
    raw = value.strip()
    if not raw:
        return "—"
    if raw.lower() in {"p1", "p2", "p3", "p4", "p5"}:
        return raw.upper()
    if raw.upper() in {"A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"}:
        return raw.upper()
    return raw.replace("_", " ").replace("-", " ").capitalize()


def human_resource_label(resource: str) -> str:
    """`rain-tracker` → `Rain tracker`; `rain-tracker.entries` → `Rain tracker / Entries`."""
    parts = [
        _RESOURCE_PART_LABELS.get(part) or human_label(part)
        for part in resource.split(".")
        if part
    ]
    return " / ".join(parts) if parts else resource


def _is_numeric_text(text: str) -> bool:
    try:
        float(text)
    except ValueError:
        return False
    return True


def human_value(key: str, value: Any) -> str:
    """One detail-table value as display text: dates humanized, booleans
    as Yes/No, everything else stringified."""
    if isinstance(value, bool):
        return "Yes" if value else "No"
    if is_dateish_key(key):
        return human_date(value)
    return str(value)


def rich_cell(
    column: str, raw: Any, text: str, *, resource: str | None = None
) -> Text:
    """Style one table or detail cell with Rich colors while keeping readable text."""
    tail = column.split(".")[-1].lower()
    cleaned = text.strip()
    if not cleaned or cleaned == "—":
        return Text("—", style="dim")

    if tail == "is_public" and isinstance(raw, bool):
        return Text("Public", style="green") if raw else Text("Private", style="dim")

    if tail == "is_favorite" and isinstance(raw, bool):
        return Text("★ Yes", style="yellow") if raw else Text("No", style="dim")

    if tail == "starred" and isinstance(raw, bool):
        return Text("★ Yes", style="yellow") if raw else Text("No", style="dim")

    if tail == "archived" and isinstance(raw, bool):
        return Text("Yes", style="yellow") if raw else Text("No", style="dim")

    if isinstance(raw, bool):
        return Text("Yes", style="green") if raw else Text("No", style="dim")

    lowered = cleaned.lower()
    if tail in _STATUS_FIELDS:
        style = DOMAIN_STATUS_STYLE.get(lowered, "")
        label = human_enum(cleaned) if "_" in cleaned or "-" in cleaned else cleaned.capitalize()
        return Text(label, style=style)

    if tail in _PRIORITY_FIELDS:
        style = PRIORITY_STYLE.get(lowered, "")
        return Text(human_enum(cleaned), style=style)

    if tail == "color_label":
        style = COLOR_LABEL_STYLE.get(lowered, "")
        if lowered == "none":
            return Text("None", style="dim")
        return Text(f"● {cleaned.capitalize()}", style=style)

    if tail == "estimated_reading_time" and cleaned.isdigit():
        return Text(f"{cleaned} min", style="cyan")

    if tail == "frequency_months" and cleaned.isdigit():
        return Text(f"{cleaned} mo", style="cyan")

    if tail == "activity":
        return Text(human_enum(cleaned), style="cyan")

    if tail == "kind":
        return Text(cleaned, style="cyan")

    if tail == "mood":
        return Text(cleaned, style=MOOD_STYLE.get(lowered, ""))

    if tail == "frequency":
        return Text(human_enum(cleaned), style="cyan")

    if tail == "number_format":
        return Text(human_enum(cleaned), style="cyan")

    if tail == "duration_minutes" and _is_numeric_text(cleaned):
        return Text(f"{cleaned} min", style="cyan")

    if tail == "distance_km" and _is_numeric_text(cleaned):
        return Text(f"{cleaned} km", style="cyan")

    if tail == "weight_kg" and _is_numeric_text(cleaned):
        return Text(f"{cleaned} kg", style="bold")

    if (
        tail in {"skeletal_muscle_mass_kg", "body_fat_mass_kg", "lean_kg", "fat_kg"}
        and _is_numeric_text(cleaned)
    ):
        return Text(f"{cleaned} kg", style="cyan")

    if tail == "body_fat_percent" and _is_numeric_text(cleaned):
        return Text(f"{cleaned}%", style="cyan")

    if resource == "lending" and tail == "principal" and _is_numeric_text(cleaned):
        formatted = format_paise(cleaned)
        if formatted is not None:
            return Text(formatted, style="cyan")

    if tail == "rating" and isinstance(raw, int) and not isinstance(raw, bool):
        if resource == "binge" or 6 <= raw <= 10:
            return Text(f"★ {raw}/10", style="yellow")
        if 1 <= raw <= 5:
            return Text("★" * raw + "☆" * (5 - raw), style="yellow")

    if is_dateish_key(column):
        return Text(cleaned, style="dim")

    if tail in {"title", "name", "crop_id"}:
        return Text(cleaned, style="bold")

    if tail == "url" or cleaned.startswith(("http://", "https://")):
        return Text(cleaned, style="cyan")

    return Text(cleaned)


def record_title(record: dict[str, Any]) -> str:
    """Best human title for one record across all modules."""
    payload = record.get("payload")
    source = payload if isinstance(payload, dict) else record
    for key in (
        "title",
        "name",
        "hero_title",
        "shortName",
        "borrower_name",
        "description",
        "summary",
        "headline",
        "model",
    ):
        value = source.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    if isinstance(source.get("crop_id"), str):
        crop = source["crop_id"].strip()
        period = str(source.get("schedule_period") or "").strip()
        return f"{crop} · {period}" if period else crop
    if isinstance(source.get("area_id"), str):
        return f"Reading · {human_date(source.get('date'))}"
    if isinstance(source.get("path"), str):
        return f"{source.get('module') or 'core'} · {source['path']}"
    if isinstance(source.get("weight_kg"), (int, float)) and not isinstance(
        source.get("weight_kg"), bool
    ):
        weight_str = f"{float(source['weight_kg']):g} kg"
        if source.get("date"):
            return f"{weight_str} · {human_date(source.get('date'))}"
        return weight_str
    if isinstance(source.get("date"), str) and source["date"].strip():
        kind = source.get("kind")
        date_text = human_date(source["date"])
        if isinstance(kind, str) and kind.strip():
            return f"{kind.strip()} · {date_text}"
        return date_text
    return "Record"


def format_paise(value: Any) -> str | None:
    """Format integer paise (minor INR units) as `INR 1,000.00`."""
    if isinstance(value, bool) or value is None:
        return None
    try:
        raw = Decimal(str(value).strip())
    except (InvalidOperation, ValueError):
        return None
    if not raw.is_finite():
        return None
    return f"INR {raw / Decimal(100):,.2f}"


def _lending_outstanding(source: dict[str, Any]) -> int | None:
    principal = source.get("principal")
    if not isinstance(principal, int) or isinstance(principal, bool):
        return None
    repayments = source.get("repayments")
    paid = 0
    if isinstance(repayments, list):
        for item in repayments:
            if not isinstance(item, dict):
                continue
            amount = item.get("amount")
            if isinstance(amount, int) and not isinstance(amount, bool):
                paid += amount
    return principal - paid


def _format_usage_cost(amount: Decimal) -> str:
    """Format AI usage costs without losing sub-cent precision or emitting scientific notation."""
    if not amount.is_finite():
        return str(amount)
    fixed2 = amount.quantize(Decimal("0.01"))
    if amount == fixed2:
        return f"{amount:,.2f}"
    text = f"{amount:,.6f}".rstrip("0").rstrip(".")
    return text or "0.00"


def record_hero(resource: str, record: dict[str, Any]) -> Text:
    """Rich summary card for the top of DetailScreen / `rich_record`."""
    payload = record.get("payload")
    source = payload if isinstance(payload, dict) else record

    hero = Text(record_title(record), style="bold")
    is_habit = resource == "habits" or record.get("module_type") == "habit"
    is_journal = resource == "journal" or record.get("module_type") == "journal_entry"
    is_shopping = (
        resource == "shopping-list" or record.get("module_type") == "shopping_list"
    )
    completed_flag = (
        source.get("completed")
        if isinstance(source.get("completed"), bool)
        else source.get("is_completed")
        if isinstance(source.get("is_completed"), bool)
        else None
    )
    status = (
        source.get("status")
        or source.get("type")
        or source.get("activity")
        or source.get("ownership_status")
    )
    if isinstance(status, str) and status.strip():
        style = DOMAIN_STATUS_STYLE.get(status.strip().lower(), "cyan")
        hero.append("   ")
        hero.append(f" {human_enum(status)} ", style=style)
    elif is_habit and isinstance(source.get("frequency"), str) and source["frequency"].strip():
        hero.append("   ")
        hero.append(f" {human_enum(source['frequency'])} ", style="cyan")
    elif is_journal and isinstance(source.get("kind"), str) and source["kind"].strip():
        hero.append("   ")
        hero.append(f" {source['kind'].strip()} ", style="cyan")
    elif completed_flag is not None:
        hero.append("   ")
        hero.append(
            " Completed " if completed_flag else " Open ",
            style=DOMAIN_STATUS_STYLE["completed"] if completed_flag else "bold yellow",
        )

    if source.get("archived") is True:
        hero.append("  ·  Archived", style="yellow")

    priority = source.get("priority")
    if isinstance(priority, str) and priority.strip():
        p_style = PRIORITY_STYLE.get(priority.strip().lower(), "dim")
        hero.append("  ")
        hero.append(human_enum(priority), style=p_style)

    if source.get("is_favorite") is True:
        hero.append("  ★ Favorite", style="yellow")

    if is_journal and source.get("starred") is True:
        hero.append("  ★ Starred", style="yellow")

    if is_journal and isinstance(source.get("mood"), str) and source["mood"].strip():
        mood = source["mood"].strip()
        hero.append("  ")
        hero.append(mood, style=MOOD_STYLE.get(mood.lower(), ""))

    is_idea = resource == "ideas" or record.get("module_type") == "idea"
    is_note = resource == "notes" or record.get("module_type") == "note"
    is_ai_usage = resource == "ai-usage" or record.get("module_type") == "ai_usage"
    is_expense_space = (
        resource == "expense-spaces" or record.get("module_type") == "expense_space"
    )
    is_expense_space_entry = (
        resource == "expense-spaces.entries"
        or record.get("module_type") == "expense_space_entry"
    )
    is_emi_loan = resource == "emi-tracker" or record.get("module_type") == "emi_loan"
    is_lending = resource == "lending" or record.get("module_type") == "lending_loan"
    if is_lending and not (isinstance(status, str) and status.strip()):
        balance = _lending_outstanding(source)
        if balance is not None:
            is_settled = balance <= 0
            hero.append("   ")
            hero.append(
                " Settled " if is_settled else " Open ",
                style=DOMAIN_STATUS_STYLE["settled" if is_settled else "open"],
            )
    if is_ai_usage and isinstance(source.get("synced"), bool):
        hero.append("   ")
        hero.append(
            " Synced " if source["synced"] else " Manual ",
            style="green" if source["synced"] else "dim",
        )
    if is_idea and source.get("promoted_to_portfolio") is True:
        hero.append("  Promoted", style="green")
    if is_note and source.get("pinned") is True:
        hero.append("  Pinned", style="yellow")
    if is_note and source.get("dashboard") is True:
        hero.append("  Dashboard", style="cyan")

    color_label = source.get("color_label")
    if isinstance(color_label, str):
        cleaned_color = color_label.strip().lower()
        if cleaned_color and cleaned_color != "none":
            hero.append("  ·  ")
            hero.append(
                f"● {cleaned_color.capitalize()}",
                style=COLOR_LABEL_STYLE.get(cleaned_color, ""),
            )

    if isinstance(record.get("is_public"), bool):
        hero.append("  ·  ")
        hero.append(
            "Public" if record["is_public"] else "Private",
            style="green" if record["is_public"] else "dim",
        )

    meta_parts: list[str] = [human_resource_label(resource)]
    is_binge = resource == "binge" or record.get("module_type") == "binge_item"
    has_crop_id = isinstance(source.get("crop_id"), str) and bool(source["crop_id"].strip())
    title_text = record_title(record)
    for key in (
        "author",
        "brand",
        "provider",
        "model",
        "platform",
        "genre",
        "category",
        "relationship",
        "source_domain",
        "company",
        "blood_group",
        "schedule_period",
        "occasion",
        "store",
        "device",
    ):
        if key == "schedule_period" and has_crop_id:
            continue
        if is_ai_usage and key == "model" and source.get("model") == title_text:
            continue
        val = source.get(key)
        if isinstance(val, str) and val.strip() and val.strip().lower() != "unknown":
            meta_parts.append(val.strip())
            if len(meta_parts) >= 3:
                break
    if is_ai_usage:
        raw_cost = source.get("cost")
        if isinstance(raw_cost, (int, float)) and not isinstance(raw_cost, bool):
            try:
                cost_dec = Decimal(str(raw_cost))
                if cost_dec.is_finite():
                    currency = str(source.get("currency") or "").strip().upper()
                    prefix = f"{currency} " if currency else ""
                    meta_parts.append(f"{prefix}{_format_usage_cost(cost_dec)}")
            except (InvalidOperation, ValueError):
                pass
        in_tok = source.get("input_tokens")
        out_tok = source.get("output_tokens")
        total_tok = (
            (in_tok if isinstance(in_tok, int) and not isinstance(in_tok, bool) else 0)
            + (out_tok if isinstance(out_tok, int) and not isinstance(out_tok, bool) else 0)
        )
        if total_tok > 0:
            meta_parts.append(f"{total_tok:,} tokens")
        usage_date = source.get("date")
        if isinstance(usage_date, str) and usage_date.strip():
            meta_parts.append(human_date(usage_date))
    if is_binge:
        if isinstance(source.get("status"), str) and isinstance(source.get("type"), str):
            item_type = source["type"].strip()
            if item_type:
                meta_parts.append(human_enum(item_type))
        year = source.get("year")
        if isinstance(year, int) and not isinstance(year, bool):
            meta_parts.append(str(year))
        season = source.get("current_season")
        episode = source.get("current_episode")
        s_ok = isinstance(season, int) and not isinstance(season, bool)
        e_ok = isinstance(episode, int) and not isinstance(episode, bool)
        if s_ok and e_ok:
            meta_parts.append(f"S{season}E{episode}")
        elif s_ok:
            meta_parts.append(f"Season {season}")
        elif e_ok:
            meta_parts.append(f"Ep {episode}")
        rating = source.get("rating")
        if isinstance(rating, int) and not isinstance(rating, bool):
            meta_parts.append(f"★ {rating}/10")
    if has_crop_id:
        source_data = source.get("source_data")
        summary_data = source.get("summary_data")
        areas = (
            sum(1 for area in source_data.values() if isinstance(area, dict) and area)
            if isinstance(source_data, dict)
            else 0
        )
        summaries = (
            sum(1 for val in summary_data.values() if val is not None)
            if isinstance(summary_data, dict)
            else 0
        )
        if areas:
            meta_parts.append(f"{areas} {'area' if areas == 1 else 'areas'}")
        elif summaries:
            meta_parts.append(
                f"{summaries} summary {'metric' if summaries == 1 else 'metrics'}"
            )
    if isinstance(source.get("duration_minutes"), (int, float)) and not isinstance(
        source.get("duration_minutes"), bool
    ):
        meta_parts.append(f"{float(source['duration_minutes']):g} min")
    if isinstance(source.get("estimated_reading_time"), (int, float)) and not isinstance(
        source.get("estimated_reading_time"), bool
    ):
        meta_parts.append(f"{int(source['estimated_reading_time'])} min read")
    if isinstance(source.get("distance_km"), (int, float)) and not isinstance(
        source.get("distance_km"), bool
    ):
        meta_parts.append(f"{float(source['distance_km']):g} km")
    if isinstance(source.get("body_fat_percent"), (int, float)) and not isinstance(
        source.get("body_fat_percent"), bool
    ):
        meta_parts.append(f"{float(source['body_fat_percent']):g}% fat")
    if isinstance(source.get("skeletal_muscle_mass_kg"), (int, float)) and not isinstance(
        source.get("skeletal_muscle_mass_kg"), bool
    ):
        meta_parts.append(f"{float(source['skeletal_muscle_mass_kg']):g} kg SMM")
    if isinstance(source.get("due_date"), str) and source["due_date"].strip():
        meta_parts.append(f"Due {human_date(source['due_date'])}")
    if isinstance(source.get("target_date"), str) and source["target_date"].strip():
        meta_parts.append(f"Target {human_date(source['target_date'])}")
    checklist = source.get("checklist")
    if isinstance(checklist, list) and checklist:
        checklist_items = [item for item in checklist if isinstance(item, dict)]
        if checklist_items:
            done_count = sum(
                1 for item in checklist_items if item.get("completed") is True
            )
            meta_parts.append(f"{done_count}/{len(checklist_items)} done")
    if (
        completed_flag is True
        and isinstance(source.get("completed_at"), str)
        and source["completed_at"].strip()
    ):
        meta_parts.append(f"Completed {human_date(source['completed_at'])}")
    if is_shopping:
        items = source.get("items")
        if isinstance(items, list) and items:
            shopping_items = [item for item in items if isinstance(item, dict)]
            if shopping_items:
                purchased_count = sum(
                    1 for item in shopping_items if item.get("purchased") is True
                )
                meta_parts.append(f"{purchased_count}/{len(shopping_items)} purchased")
    if is_habit:
        target = source.get("target_count")
        if isinstance(target, int) and not isinstance(target, bool) and target > 0:
            freq = str(source.get("frequency") or "").strip().lower()
            suffix = "/day" if freq == "daily" else "/week" if freq == "weekly" else ""
            meta_parts.append(f"Target {target}{suffix}")
        completions = source.get("completions")
        if isinstance(completions, list):
            n_checkins = len(completions)
            meta_parts.append(f"{n_checkins} {'check-in' if n_checkins == 1 else 'check-ins'}")
    if is_idea and source.get("promoted_to_portfolio") is True:
        promoted_at = source.get("promoted_at")
        if isinstance(promoted_at, str) and promoted_at.strip():
            meta_parts.append(f"Promoted {human_date(promoted_at)}")
    if is_note:
        files = source.get("files")
        if isinstance(files, list) and files:
            n_files = len(files)
            meta_parts.append(f"{n_files} {'file' if n_files == 1 else 'files'}")
    if is_expense_space:
        currency = str(source.get("currency") or "").strip().upper()
        if currency:
            meta_parts.append(currency)
        number_format = source.get("number_format")
        if isinstance(number_format, str) and number_format.strip():
            meta_parts.append(human_enum(number_format))
        budget = source.get("budget")
        if isinstance(budget, dict):
            b_amount = budget.get("amount")
            b_cadence = str(budget.get("cadence") or "").strip().lower()
            if isinstance(b_amount, (int, float)) and not isinstance(b_amount, bool):
                prefix = f"{currency} " if currency else ""
                suffix = "/month" if b_cadence == "monthly" else " total" if b_cadence == "total" else ""
                meta_parts.append(f"Budget {prefix}{Decimal(str(b_amount)):,.2f}{suffix}")
        categories = source.get("categories")
        if isinstance(categories, list) and categories:
            n_cats = len(categories)
            meta_parts.append(f"{n_cats} {'category' if n_cats == 1 else 'categories'}")
    if is_expense_space_entry:
        currency = str(source.get("currency") or "").strip().upper()
        amount = source.get("amount")
        if isinstance(amount, (int, float)) and not isinstance(amount, bool):
            prefix = f"{currency} " if currency else ""
            meta_parts.append(f"{prefix}{Decimal(str(amount)):,.2f}")
        paid_to = source.get("paid_to")
        if isinstance(paid_to, str) and paid_to.strip():
            meta_parts.append(paid_to.strip())
        payment_method = source.get("payment_method")
        if isinstance(payment_method, str) and payment_method.strip():
            meta_parts.append(payment_method.strip())
        entry_date = source.get("date")
        if isinstance(entry_date, str) and entry_date.strip():
            meta_parts.append(human_date(entry_date))
    if is_emi_loan:
        lender = source.get("lender_name")
        if isinstance(lender, str) and lender.strip():
            meta_parts.append(lender.strip())
        currency = str(source.get("currency") or "").strip().upper()
        prefix = f"{currency} " if currency else ""
        principal = source.get("principal")
        if isinstance(principal, (int, float)) and not isinstance(principal, bool):
            principal_dec = Decimal(str(principal))
            if principal_dec.is_finite():
                meta_parts.append(f"{prefix}{principal_dec:,.2f}")
        monthly_emi = source.get("monthly_emi")
        if isinstance(monthly_emi, (int, float)) and not isinstance(monthly_emi, bool):
            emi_dec = Decimal(str(monthly_emi))
            if emi_dec.is_finite():
                meta_parts.append(f"EMI {prefix}{emi_dec:,.2f}/mo")
        rate = source.get("annual_interest_rate")
        if isinstance(rate, (int, float)) and not isinstance(rate, bool):
            rate_type = str(source.get("interest_type") or "").strip().lower()
            rate_suffix = f" {rate_type}" if rate_type in {"fixed", "floating"} else ""
            meta_parts.append(f"{float(rate):g}%{rate_suffix}")
        tenure = source.get("tenure_months")
        if isinstance(tenure, int) and not isinstance(tenure, bool) and tenure > 0:
            meta_parts.append(f"{tenure} mo")
        payments = source.get("payments")
        if isinstance(payments, list) and payments:
            n_payments = len(payments)
            meta_parts.append(
                f"{n_payments} {'payment' if n_payments == 1 else 'payments'}"
            )
    if is_lending:
        principal_text = format_paise(source.get("principal"))
        if principal_text is not None:
            meta_parts.append(principal_text)
        balance = _lending_outstanding(source)
        if balance is not None and balance > 0:
            balance_text = format_paise(balance)
            if balance_text is not None:
                meta_parts.append(f"Outstanding {balance_text}")
        lent_on = source.get("lent_on")
        if isinstance(lent_on, str) and lent_on.strip():
            meta_parts.append(f"Lent {human_date(lent_on)}")
        due_on = source.get("due_on")
        if isinstance(due_on, str) and due_on.strip():
            meta_parts.append(f"Due {human_date(due_on)}")
        repayments = source.get("repayments")
        if isinstance(repayments, list) and repayments:
            n_repayments = len(repayments)
            meta_parts.append(
                f"{n_repayments} {'repayment' if n_repayments == 1 else 'repayments'}"
            )
    if is_journal:
        entry_date = source.get("date")
        if isinstance(entry_date, str) and entry_date.strip():
            meta_parts.append(human_date(entry_date))
        place = source.get("place")
        if isinstance(place, str) and place.strip():
            meta_parts.append(place.strip())
    updated = record.get("updated_at") or record.get("created_at")
    if updated:
        meta_parts.append(f"Updated {human_date(updated)}")
    hero.append("\n" + "  ·  ".join(meta_parts), style="dim")
    return hero


def resource_summary(
    resource: str,
    records: list[dict[str, Any]],
    filters: dict[str, str],
) -> Text:
    """Rich summary strip for non-expense RecordsScreen views."""
    label = human_resource_label(resource).upper()
    summary = Text(f"{label}  ", style="bold cyan")
    count = len(records)
    summary.append(f"{count} {'item' if count == 1 else 'items'}", style="bold")

    # Compute domain breakdown from loaded payloads.
    status_counts: dict[str, int] = {}
    bool_done = 0
    bool_open = 0
    has_completed_flag = False
    has_read_flag = False

    for record in records:
        payload = record.get("payload")
        if not isinstance(payload, dict):
            continue
        status = payload.get("status")
        if isinstance(status, str) and status.strip():
            key = status.strip()
            status_counts[key] = status_counts.get(key, 0) + 1
        elif isinstance(payload.get("completed"), bool):
            has_completed_flag = True
            if payload["completed"]:
                bool_done += 1
            else:
                bool_open += 1
        elif isinstance(payload.get("is_completed"), bool):
            has_completed_flag = True
            if payload["is_completed"]:
                bool_done += 1
            else:
                bool_open += 1
        elif isinstance(payload.get("is_read"), bool):
            has_read_flag = True
            if payload["is_read"]:
                bool_done += 1
            else:
                bool_open += 1

    if status_counts:
        for key, n in list(sorted(status_counts.items()))[:4]:
            style = DOMAIN_STATUS_STYLE.get(key.lower(), "")
            summary.append("   ·   ", style="dim")
            summary.append(f"{n} {human_enum(key)}", style=style)
    elif has_completed_flag:
        summary.append("   ·   ", style="dim")
        summary.append(f"{bool_open} Open", style="yellow")
        summary.append("  ", style="dim")
        summary.append(f"{bool_done} Completed", style="green")
    elif has_read_flag:
        summary.append("   ·   ", style="dim")
        summary.append(f"{bool_open} Unread", style="yellow")
        summary.append("  ", style="dim")
        summary.append(f"{bool_done} Read", style="green")
    elif resource == "crop-history":
        crops = {
            str(r["payload"]["crop_id"]).strip()
            for r in records
            if isinstance(r.get("payload"), dict)
            and isinstance(r["payload"].get("crop_id"), str)
            and r["payload"]["crop_id"].strip()
        }
        if crops:
            n_crops = len(crops)
            summary.append("   ·   ", style="dim")
            summary.append(
                f"{n_crops} {'crop' if n_crops == 1 else 'crops'}",
                style="green",
            )
    elif resource == "fitness":
        total_min = sum(
            float(r["payload"]["duration_minutes"])
            for r in records
            if isinstance(r.get("payload"), dict)
            and isinstance(r["payload"].get("duration_minutes"), (int, float))
            and not isinstance(r["payload"].get("duration_minutes"), bool)
        )
        if total_min > 0:
            summary.append("   ·   ", style="dim")
            summary.append(f"{total_min:g} min total", style="cyan")
    elif resource in ("fitness.bca", "fitness.weigh-ins"):
        dated = [
            (str(r["payload"].get("date") or ""), float(r["payload"]["weight_kg"]))
            for r in records
            if isinstance(r.get("payload"), dict)
            and isinstance(r["payload"].get("weight_kg"), (int, float))
            and not isinstance(r["payload"].get("weight_kg"), bool)
        ]
        if dated:
            _latest_date, latest_weight = max(dated, key=lambda pair: pair[0])
            summary.append("   ·   ", style="dim")
            summary.append(f"Latest {latest_weight:g} kg", style="cyan")
    elif resource == "warranty":
        ownership_counts: dict[str, int] = {}
        archived_count = 0
        for record in records:
            payload = record.get("payload")
            if not isinstance(payload, dict):
                continue
            if payload.get("archived") is True:
                archived_count += 1
            ownership = payload.get("ownership_status")
            if isinstance(ownership, str) and ownership.strip():
                key = ownership.strip().lower()
                ownership_counts[key] = ownership_counts.get(key, 0) + 1
        for key, n in sorted(ownership_counts.items()):
            style = DOMAIN_STATUS_STYLE.get(key, "")
            summary.append("   ·   ", style="dim")
            summary.append(f"{n} {human_enum(key)}", style=style)
        if archived_count:
            summary.append("   ·   ", style="dim")
            summary.append(f"{archived_count} Archived", style="yellow")

    if resource == "binge":
        ratings = [
            float(r["payload"]["rating"])
            for r in records
            if isinstance(r.get("payload"), dict)
            and isinstance(r["payload"].get("rating"), (int, float))
            and not isinstance(r["payload"].get("rating"), bool)
        ]
        if ratings:
            avg = sum(ratings) / len(ratings)
            summary.append("   ·   ", style="dim")
            summary.append(f"★ {avg:.1f}/10 avg", style="yellow")

    elif resource == "habits":
        freq_counts: dict[str, int] = {}
        for record in records:
            payload = record.get("payload")
            if not isinstance(payload, dict):
                continue
            freq = payload.get("frequency")
            if isinstance(freq, str) and freq.strip():
                key = freq.strip().lower()
                freq_counts[key] = freq_counts.get(key, 0) + 1
        for key, n in sorted(freq_counts.items()):
            summary.append("   ·   ", style="dim")
            summary.append(f"{n} {human_enum(key)}", style="cyan")

    elif resource == "whiteboard":
        fav_count = sum(
            1
            for r in records
            if isinstance(r.get("payload"), dict) and r["payload"].get("is_favorite") is True
        )
        public_count = sum(1 for r in records if r.get("is_public") is True)
        if fav_count:
            summary.append("   ·   ", style="dim")
            summary.append(f"★ {fav_count} Favorite", style="yellow")
        if public_count:
            summary.append("   ·   ", style="dim")
            summary.append(f"{public_count} Public", style="green")

    elif resource == "ideas":
        promoted_count = sum(
            1
            for r in records
            if isinstance(r.get("payload"), dict)
            and r["payload"].get("promoted_to_portfolio") is True
        )
        if promoted_count:
            summary.append("   ·   ", style="dim")
            summary.append(f"{promoted_count} Promoted", style="green")

    elif resource == "notes":
        pinned_count = sum(
            1
            for r in records
            if isinstance(r.get("payload"), dict) and r["payload"].get("pinned") is True
        )
        dashboard_count = sum(
            1
            for r in records
            if isinstance(r.get("payload"), dict) and r["payload"].get("dashboard") is True
        )
        if pinned_count:
            summary.append("   ·   ", style="dim")
            summary.append(f"{pinned_count} Pinned", style="yellow")
        if dashboard_count:
            summary.append("   ·   ", style="dim")
            summary.append(f"{dashboard_count} Dashboard", style="cyan")

    elif resource == "journal":
        starred_count = sum(
            1
            for r in records
            if isinstance(r.get("payload"), dict) and r["payload"].get("starred") is True
        )
        kind_counts: dict[str, int] = {}
        for r in records:
            payload = r.get("payload")
            if not isinstance(payload, dict):
                continue
            kind = payload.get("kind")
            if isinstance(kind, str) and kind.strip():
                key = kind.strip()
                kind_counts[key] = kind_counts.get(key, 0) + 1
        if starred_count:
            summary.append("   ·   ", style="dim")
            summary.append(f"★ {starred_count} Starred", style="yellow")
        for key, n in list(sorted(kind_counts.items()))[:3]:
            summary.append("   ·   ", style="dim")
            summary.append(f"{n} {key}", style="cyan")

    elif resource == "expense-spaces":
        currencies = sorted(
            {
                str(r["payload"]["currency"]).strip().upper()
                for r in records
                if isinstance(r.get("payload"), dict)
                and isinstance(r["payload"].get("currency"), str)
                and r["payload"]["currency"].strip()
            }
        )
        if currencies:
            summary.append("   ·   ", style="dim")
            summary.append(", ".join(currencies), style="cyan")

    elif resource == "expense-spaces.entries":
        totals: dict[str, Decimal] = {}
        payees: set[str] = set()
        for r in records:
            payload = r.get("payload")
            if not isinstance(payload, dict):
                continue
            paid_to = payload.get("paid_to")
            if isinstance(paid_to, str) and paid_to.strip():
                payees.add(paid_to.strip().lower())
            raw_amount = payload.get("amount")
            if isinstance(raw_amount, bool) or raw_amount is None:
                continue
            try:
                amount = Decimal(str(raw_amount))
                if not amount.is_finite():
                    continue
            except (InvalidOperation, ValueError):
                continue
            currency = str(payload.get("currency") or "").strip().upper() or "—"
            totals[currency] = totals.get(currency, Decimal(0)) + amount
        for currency, amount in sorted(totals.items()):
            summary.append("   ·   ", style="dim")
            summary.append(f"{currency} {amount:,.2f}", style="cyan")
        if payees:
            n_payees = len(payees)
            summary.append("   ·   ", style="dim")
            summary.append(f"{n_payees} {'payee' if n_payees == 1 else 'payees'}")

    elif resource == "emi-tracker":
        monthly_by_currency: dict[str, Decimal] = {}
        for r in records:
            payload = r.get("payload")
            if not isinstance(payload, dict):
                continue
            status = str(payload.get("status") or "active").strip().lower()
            if status != "active":
                continue
            raw_emi = payload.get("monthly_emi")
            if isinstance(raw_emi, bool) or raw_emi is None:
                continue
            try:
                emi = Decimal(str(raw_emi))
                if not emi.is_finite():
                    continue
            except (InvalidOperation, ValueError):
                continue
            currency = str(payload.get("currency") or "INR").strip().upper()
            monthly_by_currency[currency] = (
                monthly_by_currency.get(currency, Decimal(0)) + emi
            )
        for currency, amount in sorted(monthly_by_currency.items()):
            summary.append("   ·   ", style="dim")
            summary.append(f"{currency} {amount:,.2f}/mo", style="cyan")

    elif resource == "lending":
        open_count = 0
        settled_count = 0
        total_lent = 0
        total_outstanding = 0
        for r in records:
            payload = r.get("payload")
            if not isinstance(payload, dict):
                continue
            principal = payload.get("principal")
            if not isinstance(principal, int) or isinstance(principal, bool):
                continue
            total_lent += principal
            balance = _lending_outstanding(payload)
            if balance is None or balance <= 0:
                settled_count += 1
            else:
                open_count += 1
                total_outstanding += balance
        if open_count:
            summary.append("   ·   ", style="dim")
            summary.append(f"{open_count} open", style="bold yellow")
        if settled_count:
            summary.append("   ·   ", style="dim")
            summary.append(f"{settled_count} settled", style="bold green")
        if total_lent > 0:
            lent_text = format_paise(total_lent)
            if lent_text is not None:
                summary.append("   ·   ", style="dim")
                summary.append(f"Lent {lent_text}", style="cyan")
        if total_outstanding > 0:
            outstanding_text = format_paise(total_outstanding)
            if outstanding_text is not None:
                summary.append("   ·   ", style="dim")
                summary.append(f"Outstanding {outstanding_text}", style="yellow")

    elif resource == "ai-usage":
        totals: dict[str, Decimal] = {}
        total_tokens = 0
        providers: set[str] = set()
        for r in records:
            payload = r.get("payload")
            if not isinstance(payload, dict):
                continue
            provider = payload.get("provider")
            if isinstance(provider, str) and provider.strip():
                providers.add(provider.strip().lower())
            in_tok = payload.get("input_tokens")
            out_tok = payload.get("output_tokens")
            if isinstance(in_tok, int) and not isinstance(in_tok, bool):
                total_tokens += in_tok
            if isinstance(out_tok, int) and not isinstance(out_tok, bool):
                total_tokens += out_tok
            raw_cost = payload.get("cost")
            if isinstance(raw_cost, bool) or raw_cost is None:
                continue
            try:
                cost = Decimal(str(raw_cost))
                if not cost.is_finite():
                    continue
            except (InvalidOperation, ValueError):
                continue
            currency = str(payload.get("currency") or "").strip().upper() or "USD"
            totals[currency] = totals.get(currency, Decimal(0)) + cost
        if total_tokens > 0:
            summary.append("   ·   ", style="dim")
            summary.append(f"{total_tokens:,} tokens", style="cyan")
        for currency, amount in sorted(totals.items()):
            summary.append("   ·   ", style="dim")
            summary.append(f"{currency} {_format_usage_cost(amount)}", style="green")
        if providers:
            shown = ", ".join(sorted(providers)[:3])
            if len(providers) > 3:
                shown += f" +{len(providers) - 3}"
            summary.append("   ·   ", style="dim")
            summary.append(shown, style="dim")

    if filters:
        active = "  ·  ".join(
            f"{table_header_label(k)}={v}" for k, v in sorted(filters.items())
        )
        summary.append(f"\nFilters: {active}", style="dim")
    else:
        summary.append("\nPress enter to inspect · c create · f filter · / search", style="dim")
    return summary


_TITLE_KEYS = ("title", "name", "description", "summary", "headline")


def payload_preview(payload: dict[str, Any]) -> str:
    """One-line human preview of a content payload for a table cell.

    Prefers a human title field; otherwise joins up to three scalar
    `Label: value` pairs. Never emits raw JSON in a cell.
    """
    for key in _TITLE_KEYS:
        value = payload.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    parts: list[str] = []
    for key, value in payload.items():
        if isinstance(value, bool):
            parts.append(f"{human_label(key)}: {'Yes' if value else 'No'}")
        elif isinstance(value, (str, int, float)) and value != "":
            parts.append(f"{human_label(key)}: {value}")
        if len(parts) == 3:
            break
    return " · ".join(parts) if parts else "—"


def _embedded_text(value: str) -> str | None:
    """Detect embedded binary data (data URIs / base64 blobs) and summarize
    them instead of dumping megabytes of base64 into a table cell."""
    text = value.strip()
    if not text:
        return None
    if text.startswith("data:"):
        separator = text.find(",")
        b64 = text[separator + 1 :] if separator != -1 else ""
    elif len(text) > 200 and len(text) % 4 == 0 and _BASE64_RE.fullmatch(text):
        b64 = text
    else:
        return None
    kb = len(b64) * 3 / 4 / 1024
    return f"(embedded file, {kb:,.1f} KB)"


# Whiteboard canvas serialization tails (`whiteboard_note` payloads): a real
# drawing carries hundreds of element objects and dozens of internal
# app-state settings, which would flood the detail table with one junk row
# per object. Summarize each collection as a single human line instead.
_CANVAS_ELEMENT_TAILS = {"elements"}
_CANVAS_STATE_TAILS = {"app_state", "files"}


def _canvas_elements_summary(value: list[Any]) -> str:
    """One human line for a serialized canvas: element count plus a
    shape-type breakdown (presentation only — records keep full payloads)."""
    counts: dict[str, int] = {}
    for item in value:
        if isinstance(item, dict) and isinstance(item.get("type"), str) and item["type"].strip():
            shape = item["type"].strip()
            counts[shape] = counts.get(shape, 0) + 1
    total = len(value)
    unit = "element" if total == 1 else "elements"
    if counts:
        ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:4]
        breakdown = ", ".join(f"{n} {shape}" for shape, n in ranked)
        return f"(canvas with {total} {unit}: {breakdown})"
    return f"(canvas with {total} {unit})"


def _canvas_state_summary(tail: str, value: dict[str, Any]) -> str:
    """One human line for the canvas app-state settings or embedded files."""
    if tail == "app_state":
        count = len(value)
        unit = "setting" if count == 1 else "settings"
        return f"(saved canvas state, {count} {unit})"
    total_kb = 0.0
    for item in value.values():
        if not isinstance(item, dict):
            continue
        data = item.get("dataURL")
        if isinstance(data, str):
            separator = data.find(",")
            if separator != -1:
                total_kb += (len(data) - separator - 1) * 3 / 4 / 1024
    count = len(value)
    unit = "file" if count == 1 else "files"
    return f"({count} embedded {unit}, {total_kb:,.1f} KB)"


def _format_exercise_sets(sets: list[Any]) -> str:
    formatted: list[str] = []
    for entry in sets:
        if not isinstance(entry, dict):
            continue
        reps = entry.get("reps")
        weight = entry.get("weight_kg")
        if reps is None:
            continue
        if isinstance(weight, (int, float)) and not isinstance(weight, bool) and weight > 0:
            formatted.append(f"{reps}×{float(weight):g} kg")
        else:
            formatted.append(f"{reps} reps")
    return ", ".join(formatted)


def _entry_summary(item: dict[str, Any]) -> str:
    """One human line for a nested payload object (a vaccination, a visit,
    a lab result): name/title first, then the labeled scalar fields with
    humanized dates. Ids and blobs never appear."""
    parts: list[str] = []
    for key in ("name", "title", "label", "text", "description", "summary", "name_snapshot", "type"):
        value = item.get(key)
        if isinstance(value, str) and value.strip():
            parts.append(value.strip())
            break
    if isinstance(item.get("sets"), list):
        sets_summary = _format_exercise_sets(item["sets"])
        if sets_summary:
            parts.append(sets_summary)
    for key, value in item.items():
        if key in (
            "name",
            "title",
            "label",
            "text",
            "description",
            "summary",
            "name_snapshot",
            "type",
            "id",
            "bill_id",
            "warranty_key",
            "sets",
        ):
            continue
        if key == "frequency_khz" and isinstance(value, (int, float)) and not isinstance(value, bool):
            parts.append(f"{float(value):g} kHz")
        elif isinstance(value, bool):
            parts.append(f"{human_label(key)}: {'Yes' if value else 'No'}")
        elif isinstance(value, str) and is_dateish_key(key):
            parts.append(human_date(value))
        elif isinstance(value, (str, int, float)) and str(value).strip():
            text = str(value)
            if _embedded_text(text) is None and len(text) < 60:
                parts.append(f"{human_label(key)}: {text}")
    subcategories = item.get("subcategories")
    if isinstance(subcategories, list) and subcategories:
        sub_names = [
            str(sub["name"]).strip()
            for sub in subcategories
            if isinstance(sub, dict)
            and isinstance(sub.get("name"), str)
            and sub["name"].strip()
        ]
        if sub_names:
            shown = ", ".join(sub_names[:4])
            if len(sub_names) > 4:
                shown = f"{shown}, +{len(sub_names) - 4} more"
            parts.append(f"Subcategories: {shown}")
    return " · ".join(parts) or "—"


def field_rows(key: str, value: Any) -> list[tuple[str, str]]:
    """Display-ready rows for one record field: embedded data summarized,
    empty values dropped, nested dicts flattened with dotted keys, lists of
    objects expanded into numbered human lines, scalars humanized."""
    if value in (None, ""):
        return []
    tail = key.split(".")[-1]
    if value and isinstance(value, list) and tail in _CANVAS_ELEMENT_TAILS:
        return [(key, _canvas_elements_summary(value))]
    if value and isinstance(value, dict) and tail in _CANVAS_STATE_TAILS:
        return [(key, _canvas_state_summary(tail, value))]
    if isinstance(value, dict):
        data = value.get("data")
        if isinstance(data, str) and (embedded := _embedded_text(data)):
            filename = value.get("filename")
            if isinstance(filename, str) and filename.strip():
                inner = embedded.strip("()")
                return [(key, f"(embedded file: {filename.strip()}, {inner.removeprefix('embedded file, ')})")]
            return [(key, embedded)]
        rows: list[tuple[str, str]] = []
        for sub_key, sub_value in value.items():
            rows.extend(field_rows(f"{key}.{sub_key}", sub_value))
        return rows
    if isinstance(value, list):
        if not value:
            return []
        if all(isinstance(item, dict) for item in value):
            return [
                (f"{key}_{index}", _entry_summary(item))
                for index, item in enumerate(value, 1)
            ]
        return [(key, ", ".join(_scalar_text(item) for item in value))]
    if isinstance(value, str) and (embedded := _embedded_text(value)):
        return [(key, embedded)]
    return [(key, human_value(key, value))]


def _scalar_text(value: Any) -> str:
    if isinstance(value, bool):
        return "Yes" if value else "No"
    if isinstance(value, (str, int, float)):
        return str(value)
    return json.dumps(value, default=str)


def humanize_server_error(error: Any) -> str:
    """A server error as a user would want to read it: message and hint in
    human vocabulary, `{field, message}` validation details rendered as
    lines — never raw JSON — with the raw code kept as a dim tail for bug
    reports."""
    code = getattr(error, "code", "")
    message = getattr(error, "message", None) or str(error)
    lines = [message]
    hint = getattr(error, "hint", None)
    if hint:
        lines.append(str(hint))
    details = getattr(error, "details", None)
    field_lines = _field_lines(details)
    if field_lines:
        lines.extend(field_lines[:8])
    text = "\n".join(lines)
    if code:
        text = f"{text}\n(server code: {code})"
    return text


def _field_lines(details: Any) -> list[str]:
    """`{field, message|problem}` validation details — list or single dict —
    as `field: message` lines. Fields keep their raw names so they map back
    to the form the user was filling in."""
    items: list[Any] = (
        details
        if isinstance(details, list)
        else [details]
        if isinstance(details, dict)
        else []
    )
    out: list[str] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        message = item.get("message") or item.get("problem")
        if not message:
            continue
        field = str(item.get("field") or item.get("path") or "")
        out.append(f"{field}: {message}" if field else str(message))
    return out


def _format_lending_repayment(item: dict[str, Any]) -> str:
    parts: list[str] = []
    amount_text = format_paise(item.get("amount"))
    if amount_text is not None:
        parts.append(amount_text)
    paid_on = item.get("paid_on")
    if isinstance(paid_on, str) and paid_on.strip():
        parts.append(human_date(paid_on))
    note = item.get("note")
    if isinstance(note, str) and note.strip():
        parts.append(note.strip())
    return " · ".join(parts) or "—"


def detail_rows(record: dict[str, Any]) -> list[tuple[str, str]]:
    """Display-ready ``(label key, text)`` rows for the detail table:
    `payload` dicts flatten to one row per field (`payload.title`), embedded
    files and lists render as human summaries, empty values and
    machine-only fields are skipped — never a raw JSON blob."""
    is_lending = record.get("module_type") == "lending_loan"
    rows: list[tuple[str, str]] = []
    for key, value in record.items():
        if key in MACHINE_KEYS:
            continue
        if isinstance(value, dict):
            for sub_key, sub_value in value.items():
                row_key = f"{key}.{sub_key}"
                if is_lending and row_key == "payload.principal":
                    formatted = format_paise(sub_value)
                    if formatted is not None:
                        rows.append((row_key, formatted))
                        continue
                if (
                    is_lending
                    and row_key == "payload.repayments"
                    and isinstance(sub_value, list)
                ):
                    for index, item in enumerate(sub_value, 1):
                        if isinstance(item, dict):
                            rows.append(
                                (f"{row_key}_{index}", _format_lending_repayment(item))
                            )
                    continue
                rows.extend(field_rows(row_key, sub_value))
            continue
        rows.extend(field_rows(key, value))
    return rows
