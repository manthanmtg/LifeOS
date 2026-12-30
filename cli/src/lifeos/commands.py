"""Command implementations: capability lookup, typed flags, generic JSON.

Grammar owned by ``main.py``:
    lifeos auth login|status|logout
    lifeos modules
    lifeos describe RESOURCE [ACTION]
    lifeos list|get|create|update|delete RESOURCE [ID]
    lifeos run RESOURCE ACTION [ID]

Business rules and persistence stay in TypeScript on the server; this
module maps typed flags (for the Expenses adapter) and generic
``--input FILE|-`` JSON onto the wire contract. Arbitrary resource names are
parsed as data so a newer server's generic JSON actions work with this
client. Catalog values are never turned into executable shell commands.
"""

from __future__ import annotations

import json
import os
import sys
from typing import Any

from . import bca, insurance_files, output
from .auth import Credentials
from .errors import LocalError, ServerError

# ---------------------------------------------------------------------------
# Typed Expenses flags -> wire field names (ExpenseSchema).
# ---------------------------------------------------------------------------

EXPENSE_FLAGS: dict[str, tuple[str, str]] = {
    "--amount": ("amount", "number"),
    "--currency": ("currency", "string"),
    "--description": ("description", "string"),
    "--category": ("category", "string"),
    "--date": ("date", "string"),
    "--account": ("account", "string"),
    "--merchant": ("merchant", "string"),
    "--subcategory": ("subcategory", "string"),
    "--type": ("type", "string"),
    "--receipt-url": ("receipt_url", "string"),
    "--tag": ("tags", "repeat-string"),
}

WISHLIST_FLAGS: dict[str, tuple[str, str]] = {
    "--title": ("title", "string"),
    "--description": ("description", "string"),
    "--occasion": ("occasion", "string"),
    "--target-date": ("target_date", "string"),
    "--budget": ("budget", "nonneg-number"),
    "--currency": ("currency", "string"),
    "--archived": ("is_archived", "boolean"),
}

WISHLIST_ITEM_FLAGS: dict[str, tuple[str, str]] = {
    "--title": ("title", "string"),
    "--list-id": ("list_id", "string"),
    "--list-name": ("list_name", "string"),
    "--create-list": ("create_list_if_missing", "boolean"),
    "--status": ("status", "string"),
    "--priority": ("priority", "string"),
    "--category": ("category", "string"),
    "--price": ("price", "nonneg-number"),
    "--target-price": ("target_price", "nonneg-number"),
    "--currency": ("currency", "string"),
    "--purchased-price": ("purchased_price", "nonneg-number"),
    "--purchased-at": ("purchased_at", "string"),
    "--target-date": ("target_date", "string"),
    "--url": ("url", "string"),
    "--image-url": ("image_url", "string"),
    "--store": ("store", "string"),
    "--recipient": ("recipient", "string"),
    "--notes": ("notes", "string"),
    "--tag": ("tags", "repeat-string"),
}

RAIN_AREA_FLAGS: dict[str, tuple[str, str]] = {
    "--name": ("name", "string"),
    "--location": ("location", "string"),
    "--description": ("description", "string"),
    "--active": ("is_active", "boolean"),
}

RAIN_ENTRY_FLAGS: dict[str, tuple[str, str]] = {
    "--area-id": ("area_id", "string"),
    "--amount": ("rainfall_amount", "nonneg-number"),
    "--unit": ("rainfall_unit", "string"),
    "--date": ("date", "string"),
    "--source": ("source", "string"),
    "--notes": ("notes", "string"),
}

BOOKSHELF_FLAGS: dict[str, tuple[str, str]] = {
    "--title": ("title", "string"),
    "--author": ("author", "string"),
    "--status": ("status", "string"),
    "--current-page": ("current_page", "nonneg-int"),
    "--total-pages": ("total_pages", "pos-int"),
    "--rating": ("rating", "pos-int"),
    "--isbn": ("isbn", "string"),
    "--cover-url": ("cover_url", "string"),
    "--started-at": ("started_at", "string"),
    "--finished-at": ("finished_at", "string"),
    "--summary": ("summary", "string"),
    "--notes": ("notes", "string"),
    "--tag": ("tags", "repeat-string"),
}

HEALTH_FLAGS: dict[str, tuple[str, str]] = {
    "--name": ("name", "string"),
    "--type": ("type", "string"),
    "--relation": ("relation", "string"),
    "--date-of-birth": ("date_of_birth", "string"),
    "--blood-group": ("blood_group", "string"),
    "--gender": ("gender", "string"),
    "--emergency-contact": ("emergency_contact", "string"),
    "--insurance-info": ("insurance_info", "string"),
    "--allergy": ("allergies", "repeat-string"),
    "--notes": ("notes", "string"),
    "--tag": ("tags", "repeat-string"),
}

WHITEBOARD_FLAGS: dict[str, tuple[str, str]] = {
    "--name": ("name", "string"),
    "--description": ("description", "string"),
    "--color": ("color_label", "string"),
    "--favorite": ("is_favorite", "boolean"),
    "--tag": ("tags", "repeat-string"),
}

COMPASS_FLAGS: dict[str, tuple[str, str]] = {
    "--title": ("title", "string"),
    "--status": ("status", "string"),
    "--priority": ("priority", "string"),
    "--target-date": ("target_date", "string"),
    "--description": ("description", "string"),
    "--tag": ("category_tags", "repeat-string"),
}

COMPASS_MOVE_FLAGS: dict[str, tuple[str, str]] = {
    "--status": ("status", "string"),
}

IDEAS_FLAGS: dict[str, tuple[str, str]] = {
    "--title": ("title", "string"),
    "--description": ("description", "string"),
    "--notes": ("notes", "string"),
    "--category": ("category", "string"),
    "--status": ("status", "string"),
    "--priority": ("priority", "string"),
    "--promoted": ("promoted_to_portfolio", "boolean"),
    "--promoted-at": ("promoted_at", "string"),
    "--tag": ("tags", "repeat-string"),
}

READING_FLAGS: dict[str, tuple[str, str]] = {
    "--url": ("url", "string"),
    "--title": ("title", "string"),
    "--source-domain": ("source_domain", "string"),
    "--priority": ("priority", "string"),
    "--type": ("type", "string"),
    "--read": ("is_read", "boolean"),
    "--read-at": ("read_at", "string"),
    "--notes": ("notes", "string"),
    "--tag": ("tags", "repeat-string"),
}

TODO_FLAGS: dict[str, tuple[str, str]] = {
    "--title": ("title", "string"),
    "--notes": ("notes", "string"),
    "--priority": ("priority", "string"),
    "--due-date": ("due_date", "string"),
    "--completed": ("completed", "boolean"),
    "--completed-at": ("completed_at", "string"),
    "--order": ("order", "nonneg-int"),
}

HABITS_FLAGS: dict[str, tuple[str, str]] = {
    "--name": ("name", "string"),
    "--description": ("description", "string"),
    "--frequency": ("frequency", "string"),
    "--target-count": ("target_count", "pos-int"),
    "--color": ("color", "string"),
}

HABIT_DATE_FLAGS: dict[str, tuple[str, str]] = {
    "--date": ("date", "string"),
}

HABIT_SETTINGS_FLAGS: dict[str, tuple[str, str]] = {
    "--default-frequency": ("defaultFrequency", "string"),
    "--default-target": ("defaultTarget", "pos-int"),
    "--week-start-mon": ("weekStartMon", "boolean"),
    "--heatmap-months": ("heatmapMonths", "pos-int"),
}

