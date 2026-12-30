"""Tests for AI Usage CLI typed flags, Rich/TUI presentation, and fuzzy discovery."""

from __future__ import annotations

from lifeos import fuzzy
from lifeos.commands import build_input, flag_map_for
from lifeos.render import _rich_table_cell
from lifeos.ui.screens.human import (
    record_hero,
    resource_summary,
    table_header_label,
)


def test_ai_usage_typed_flags_cover_usage_fields() -> None:
    payload = build_input(
        "ai-usage",
        "create",
        {
            "--provider": ["openai"],
            "--model": ["gpt-4o"],
            "--input-tokens": ["1200"],
            "--output-tokens": ["300"],
            "--cache-read-tokens": ["250"],
            "--cache-write-tokens": ["50"],
            "--num-requests": ["4"],
            "--cost": ["0.0045"],
            "--currency": ["USD"],
            "--date": ["2026-12-05"],
            "--bucket-width": ["1h"],
            "--api-key-label": ["work-key"],
            "--session-label": ["refactor"],
            "--synced": ["true"],
            "--notes": ["CLI test"],
        },
        None,
    )
    assert payload == {
        "provider": "openai",
        "model": "gpt-4o",
        "input_tokens": 1200,
        "output_tokens": 300,
        "cache_read_tokens": 250,
        "cache_write_tokens": 50,
        "num_requests": 4,
        "cost": 0.0045,
        "currency": "USD",
        "date": "2026-12-05",
        "bucket_width": "1h",
        "api_key_label": "work-key",
        "session_label": "refactor",
        "synced": True,
        "notes": "CLI test",
    }


def test_ai_usage_run_action_typed_flags() -> None:
    assert flag_map_for("ai-usage", "provider-summaries") == {
        "--active-only": ("active_only", "boolean")
    }
    assert flag_map_for("ai-usage", "limits") == {
        "--provider-id": ("provider_id", "string")
    }
    assert flag_map_for("ai-usage", "sync") == {
        "--provider-id": ("provider_id", "string"),
        "--days": ("days", "pos-int"),
    }

    assert build_input(
        "ai-usage", "provider-summaries", {"--active-only": ["true"]}, None
    ) == {"active_only": True}
    assert build_input(
        "ai-usage", "limits", {"--provider-id": ["507f1f77bcf86cd799439011"]}, None
    ) == {"provider_id": "507f1f77bcf86cd799439011"}
    assert build_input(
        "ai-usage",
        "sync",
        {"--days": ["7"], "--provider-id": ["507f1f77bcf86cd799439011"]},
        None,
    ) == {"days": 7, "provider_id": "507f1f77bcf86cd799439011"}


def test_ai_usage_headers_and_rich_synced_cell() -> None:
    assert table_header_label("payload.cache_read_tokens") == "Cache read"
    assert table_header_label("payload.cache_write_tokens") == "Cache write"
    assert table_header_label("payload.num_requests") == "Requests"
    assert table_header_label("payload.bucket_width") == "Bucket"
    assert table_header_label("payload.api_key_label") == "API key"
    assert table_header_label("payload.session_label") == "Session label"

    assert _rich_table_cell("payload.synced", "True", resource="ai-usage").plain == "Yes"
    assert _rich_table_cell("payload.synced", "False", resource="ai-usage").plain == "No"


def test_ai_usage_record_hero_and_resource_summary() -> None:
    synced_record = {
        "module_type": "ai_usage",
        "is_public": False,
        "updated_at": "2026-12-06T00:00:00Z",
        "payload": {
            "provider": "openai",
            "model": "gpt-4o",
            "input_tokens": 1000,
            "output_tokens": 500,
            "cost": 0.0045,
            "currency": "USD",
            "date": "2026-12-05T00:00:00Z",
            "synced": True,
        },
    }
    hero = record_hero("ai-usage", synced_record).plain
    assert "gpt-4o" in hero
    assert "Synced" in hero
    assert "openai" in hero
    assert "USD 0.0045" in hero
    assert "1,500 tokens" in hero
    assert "5 Dec 2026" in hero
    assert "gpt-4o  ·  gpt-4o" not in hero

    manual_record = {
        "module_type": "ai_usage",
        "payload": {
            "provider": "anthropic",
            "model": "claude-3-7-sonnet",
            "input_tokens": 200,
            "output_tokens": 300,
            "cost": 0.02,
            "currency": "USD",
            "synced": False,
        },
    }
    manual_hero = record_hero("ai-usage", manual_record).plain
    assert "Manual" in manual_hero
    assert "USD 0.02" in manual_hero

    summary = resource_summary("ai-usage", [synced_record, manual_record], {}).plain
    assert "2 items" in summary
    assert "2,000 tokens" in summary
    assert "USD 0.0245" in summary
    assert "anthropic, openai" in summary


def test_ai_usage_fuzzy_entries() -> None:
    templates = {command.text for command in fuzzy.COMMANDS}
    assert "lifeos list ai-usage --filter provider <PROVIDER>" in templates
    assert "lifeos list ai-usage --filter synced <BOOL>" in templates
    assert "lifeos run ai-usage limits" in templates
    assert "lifeos run ai-usage sync --days <DAYS>" in templates

    limits_ranked = fuzzy.rank_commands("ai rate limits", fuzzy.COMMANDS)
    assert limits_ranked[0][1].text == "lifeos run ai-usage limits"

    sync_ranked = fuzzy.rank_commands("sync ai usage", fuzzy.COMMANDS)
    assert sync_ranked[0][1].text == "lifeos run ai-usage sync --days <DAYS>"