JOURNAL_FLAGS: dict[str, tuple[str, str]] = {
    "--date": ("date", "string"),
    "--title": ("title", "string"),
    "--body": ("body", "string"),
    "--kind": ("kind", "string"),
    "--mood": ("mood", "string"),
    "--place": ("place", "string"),
    "--tag": ("tags", "repeat-string"),
    "--starred": ("starred", "boolean"),
}

PEOPLE_FLAGS: dict[str, tuple[str, str]] = {
    "--name": ("name", "string"),
    "--relationship": ("relationship", "string"),
    "--phone": ("phone", "string"),
    "--email": ("email", "string"),
    "--company": ("company", "string"),
    "--role": ("role", "string"),
    "--birthday": ("birthday", "string"),
    "--favorite": ("is_favorite", "boolean"),
    "--last-contacted": ("last_contacted", "string"),
    "--notes": ("notes", "string"),
    "--interest": ("interests", "repeat-string"),
    "--tag": ("tags", "repeat-string"),
}

BLOG_FLAGS: dict[str, tuple[str, str]] = {
    "--title": ("title", "string"),
    "--slug": ("slug", "string"),
    "--content": ("content", "string"),
    "--content-file": ("content", "markdown-file"),
    "--excerpt": ("excerpt", "string"),
    "--cover-image-alt": ("cover_image_alt", "string"),
    "--status": ("status", "string"),
    "--published-at": ("published_at", "string"),
    "--cover-image-url": ("cover_image_url", "string"),
    "--reading-time": ("estimated_reading_time", "pos-int"),
    "--seo-description": ("seo_description", "string"),
    "--tag": ("tags", "repeat-string"),
}

BLOG_VISIBILITY_FLAGS: dict[str, tuple[str, str]] = {
    "--public": ("public", "boolean"),
}

MAINTENANCE_FLAGS: dict[str, tuple[str, str]] = {
    "--name": ("name", "string"),
    "--description": ("description", "string"),
    "--category": ("category", "string"),
    "--service-type": ("service_type", "string"),
    "--frequency-months": ("frequency_months", "pos-int"),
    "--last-completed": ("last_completed", "string"),
    "--next-due": ("next_due", "string"),
    "--estimated-cost": ("estimated_cost", "nonneg-number"),
    "--currency": ("currency", "string"),
    "--priority": ("priority", "string"),
    "--status": ("status", "string"),
    "--recurring": ("is_recurring", "boolean"),
    "--reminder-enabled": ("reminder_enabled", "boolean"),
    "--notes": ("notes", "string"),
    "--tag": ("tags", "repeat-string"),
}

CROP_HISTORY_FLAGS: dict[str, tuple[str, str]] = {
    "--crop-id": ("crop_id", "string"),
    "--schedule-period": ("schedule_period", "string"),
    "--notes": ("notes", "string"),
}

CROP_HISTORY_PERIOD_FLAGS: dict[str, tuple[str, str]] = {
    "--crop-id": ("crop_id", "string"),
    "--schedule-period": ("schedule_period", "string"),
}

CROP_HISTORY_RENAME_FLAGS: dict[str, tuple[str, str]] = {
    "--crop-id": ("crop_id", "string"),
    "--new-crop-id": ("new_crop_id", "string"),
    "--name": ("name", "string"),
}

PORTFOLIO_FLAGS: dict[str, tuple[str, str]] = {
    "--full-name": ("full_name", "string"),
    "--hero-title": ("hero_title", "string"),
    "--sub-headline": ("sub_headline", "string"),
    "--bio": ("bio", "string"),
    "--skill": ("skills", "repeat-string"),
    "--available-for-hire": ("available_for_hire", "boolean"),
}

RECURRING_EXPENSE_FLAGS: dict[str, tuple[str, str]] = {
    "--name": ("name", "string"),
    "--cost": ("cost", "number"),
    "--currency": ("currency", "string"),
    "--cycle": ("billing_cycle", "string"),
    "--next-renewal": ("next_renewal_date", "string"),
    "--category": ("category", "string"),
    "--url": ("url", "string"),
    "--active": ("is_active", "boolean"),
    "--auto-post": ("auto_post", "boolean"),
    "--notes": ("notes", "string"),
}

EXPENSE_SPACES_FLAGS: dict[str, tuple[str, str]] = {
    "--name": ("name", "string"),
    "--description": ("description", "string"),
    "--currency": ("currency", "string"),
    "--number-format": ("number_format", "string"),
    "--status": ("status", "string"),
}

EXPENSE_SPACE_ENTRY_FLAGS: dict[str, tuple[str, str]] = {
    "--space-id": ("space_id", "string"),
    "--amount": ("amount", "number"),
    "--description": ("description", "string"),
    "--paid-to": ("paid_to", "string"),
    "--category-id": ("category_id", "string"),
    "--subcategory-id": ("subcategory_id", "string"),
    "--date": ("date", "string"),
    "--payment-method": ("payment_method", "string"),
    "--reference": ("reference", "string"),
    "--notes": ("notes", "string"),
    "--tag": ("tags", "repeat-string"),
}

EMI_TRACKER_FLAGS: dict[str, tuple[str, str]] = {
    "--title": ("title", "string"),
    "--lender": ("lender_name", "string"),
    "--category": ("category", "string"),
    "--currency": ("currency", "string"),
    "--principal": ("principal", "number"),
    "--tenure-months": ("tenure_months", "pos-int"),
    "--interest-type": ("interest_type", "string"),
    "--rate": ("annual_interest_rate", "nonneg-number"),
    "--monthly-emi": ("monthly_emi", "number"),
    "--start-date": ("start_date", "string"),
    "--due-day": ("due_day_of_month", "pos-int"),
    "--status": ("status", "string"),
}

LENDING_FLAGS: dict[str, tuple[str, str]] = {
    "--borrower-id": ("borrower_id", "string"),
    "--principal": ("principal", "pos-int"),
    "--lent-on": ("lent_on", "string"),
    "--due-on": ("due_on", "string"),
    "--note": ("note", "string"),
}

ANALYTICS_FLAGS: dict[str, tuple[str, str]] = {
    "--path": ("path", "string"),
    "--module": ("module", "string"),
    "--action": ("action", "string"),
    "--label": ("label", "string"),
    "--value": ("value", "nonneg-number"),
    "--device-type": ("device_type", "string"),
    "--is-admin": ("is_admin", "boolean"),
}

SHOPPING_LIST_FLAGS: dict[str, tuple[str, str]] = {
    "--title": ("title", "string"),
    "--completed": ("is_completed", "boolean"),
    "--notes": ("notes", "string"),
}

AI_USAGE_FLAGS: dict[str, tuple[str, str]] = {
    "--provider": ("provider", "string"),
    "--model": ("model", "string"),
    "--input-tokens": ("input_tokens", "nonneg-int"),
    "--output-tokens": ("output_tokens", "nonneg-int"),
    "--cache-read-tokens": ("cache_read_tokens", "nonneg-int"),
    "--cache-write-tokens": ("cache_write_tokens", "nonneg-int"),
    "--num-requests": ("num_requests", "nonneg-int"),
    "--cost": ("cost", "nonneg-number"),
    "--currency": ("currency", "string"),
    "--date": ("date", "string"),
    "--bucket-width": ("bucket_width", "string"),
    "--api-key-label": ("api_key_label", "string"),
    "--session-label": ("session_label", "string"),
    "--synced": ("synced", "boolean"),
    "--notes": ("notes", "string"),
}

AI_USAGE_PROVIDER_SUMMARIES_FLAGS: dict[str, tuple[str, str]] = {
    "--active-only": ("active_only", "boolean"),
}

AI_USAGE_LIMITS_FLAGS: dict[str, tuple[str, str]] = {
    "--provider-id": ("provider_id", "string"),
}

AI_USAGE_SYNC_FLAGS: dict[str, tuple[str, str]] = {
    "--provider-id": ("provider_id", "string"),
    "--days": ("days", "pos-int"),
}

VEHICLE_FLAGS: dict[str, tuple[str, str]] = {
    "--name": ("name", "string"),
    "--make": ("make", "string"),
    "--model": ("model", "string"),
    "--year": ("year", "pos-int"),
    "--registration": ("registration_number", "string"),
    "--fuel-type": ("fuel_type", "string"),
    "--odometer": ("odometer_reading", "nonneg-int"),
    "--odometer-unit": ("odometer_unit", "string"),
    "--next-service-due": ("next_service_due", "string"),
    "--notes": ("notes", "string"),
}

SLIDES_FLAGS: dict[str, tuple[str, str]] = {
    "--title": ("title", "string"),
    "--description": ("description", "string"),
    "--deck-format": ("format", "string"),
    "--visibility": ("visibility", "string"),
    "--author": ("author", "string"),
    "--topic": ("topic", "string"),
    "--deck-url": ("deck_url", "string"),
    "--tag": ("tags", "repeat-string"),
}

SLIDES_LINK_FLAGS: dict[str, tuple[str, str]] = {
    "--deck-url": ("deck_url", "string"),
    "--deck-format": ("format", "string"),
    "--embed-enabled": ("embed_enabled", "boolean"),
}

SLIDES_VISIBILITY_FLAGS: dict[str, tuple[str, str]] = {
    "--visibility": ("visibility", "string"),
}

BILLS_FLAGS: dict[str, tuple[str, str]] = {
    "--name": ("name", "string"),
    "--bill-date": ("bill_date", "string"),
    "--amount": ("amount", "nonneg-number"),
    "--currency": ("currency", "string"),
    "--folder-id": ("folder_id", "string"),
    "--description": ("description", "string"),
    "--notes": ("notes", "string"),
    "--tag": ("tags", "repeat-string"),
}

BILL_FOLDERS_FLAGS: dict[str, tuple[str, str]] = {
    "--name": ("name", "string"),
    "--parent-id": ("parent_id", "string"),
    "--color": ("color", "string"),
}

WARRANTY_FLAGS: dict[str, tuple[str, str]] = {
    "--name": ("name", "string"),
    "--category": ("category", "string"),
    "--brand": ("brand", "string"),
    "--model": ("model", "string"),
    "--serial-number": ("serial_number", "string"),
    "--seller": ("seller", "string"),
    "--location": ("location", "string"),
    "--purchase-date": ("purchase_date", "string"),
    "--purchase-price": ("purchase_price", "nonneg-number"),
    "--order-number": ("order_number", "string"),
    "--currency": ("currency", "string"),
    "--ownership": ("ownership_status", "string"),
    "--notes": ("notes", "string"),
}

BINGE_FLAGS: dict[str, tuple[str, str]] = {
    "--title": ("title", "string"),
    "--type": ("type", "string"),
    "--status": ("status", "string"),
    "--rating": ("rating", "pos-int"),
    "--genre": ("genre", "string"),
    "--platform": ("platform", "string"),
    "--year": ("year", "pos-int"),
    "--poster-url": ("poster_url", "string"),
    "--recommended-by": ("recommended_by", "string"),
    "--rewatched": ("rewatched", "boolean"),
    "--rewatch-count": ("rewatch_count", "nonneg-int"),
    "--current-season": ("current_season", "pos-int"),
    "--current-episode": ("current_episode", "pos-int"),
    "--total-seasons": ("total_seasons", "pos-int"),
    "--notes": ("notes", "string"),
}

FITNESS_FLAGS: dict[str, tuple[str, str]] = {
    "--date": ("date", "string"),
    "--activity": ("activity", "string"),
    "--title": ("title", "string"),
    "--duration": ("duration_minutes", "number"),
    "--distance": ("distance_km", "number"),
    "--notes": ("notes", "string"),
}

FITNESS_BCA_FLAGS = bca.FLAGS

FITNESS_WEIGH_IN_FLAGS: dict[str, tuple[str, str]] = {
    "--date": ("date", "string"),
    "--weight-kg": ("weight_kg", "number"),
    "--notes": ("notes", "string"),
}

REMINDER_FLAGS: dict[str, tuple[str, str]] = {
    "--title": ("title", "string"),
    "--due-at": ("due_at", "string"),
    "--notes": ("notes", "string"),
    "--repeat": ("repeat", "string"),
    "--flagged": ("flagged", "boolean"),
    "--notify": ("notify", "boolean"),
    "--alert-offset-minutes": ("alert_offsets_minutes", "repeat-nonneg-int"),
    "--repeat-alert-minutes": ("repeat_alert_minutes", "pos-int"),
    "--channel-id": ("channel_ids", "repeat-string"),
}

INSURANCE_NOMINEES = {"--nominee": ("nominees", "repeat-nominee")}
INSURANCE_FLAGS = {
    "--lic-plan": ("licPlan", "string"),
    "--term-type": ("termType", "string"),
    "--paying-years": ("payingYears", "nonneg-int"),
    "--waiting-years": ("waitingYears", "nonneg-int"),
    "--prior-payments": ("priorPayments", "nonneg-int"),
    "--payout-every": ("payoutEvery", "nonneg-int"),
    "--payout-amount": ("payoutAmount", "nonneg-number"),
    **INSURANCE_NOMINEES,
    "--name": ("name", "string"),
    "--insurer": ("insurer", "string"),
    "--category": ("category", "string"),
    "--number": ("number", "string"),
    "--holder": ("holder", "string"),
    "--insured": ("insured", "string"),
    "--contact": ("contact", "string"),
    "--notes": ("notes", "string"),
    "--document": ("document", "string"),
    "--currency": ("currency", "string"),
    "--cover": ("cover", "nonneg-number"),
    "--premium": ("premium", "nonneg-number"),
    "--frequency": ("frequency", "string"),
    "--start": ("start", "string"),
    "--expiry": ("expiry", "string"),
    "--maturity": ("maturity", "string"),
    "--benefit": ("benefit", "nonneg-number"),
    "--first-due": ("firstDue", "string"),
    "--pay-until": ("payUntil", "string"),
    "--archived": ("archived", "boolean"),
    "--notify": ("notify", "boolean"),
}
INSURANCE_PAYMENT = {
    "--amount": ("amount", "number"),
    "--due": ("due", "string"),
    "--paid": ("paid", "string"),
    "--reference": ("reference", "string"),
}
INSURANCE_CLAIM = {
    "--title": ("title", "string"),
    "--date": ("date", "string"),
    "--status": ("status", "string"),
    "--amount": ("amount", "number"),
    "--received": ("received", "nonneg-number"),
    "--follow-up": ("followUp", "string"),
    "--reference": ("reference", "string"),
    "--notes": ("notes", "string"),
}
INSURANCE_INDEX = {"--index": ("index", "nonneg-int")}
INSURANCE_PAGE = {"--limit": ("limit", "pos-int"), "--cursor": ("cursor", "string")}
INSURANCE_SCOPE = {"--as-of": ("asOf", "string"), "--currency": ("currency", "string")}
INSURANCE_RANGE = {
    **INSURANCE_PAGE,
    "--from": ("from", "string"),
    "--to": ("to", "string"),
    "--currency": ("currency", "string"),
}

RESOURCE_FLAG_MAP: dict[str, dict[str, tuple[str, str]]] = {
    "expenses": EXPENSE_FLAGS,
    "binge": BINGE_FLAGS,
    "fitness": FITNESS_FLAGS,
    "fitness.bca": FITNESS_BCA_FLAGS,
    "fitness.weigh-ins": FITNESS_WEIGH_IN_FLAGS,
    "wishlist": WISHLIST_FLAGS,
    "wishlist.items": WISHLIST_ITEM_FLAGS,
    "rain-tracker": RAIN_AREA_FLAGS,
    "rain-tracker.entries": RAIN_ENTRY_FLAGS,
    "bookshelf": BOOKSHELF_FLAGS,
    "health": HEALTH_FLAGS,
    "whiteboard": WHITEBOARD_FLAGS,
    "compass": COMPASS_FLAGS,
    "habits": HABITS_FLAGS,
    "journal": JOURNAL_FLAGS,
    "notes": {
        "--name": ("name", "string"),
        "--body": ("body", "string"),
        "--tag": ("tags", "repeat-string"),
        "--pinned": ("pinned", "boolean"),
        "--dashboard": ("dashboard", "boolean"),
    },
    "ideas": IDEAS_FLAGS,
    "reading": READING_FLAGS,
    "todo": TODO_FLAGS,
    "people": PEOPLE_FLAGS,
    "blog": BLOG_FLAGS,
    "maintenance": MAINTENANCE_FLAGS,
    "reminders": REMINDER_FLAGS,
    "crop-history": CROP_HISTORY_FLAGS,
    "portfolio": PORTFOLIO_FLAGS,
    "recurring-expenses": RECURRING_EXPENSE_FLAGS,
    "expense-spaces": EXPENSE_SPACES_FLAGS,
    "expense-spaces.entries": EXPENSE_SPACE_ENTRY_FLAGS,
    "emi-tracker": EMI_TRACKER_FLAGS,
    "lending": LENDING_FLAGS,
    "analytics": ANALYTICS_FLAGS,
    "shopping-list": SHOPPING_LIST_FLAGS,
    "ai-usage": AI_USAGE_FLAGS,
    "vehicle": VEHICLE_FLAGS,
    "slides": SLIDES_FLAGS,
    "bills": BILLS_FLAGS,
    "bills.folders": BILL_FOLDERS_FLAGS,
    "warranty": WARRANTY_FLAGS,
    "insurance": INSURANCE_FLAGS,
}

RUN_FLAG_MAP: dict[tuple[str, str], dict[str, tuple[str, str]]] = {
    ("insurance", "document-categories"): {},
    ("insurance", "documents"): {
        "--category": ("category", "string"),
        "--search": ("search", "string"),
    },
    ("insurance", "view-document"): {
        "--document-id": ("documentId", "string"),
    },
    ("insurance", "download-document"): {
        "--document-id": ("documentId", "string"),
        "--output": ("output", "string"),
    },
    ("insurance", "upload-document"): {
        "--file": ("file", "string"),
        "--name": ("name", "string"),
        "--category": ("category", "string"),
    },
    ("insurance", "add-link"): {
        "--name": ("name", "string"),
        "--url": ("url", "string"),
        "--category": ("category", "string"),
    },
    ("insurance", "update-document"): {
        "--document-id": ("documentId", "string"),
        "--name": ("name", "string"),
        "--category": ("category", "string"),
        "--url": ("url", "string"),
    },
    ("insurance", "delete-document"): {
        "--document-id": ("documentId", "string"),
    },
    ("insurance", "create-category"): {
        "--name": ("name", "string"),
    },
    ("insurance", "rename-category"): {
        "--category": ("category", "string"),
        "--name": ("name", "string"),
    },
    ("insurance", "delete-category"): {
        "--category": ("category", "string"),
    },
    ("insurance", "set-nominees"): INSURANCE_NOMINEES,
    ("insurance", "timeline"): {"--as-of": ("asOf", "string")},
    ("insurance", "summary"): INSURANCE_SCOPE,
    ("insurance", "schedule"): {
        **INSURANCE_RANGE,
        **INSURANCE_SCOPE,
        "--kind": ("kind", "string"),
    },
    ("insurance", "claims"): {**INSURANCE_RANGE, "--status": ("status", "string")},
    ("insurance", "payments"): INSURANCE_RANGE,
    ("insurance", "nominees"): {**INSURANCE_PAGE, "--search": ("search", "string")},
    ("insurance", "destinations"): {"--event": ("event", "string")},
    ("insurance", "record-payment"): INSURANCE_PAYMENT,
    ("insurance", "update-payment"): {**INSURANCE_PAYMENT, **INSURANCE_INDEX},
    ("insurance", "delete-payment"): INSURANCE_INDEX,
    ("insurance", "add-claim"): INSURANCE_CLAIM,
    ("insurance", "update-claim"): {**INSURANCE_CLAIM, **INSURANCE_INDEX},
    ("insurance", "delete-claim"): INSURANCE_INDEX,
    ("reminders", "complete"): {"--timezone": ("timezone", "string")},
    ("reminders", "snooze"): {"--minutes": ("minutes", "pos-int"), "--until": ("until", "string")},
    ("habits", "check-in"): HABIT_DATE_FLAGS,
    ("habits", "undo-check-in"): HABIT_DATE_FLAGS,
    ("habits", "metrics"): HABIT_DATE_FLAGS,
    ("habits", "settings-update"): HABIT_SETTINGS_FLAGS,
    ("compass", "move"): COMPASS_MOVE_FLAGS,
    ("notes", "append"): {"--text": ("text", "string")},
    ("blog", "set-visibility"): BLOG_VISIBILITY_FLAGS,
    ("crop-history", "lock-period"): CROP_HISTORY_PERIOD_FLAGS,
    ("crop-history", "unlock-period"): CROP_HISTORY_PERIOD_FLAGS,
    ("crop-history", "rename-crop"): CROP_HISTORY_RENAME_FLAGS,
    ("slides", "link"): SLIDES_LINK_FLAGS,
    ("slides", "set-visibility"): SLIDES_VISIBILITY_FLAGS,
    ("ai-usage", "provider-summaries"): AI_USAGE_PROVIDER_SUMMARIES_FLAGS,
    ("ai-usage", "limits"): AI_USAGE_LIMITS_FLAGS,
    ("ai-usage", "sync"): AI_USAGE_SYNC_FLAGS,
}


def flag_map_for(resource: str, action: str) -> dict[str, tuple[str, str]] | None:
    """Return typed flags for (resource, action), or None for JSON-only actions."""
    if action in ("create", "update"):
        return RESOURCE_FLAG_MAP.get(resource)
    return RUN_FLAG_MAP.get((resource, action))

# Destructive grammar verbs.
DESTRUCTIVE_VERBS = {"delete"}

# Actions that need the observed version (validated against the catalog).
VERSIONED_ACTIONS = {"update", "delete"}


def parse_decimal_amount(text: str) -> float:
    """Parse CLI amount text with Decimal and validate finite positivity."""
    from decimal import Decimal, InvalidOperation

    try:
        value = Decimal(text.strip())
    except InvalidOperation as error:
        raise LocalError(2, f"Invalid amount: {text!r}") from error
    if not value.is_finite():
        raise LocalError(2, f"Amount must be finite: {text!r}")
    if value <= 0:
        raise LocalError(2, "Amount must be greater than 0.")
    result = float(value)
    if result <= 0 or result in (float("inf"), float("-inf")):
        raise LocalError(2, "Amount must be a positive finite number.")
    return result


def parse_nonneg_number(text: str) -> float:
    """Parse CLI number text with Decimal and validate non-negative finiteness."""
    from decimal import Decimal, InvalidOperation

    try:
        value = Decimal(text.strip())
    except InvalidOperation as error:
        raise LocalError(2, f"Invalid number: {text!r}") from error
    if not value.is_finite():
        raise LocalError(2, f"Number must be finite: {text!r}")
    if value < 0:
        raise LocalError(2, "Number cannot be negative.")
    result = float(value)
    if result in (float("inf"), float("-inf")):
        raise LocalError(2, "Number must be finite.")
    return result


def parse_bool_flag(text: str) -> bool:
    """Parse CLI boolean text (`true`/`false`)."""
    normalized = text.strip().lower()
    if normalized in ("true", "1", "yes"):
        return True
    if normalized in ("false", "0", "no"):
        return False
    raise LocalError(2, f"Invalid boolean value: {text!r} (use true or false).")


def parse_pos_int(text: str) -> int:
    """Parse a positive integer flag value."""
    raw = text.strip()
    if not raw or (raw[0] == "+" and len(raw) == 1):
        raise LocalError(2, f"Invalid integer: {text!r}")
    try:
        value = int(raw, 10)
    except ValueError as error:
        raise LocalError(2, f"Invalid integer: {text!r}") from error
    if value <= 0:
        raise LocalError(2, "Integer must be greater than 0.")
    return value


def parse_nonneg_int(text: str) -> int:
    """Parse a non-negative integer flag value."""
    raw = text.strip()
    if not raw or (raw[0] == "+" and len(raw) == 1):
        raise LocalError(2, f"Invalid integer: {text!r}")
    try:
        value = int(raw, 10)
    except ValueError as error:
        raise LocalError(2, f"Invalid integer: {text!r}") from error
    if value < 0:
        raise LocalError(2, "Integer cannot be negative.")
    return value


def load_input_object(spec: str | None) -> dict[str, Any] | None:
    """Load ``--input FILE`` or ``--input -`` as a JSON object."""
    if spec is None:
        return None
    if spec == "-":
        raw = sys.stdin.read()
    else:
        try:
            with open(spec, encoding="utf-8") as handle:
                raw = handle.read()
        except OSError as error:
            raise LocalError(2, f"Cannot read input file: {error}") from error
    return _parse_json_object(raw, spec)


def _parse_json_object(raw: str, source: str) -> dict[str, Any]:
    try:
        parsed = json.loads(raw, object_pairs_hook=_reject_duplicate_keys)
    except json.JSONDecodeError as error:
        raise LocalError(2, f"{source}: invalid JSON: {error}") from error
    if not isinstance(parsed, dict):
        raise LocalError(2, f"{source}: input must be a JSON object.")
    return parsed


def _reject_duplicate_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise LocalError(2, f"Duplicate JSON key: {key}")
        result[key] = value
    return result


def parse_bca_field(field: str, kind: str, text: str) -> Any:
    """Normalize an explicit terminal field. JSON input never resolves local paths."""
    if kind == "bca-report":
        return bca.report(text)
    if kind == "signed-number":
        return bca.signed_number(field, text)
    if kind == "bca-json":
        expected = dict if field == "segments" else list
        try:
            value = json.loads(text, object_pairs_hook=_reject_duplicate_keys)
            if isinstance(value, expected):
                json.dumps(value, allow_nan=False)
                return value
        except (ValueError, RecursionError):
            pass
        raise LocalError(
            2, f"Invalid JSON {('object' if expected is dict else 'array')} for {bca.option(field)}.",
            hint=f"Example: {bca.EXAMPLES[field]}",
        )
    if kind in ("number", "nonneg-number"):
        try:
            return parse_decimal_amount(text) if kind == "number" else parse_nonneg_number(text)
        except LocalError as error:
            constraint = "positive" if kind == "number" else "non-negative"
            raise LocalError(2, f"{bca.option(field)} needs a {constraint} finite number.") from error
    return text


def build_input(
    resource: str,
    action: str,
    flags: dict[str, list[str]],
    input_spec: str | None,
) -> dict[str, Any] | None:
    """Merge typed flags and generic JSON input; reject mixed modes."""
    typed = None
    if (
        resource == "blog"
        and "--content-file" in flags
        and (input_spec is not None or "--content" in flags)
    ):
        raise LocalError(2, "--content-file cannot be combined with --content or --input.")
    flag_map = flag_map_for(resource, action)
    if flag_map:
        unmapped = [flag for flag in flags if flag not in flag_map]
        if unmapped:
            describe_target = (
                resource if action in ("create", "update") else f"{resource} {action}"
            )
            raise LocalError(
                2,
                f"Unknown option(s): {', '.join(unmapped)}. "
                f"Run `lifeos describe {describe_target}` for the typed flags.",
            )
        typed = {}
        for flag, values in flags.items():
            mapping = flag_map.get(flag)
            if mapping is None:
                continue
            field, kind = mapping
            if resource == "fitness.bca":
                if len(values) != 1:
                    raise LocalError(2, f"{flag} needs exactly one value.")
                typed[field] = parse_bca_field(field, kind, values[0])
            elif kind == "repeat-nominee":
                if not values or len(values) % 3:
                    raise LocalError(2, "--nominee takes NAME RELATION SHARE for each person.")
                typed[field] = [
                    {"name": name, "relation": relation, "share": parse_decimal_amount(share)}
                    for name, relation, share in zip(
                        values[::3], values[1::3], values[2::3], strict=True
                    )
                ]
            elif kind == "repeat-nonneg-int":
                if not values:
                    raise LocalError(2, f"{flag} needs one or more integers.")
                typed[field] = [parse_nonneg_int(value) for value in values]
            elif kind == "repeat-string":
                typed[field] = values
            elif kind == "markdown-file":
                if len(values) != 1:
                    raise LocalError(2, "--content-file must be given exactly once.")
                try:
                    if values[0] == "-":
                        raw = sys.stdin.buffer.read(4_000_001)
                    else:
                        with open(values[0], "rb") as file:
                            raw = file.read(4_000_001)
                    if len(raw) > 4_000_000:
                        raise LocalError(2, "Markdown file exceeds 4,000,000 bytes.")
                    body = raw.decode("utf-8")
                    if len(body.encode("utf-16-le")) // 2 > 1_000_000:
                        raise LocalError(2, "Markdown exceeds 1,000,000 UTF-16 code units.")
                    typed[field] = body
                except (OSError, UnicodeError) as error:
                    raise LocalError(2, f"Could not read Markdown file: {error}") from error
            elif kind == "number":
                if len(values) != 1:
                    raise LocalError(2, f"{flag} must be given exactly once.")
                typed[field] = parse_decimal_amount(values[0])
            elif kind == "nonneg-number":
                if len(values) != 1:
                    raise LocalError(2, f"{flag} must be given exactly once.")
                typed[field] = parse_nonneg_number(values[0])
            elif kind == "pos-int":
                if len(values) != 1:
                    raise LocalError(2, f"{flag} must be given exactly once.")
                typed[field] = parse_pos_int(values[0])
            elif kind == "nonneg-int":
                if len(values) != 1:
                    raise LocalError(2, f"{flag} must be given exactly once.")
                typed[field] = parse_nonneg_int(values[0])
            elif kind == "boolean":
                if len(values) != 1:
                    raise LocalError(2, f"{flag} must be given exactly once.")
                typed[field] = parse_bool_flag(values[0])
            else:
                if len(values) != 1:
                    raise LocalError(2, f"{flag} must be given exactly once.")
                typed[field] = values[0]

    generic = load_input_object(input_spec)
    if resource == "fitness.bca" and generic is not None:
        try:
            json.dumps(generic, allow_nan=False)
        except ValueError as error:
            raise LocalError(2, "Use finite numbers in the scan JSON.") from error

    if flag_map is None and flags:
        raise LocalError(
            2,
            "Unknown options for a generic JSON action; use --input only.",
        )
    if resource == "fitness.bca" and typed and generic is not None and typed.keys() == {"attachment"}:
        if "attachment" in generic:
            raise LocalError(2, "Choose either --report or attachment in --input.")
        return {**generic, **typed}
    if typed and generic is not None:
        raise LocalError(
            2,
            "Mixed input modes: use typed flags or --input, not both.",
        )
    if typed is not None and action == "update" and not typed and generic is None:
        raise LocalError(2, "Provide at least one field to update.")
    return generic if generic is not None else typed


def _schema_usage_type(prop: Any) -> str:
    """Render a JSON-Schema property as a short usage placeholder."""
    if not isinstance(prop, dict):
        return "<value>"
    enum = prop.get("enum")
    if isinstance(enum, list) and enum:
        return "<" + "|".join(str(value) for value in enum) + ">"
    kind = prop.get("type")
    if isinstance(kind, list):
        kind = kind[0] if kind else None
    if kind == "number":
        return "<number>"
    if kind == "integer":
        return "<int>"
    if kind == "boolean":
        return "<bool>"
    if kind == "array":
        return "<value>"
    return "<text>"


def _schema_field_usage(
    resource: str,
    field: str,
    props: dict[str, Any],
    field_to_flag: dict[str, str],
    repeatable: set[str],
) -> str:
    flag = field_to_flag.get(field) or "--" + field.replace("_", "-")
    if resource == "insurance" and field == "nominees":
        return "--nominee NAME RELATION SHARE (repeatable)"
    if resource == "fitness.bca":
        if field == "attachment":
            return "--report FILE"
        if field in bca.EXAMPLES:
            return f"{flag} <JSON>"
    placeholder = _schema_usage_type(props.get(field))
    return f"{flag} {placeholder} (repeatable)" if field in repeatable else f"{flag} {placeholder}"


def missing_input_error(
    verb: str,
    resource: str,
    action_entry: dict[str, Any],
) -> LocalError:
    """Build the actionable "this mutation needs input" error.

    Uses the action's inputSchema (required/properties), the typed flag map
    for the resource, and a catalog example when available, so the error
    names the fields instead of just the input modes.
    """
    schema = action_entry.get("inputSchema")
    required: list[str] = []
    props: dict[str, Any] = {}
    if isinstance(schema, dict):
        if isinstance(schema.get("required"), list):
            required = [str(field) for field in schema["required"]]
        if isinstance(schema.get("properties"), dict):
            props = schema["properties"]

    flag_map = flag_map_for(resource, verb) or {}
    field_to_flag = {field: flag for flag, (field, _kind) in flag_map.items()}
    repeatable = {
        field for field, kind in flag_map.values() if kind in ("repeat-string", "repeat-nonneg-int")
    }

    if flag_map:
        lines = [f"`{verb}` on `{resource}` needs input: provide typed flags or --input FILE|-."]
    else:
        lines = [f"`{verb}` on `{resource}` needs input."]

    if required and flag_map:
        lines.append(
            "Required: "
            + ", ".join(
                _schema_field_usage(resource, f, props, field_to_flag, repeatable) for f in required
            )
        )
    elif required:
        lines.append("Required fields: " + ", ".join(required))

    optional = [field for field in props if field not in required]
    if optional and flag_map:
        flagged_optional = [field for field in optional if field in field_to_flag]
        if flagged_optional:
            lines.append(
                "Optional: "
                + ", ".join(
                    _schema_field_usage(resource, f, props, field_to_flag, repeatable)
                    for f in flagged_optional
                )
            )
        if len(flagged_optional) < len(optional):
            lines.append(
                f"Additional nested/JSON fields supported via `lifeos {verb} {resource} --input FILE|-`."
            )

    if not flag_map:
        lines.append(f"Send a JSON object: `lifeos {verb} {resource} --input FILE|-`")

    for example in action_entry.get("examples") or []:
        command = example.get("command")
        if command:
            lines.append(f"Example: {command}")
            break
    lines.append(f"Full field list: `lifeos describe {resource} {verb}`")
    return LocalError(2, "\n".join(lines))


def filters_from_args(
    declared: list[str],
    pairs: list[tuple[str, str]],
) -> dict[str, str]:
    """Validate repeatable --filter key=value against the descriptor."""
    result: dict[str, str] = {}
    for key, value in pairs:
        if declared and key not in declared:
            raise LocalError(
                2,
                f"Unknown filter {key!r}; declared filters: {', '.join(declared)}",
            )
        if key in result:
            raise LocalError(2, f"Filter {key!r} repeated.")
        result[key] = value
    return result


# ---------------------------------------------------------------------------
# Catalog access
# ---------------------------------------------------------------------------


def fetch_capabilities(client) -> dict[str, Any]:
    with output.spinner("Loading capabilities…"):
        envelope = client.request("GET", "/capabilities")
    if not isinstance(envelope, dict) or envelope.get("success") is not True:
        raise ServerError(
            code="INTERNAL_ERROR",
            message="Capabilities request failed.",
            status=500,
        )
    output.require_envelope_success(envelope)
    return envelope["data"]


def find_resource(catalog: dict[str, Any], resource: str) -> dict[str, Any] | None:
    for entry in catalog.get("resources", []):
        if entry.get("name") == resource:
            return entry
    return None


def find_action(resource_entry: dict[str, Any] | None, action: str) -> dict[str, Any] | None:
    if resource_entry is None:
        return None
    for entry in resource_entry.get("actions", []):
        if entry.get("name") == action:
            return entry
    return None


# ---------------------------------------------------------------------------
# Headless / interactive guards
# ---------------------------------------------------------------------------


def is_headless() -> bool:
    return not sys.stdin.isatty() or not sys.stdout.isatty()


def require_yes(args: Any, destructive: bool) -> None:
    """--yes is required for destructive commands when redirected."""
    if not destructive:
        return
    if getattr(args, "yes", False):
        return
    if is_headless():
        raise LocalError(
            2,
            "Refusing a destructive command without --yes while input or output is redirected.",
        )
    answer = input("Proceed? Type 'yes' to confirm: ")
    if answer.strip().lower() != "yes":
        raise LocalError(2, "Aborted by the user.")


def resolve_version_for_mutation(
    client,
    resource: str,
    resource_entry: dict[str, Any],
    action: str,
    record_id: str | None,
    args: Any,
    input_version: str | None = None,
) -> str | None:
    """Use the observed version; interactive users may fetch and confirm.

    The version may arrive as an explicit --version flag or as a `version`
    key inside the --input JSON (popped by the caller); both satisfy the
    headless requirement.
    """
    action_entry = find_action(resource_entry, action)
    requires = bool(action_entry and action_entry.get("requiresVersion"))
    if not requires:
        return getattr(args, "version", None)

    explicit = getattr(args, "version", None)
    if explicit:
        return explicit
    if isinstance(input_version, str) and input_version:
        return input_version
    if is_headless():
        raise LocalError(
            2,
            f"`{action}` requires an explicit --version (or a `version` key "
            "inside --input) in headless mode.",
            hint="Run `lifeos get " + resource + " ID` to obtain the version.",
        )
    if not record_id:
        raise LocalError(2, f"`{action}` requires a record id.")
    envelope = client.request("GET", f"/resources/{resource}/get", query={"id": record_id})
    data = (envelope.get("data") or {}) if isinstance(envelope, dict) else {}
    observed = data.get("version")
    if not observed:
        raise LocalError(2, "The server did not return a version token.")
    _confirm(
        f"{action} {resource} {record_id} at version {observed[:12]}...",
    )
    return observed


def _confirm(message: str) -> None:
    if is_headless():
        # Confirmation alone never grants write access; headless requires --yes.
        raise LocalError(
            2,
            "Confirmation requires a terminal or explicit --yes.",
        )
    answer = input(f"{message} Proceed? Type 'yes' to confirm: ")
    if answer.strip().lower() != "yes":
        raise LocalError(2, "Aborted by the user.")


# ---------------------------------------------------------------------------
# Command handlers
# ---------------------------------------------------------------------------


def cmd_modules(args, client) -> int:
    catalog = fetch_capabilities(client)
    if output.is_machine_output(getattr(args, "format", None)):
        modules = catalog.get("modules", [])
        output.emit_json_success({"success": True, "data": modules})
        return 0
    rows = [
        {
            "slug": module.get("slug"),
            "status": module.get("status"),
            "reason": module.get("reason"),
        }
        for module in catalog.get("modules", [])
    ]
    output.render_table(rows, ["slug", "status", "reason"])
    return 0


def cmd_describe(args, client) -> int:
    catalog = fetch_capabilities(client)
    resource_name = args.resource
    entry = find_resource(catalog, resource_name)
    if entry is None:
        names = [r.get("name") for r in catalog.get("resources", [])]
        raise LocalError(
            2,
            f"Unknown resource {resource_name!r}.",
            hint=f"Known resources: {', '.join(str(n) for n in names)}",
        )
    actions = entry.get("actions", [])
    if getattr(args, "action", None):
        action = find_action(entry, args.action)
        if action is None:
            raise LocalError(
                2,
                f"Unknown action {args.action!r} for {resource_name!r}.",
                hint=f"Actions: {', '.join(a.get('name', '') for a in actions)}",
            )
        actions = [action]

    if output.is_machine_output(getattr(args, "format", None)):
        output.emit_json_success(
            {"success": True, "data": {"resource": entry["name"], "actions": actions}}
        )
        return 0

    from . import render

    if render.wants_rich():
        render.rich_describe(entry, actions)
        return 0

    sys.stdout.write(f"{entry['name']} — {entry.get('summary', '')}\n")
    sys.stdout.write(f"owner: {entry.get('owner')}\n\n")
    for action in actions:
        state = action.get("state", "available")
        sys.stdout.write(f"  {action.get('name')}  [{state}]  {action.get('method')}\n")
        if state != "available":
            sys.stdout.write(f"    reason: {action.get('reason')}\n")
        if action.get("uiHint"):
            sys.stdout.write(f"    ui: {action['uiHint']}\n")
        requires = []
        if action.get("requiresId"):
            requires.append("ID")
        if action.get("requiresParentId"):
            requires.append("--parent-id ID")
        if action.get("requiresVersion"):
            requires.append("--version VERSION")
        if action.get("requiresConfirmation"):
            requires.append("--yes when scripted")
        if requires:
            sys.stdout.write(f"    requires: {', '.join(requires)}\n")
        filters = action.get("filters") or []
        if filters:
            sys.stdout.write("    filters: " + ", ".join(f.get("name", "") for f in filters) + "\n")
        if action.get("inputSchema"):
            sys.stdout.write("    input: JSON object (see --input FILE)\n")
        describe_flag_map = flag_map_for(
            str(entry.get("name") or ""), str(action.get("name") or "")
        )
        if describe_flag_map:
            flag_names = ", ".join(describe_flag_map.keys())
            sys.stdout.write(f"    flags: {flag_names}\n")
        for example in action.get("examples") or []:
            sys.stdout.write(f"    example: {example.get('command')}\n")
    return 0


def cmd_list(args, client) -> int:
    resource = args.resource
    catalog = fetch_capabilities(client)
    entry = find_resource(catalog, resource)
    action_entry = find_action(entry, "list") if entry else None
    # Unknown resources fall through to the server so its catalog can
    # answer with RESOURCE_UNKNOWN and the closest names.
    if entry is not None and (action_entry is None or action_entry.get("state") != "available"):
        state = (action_entry or {}).get("state", "unknown")
        raise ServerError(
            code="ACTION_PLANNED" if state == "planned" else "ACTION_NOT_ELIGIBLE",
            message=(action_entry or {}).get("reason") or f"{resource} list is not available.",
            status=501 if state == "planned" else 422,
            resource=resource,
            action="list",
            hint=(action_entry or {}).get("uiHint"),
        )
    declared = [f.get("name", "") for f in action_entry.get("filters", [])] if action_entry else []
    filters = filters_from_args(declared, list(getattr(args, "filter", []) or []))
    query: dict[str, str] = {**filters}
    if getattr(args, "limit", None):
        query["limit"] = str(args.limit)
    if getattr(args, "cursor", None):
        query["cursor"] = args.cursor
    with output.spinner(f"Listing {resource}…"):
        envelope = client.request("GET", f"/resources/{resource}/list", query=query)
    columns = action_entry.get("tableColumns") or ["id"] if action_entry else ["id"]
    output.print_list_result(
        envelope, columns, getattr(args, "format", None), resource=resource
    )
    return 0


def cmd_get(args, client) -> int:
    resource = args.resource
    with output.spinner(f"Fetching {resource} {args.id}…"):
        envelope = client.request("GET", f"/resources/{resource}/get", query={"id": args.id})
    if getattr(args, "body_only", False):
        if resource != "blog" or getattr(args, "format", None) is not None:
            raise LocalError(2, "--body-only is Blog-only and cannot be combined with --format.")
        output.require_envelope_success(envelope)
        data = envelope.get("data") or {}
        body = (data.get("payload") or {}).get("content")
        if not isinstance(body, str):
            raise LocalError(2, "The server did not return a Markdown body.")
        sys.stdout.buffer.write(body.encode("utf-8"))
        return 0
    from . import render

    if resource == "blog" and getattr(args, "format", None) is None and render.wants_rich():
        output.require_envelope_success(envelope)
        render.rich_blog(envelope.get("data") or {})
        return 0
    output.print_record_result(envelope, getattr(args, "format", None))
    return 0


def _build_body(
    args,
    resource: str,
    action: str,
    record_id: str | None,
    version: str | None,
    input_obj: dict[str, Any] | None,
) -> dict[str, Any]:
    body: dict[str, Any] = {}
    if record_id:
        body["id"] = record_id
    if getattr(args, "parent_id", None):
        body["parentId"] = args.parent_id
    if version:
        body["version"] = version
    if input_obj is not None:
        body["input"] = input_obj
    return body


def cmd_mutate(args, client, verb: str) -> int:
    """create / update / delete."""
    resource = args.resource
    catalog = fetch_capabilities(client)
    entry = find_resource(catalog, resource)
    action_entry = find_action(entry, verb) if entry else None
    if entry is not None and (action_entry is None or action_entry.get("state") != "available"):
        state = (action_entry or {}).get("state", "unknown")
        raise ServerError(
            code="ACTION_PLANNED" if state == "planned" else "ACTION_NOT_ELIGIBLE",
            message=(action_entry or {}).get("reason") or f"{resource} {verb} is not available.",
            status=501 if state == "planned" else 422,
            resource=resource,
            action=verb,
            hint=(action_entry or {}).get("uiHint"),
        )
    # Unknown resources fall through to the server (RESOURCE_UNKNOWN).

    record_id = getattr(args, "id", None)
    if action_entry and action_entry.get("requiresId") and not record_id:
        raise LocalError(2, f"`{verb}` requires a record id.")
    if (
        action_entry
        and action_entry.get("requiresParentId")
        and not getattr(args, "parent_id", None)
    ):
        raise LocalError(2, f"`{verb}` requires --parent-id.")

    # Build input first so a `version` key inside --input can satisfy the
    # headless version requirement (strict server schemas reject it there,
    # so it is popped and sent as the body version instead).
    input_obj = None
    if verb in ("create", "update"):
        input_obj = build_input(
            resource, verb, dict(getattr(args, "flags", {}) or {}), getattr(args, "input", None)
        )
        if resource == "fitness.bca" and verb == "create" and input_obj:
            missing = [key for key in ("date", "weight_kg") if key not in input_obj]
            if missing:
                raise LocalError(
                    2, "Missing scan fields: " + ", ".join(missing),
                    hint="Supply --date YYYY-MM-DD and --weight-kg KG or both keys in --input.",
                )
        if action_entry and action_entry.get("inputSchema") and not input_obj:
            raise missing_input_error(verb, resource, action_entry)

    input_version = None
    if isinstance(input_obj, dict) and "version" in input_obj:
        input_version = input_obj.pop("version")

    version = resolve_version_for_mutation(
        client, resource, entry, verb, record_id, args, input_version
    )
    require_yes(args, verb in DESTRUCTIVE_VERBS)

    body = _build_body(args, resource, verb, record_id, version, input_obj)
    envelope = client.request("POST", f"/resources/{resource}/{verb}", json_body=body)
    output.print_record_result(envelope, getattr(args, "format", None))
    return 0


def cmd_run(args, client) -> int:
    resource = args.resource
    action = args.action
    catalog = fetch_capabilities(client)
    entry = find_resource(catalog, resource)
    action_entry = find_action(entry, action) if entry else None
    if entry is not None and (action_entry is None or action_entry.get("state") != "available"):
        state = (action_entry or {}).get("state", "unknown")
        raise ServerError(
            code="ACTION_PLANNED" if state == "planned" else "ACTION_NOT_ELIGIBLE",
            message=(action_entry or {}).get("reason")
            or "This action is not available from the CLI.",
            status=501 if state == "planned" else 422,
            resource=resource,
            action=action,
            hint=(action_entry or {}).get("uiHint"),
        )
    # Unknown resources fall through to the server (RESOURCE_UNKNOWN).

    record_id = getattr(args, "id", None)
    if action_entry and action_entry.get("requiresId") and not record_id:
        raise LocalError(2, f"`{action}` requires a record id.")
    if (
        action_entry
        and action_entry.get("requiresParentId")
        and not getattr(args, "parent_id", None)
    ):
        raise LocalError(2, f"`{action}` requires --parent-id.")

    extra_flags = dict(getattr(args, "flags", {}) or {})
    run_flag_map = flag_map_for(resource, action)
    if extra_flags and run_flag_map is None:
        raise LocalError(
            2,
            f"Unknown option(s) for `run`: {', '.join(extra_flags)}. "
            "Use --input FILE|- or --filter KEY VALUE.",
        )

    declared = [
        f.get("name", "") for f in (action_entry.get("filters", []) if action_entry else [])
    ]
    filters = filters_from_args(declared, list(getattr(args, "filter", []) or []))

    if extra_flags:
        input_obj = build_input(resource, action, extra_flags, getattr(args, "input", None))
    else:
        input_obj = load_input_object(getattr(args, "input", None))
    if (
        action_entry
        and action_entry.get("inputSchema")
        and input_obj is None
        and getattr(args, "input", None)
    ):
        raise LocalError(2, "--input must contain a JSON object.")

    input_version = None
    if isinstance(input_obj, dict) and "version" in input_obj:
        input_version = input_obj.pop("version")

    version = resolve_version_for_mutation(
        client, resource, entry, action, record_id, args, input_version
    )

    if (
        run_flag_map is not None
        and action_entry
        and isinstance(action_entry.get("inputSchema"), dict)
        and action_entry["inputSchema"].get("required")
        and input_obj is None
    ):
        raise missing_input_error(action, resource, action_entry)

    if action_entry and action_entry.get("requiresConfirmation"):
        if action_entry.get("inputSchema") and input_obj is None:
            raise missing_input_error(action, resource, action_entry)
        if not getattr(args, "yes", False):
            _confirm(f"{action} {resource}")

    destination = None
    if resource == "insurance":
        destination = insurance_files.prepare(action, input_obj or {}, typed=bool(extra_flags))
    body = _build_body(args, resource, action, record_id, version, input_obj)
    if action_entry and action_entry.get("requiresConfirmation"):
        body["confirmed"] = True
    query = dict(filters)
    path = f"/resources/{resource}/{action}"
    method = action_entry.get("method", "POST") if action_entry else "POST"

    def submit(request_body):
        return client.request(
            method, path, json_body=request_body if method == "POST" else None, query=query
        )

    if resource == "insurance" and action == "upload-document":
        envelope = insurance_files.send_upload(action_entry or {}, body, submit)
    else:
        envelope = submit(body)
    if destination is not None:
        insurance_files.save_download(envelope, destination)
    if action_entry and resource == "insurance" and action_entry.get("outputKind") == "list":
        output.print_list_result(
            envelope, action_entry["tableColumns"], getattr(args, "format", None), resource=resource
        )
        return 0
    output.print_record_result(envelope, getattr(args, "format", None))
    return 0


def cmd_auth_status(
    args,
    client,
    credentials: Credentials,
    generation: str | None,
    mode: str | None,
    expires: str | None,
    token_name: str | None = None,
) -> int:
    rows = [
        {
            "profile": credentials.profile,
            "server": str(credentials.origin),
            "source": credentials.source,
            "token": token_name or "-",
            "mode": mode or "-",
            "generation": generation or "-",
            "expires": expires or "-",
        },
    ]
    if output.is_machine_output(getattr(args, "format", None)):
        output.emit_json_success({"success": True, "data": rows[0]})
        return 0
    output.render_table(
        rows,
        ["profile", "server", "source", "token", "mode", "generation", "expires"],
    )
    return 0


def cmd_auth_logout(args, store, credentials: Credentials | None) -> int:
    if credentials is None:
        sys.stderr.write("No stored credential for this profile.\n")
        return 3
    store.delete(credentials.profile, credentials.origin)
    saved = os.environ.get("LIFEOS_TOKEN")
    sys.stderr.write("Stored credential removed.\n")
    if saved:
        sys.stderr.write(
            "Note: LIFEOS_TOKEN is still set in this environment and will be used again.\n"
        )
    return 0
