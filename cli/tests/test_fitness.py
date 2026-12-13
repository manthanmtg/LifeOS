"""Tests for Fitness CLI typed flags, fuzzy entries, Rich CLI, and TUI presentation."""

from __future__ import annotations

import base64
import io

import pytest
from conftest import VALID_TOKEN
from fake_server import FakeServer
from test_render import tty_stream

from lifeos import commands, fuzzy, output, render
from lifeos.errors import LocalError
from lifeos.http import CliHttpClient
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.form import FormScreen
from lifeos.ui.screens.human import (
    detail_field_label,
    detail_rows,
    human_resource_label,
    record_hero,
    record_title,
    resource_summary,
    rich_cell,
    table_header_label,
)
from lifeos.ui.screens.records import _generic_cells


def test_fitness_typed_flags() -> None:
    workout_input = commands.build_input(
        "fitness",
        "create",
        {
            "--date": ["2026-12-05"],
            "--activity": ["strength"],
            "--title": ["Upper Body Push"],
            "--duration": ["50"],
            "--notes": ["Felt strong"],
        },
        None,
    )
    assert workout_input == {
        "date": "2026-12-05",
        "activity": "strength",
        "title": "Upper Body Push",
        "duration_minutes": 50.0,
        "notes": "Felt strong",
    }

    bca_input = commands.build_input(
        "fitness.bca",
        "create",
        {
            "--date": ["2026-12-05"],
            "--weight-kg": ["76.2"],
            "--device": ["InBody 270"],
            "--body-fat-percent": ["18.4"],
            "--skeletal-muscle-mass-kg": ["34.2"],
            "--bmi": ["23.5"],
        },
        None,
    )
    assert bca_input == {
        "date": "2026-12-05",
        "weight_kg": 76.2,
        "device": "InBody 270",
        "body_fat_percent": 18.4,
        "skeletal_muscle_mass_kg": 34.2,
        "bmi": 23.5,
    }

    weigh_in_input = commands.build_input(
        "fitness.weigh-ins",
        "update",
        {"--weight-kg": ["75.8"], "--notes": ["Morning"]},
        None,
    )
    assert weigh_in_input == {"weight_kg": 75.8, "notes": "Morning"}

    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("fitness", "create", {"--unknown": ["x"]}, None)

    with pytest.raises(LocalError, match="greater than 0"):
        commands.build_input("fitness.weigh-ins", "create", {"--weight-kg": ["0"]}, None)


def test_fitness_bca_missing_input_error_avoids_unmapped_flags() -> None:
    entry = {
        "name": "create",
        "verb": "create",
        "state": "available",
        "inputSchema": {
            "type": "object",
            "required": ["date", "weight_kg"],
            "properties": {
                "date": {"type": "string"},
                "weight_kg": {"type": "number"},
                "device": {"type": "string"},
                "ecw_ratio": {"type": "number"},
                "segments": {"type": "object"},
            },
        },
    }
    text = str(commands.missing_input_error("create", "fitness.bca", entry))
    assert "--date <text>, --weight-kg <number>" in text
    assert "--device <text>" in text
    assert "--ecw-ratio" not in text
    assert "--segments" not in text
    assert "--input FILE|-" in text


def test_fuzzy_includes_fitness_commands() -> None:
    assert any("fitness" in cmd.text for _, cmd in fuzzy.rank_commands("workout"))
    assert any("fitness.bca" in cmd.text for _, cmd in fuzzy.rank_commands("inbody"))
    assert any("fitness.weigh-ins" in cmd.text for _, cmd in fuzzy.rank_commands("weigh"))


def test_fitness_human_presentation_and_rich_cells() -> None:
    assert table_header_label("payload.weight_kg") == "Weight (kg)"
    assert table_header_label("payload.duration_minutes") == "Duration (min)"
    assert table_header_label("payload.distance_km") == "Distance (km)"
    assert table_header_label("payload.body_fat_percent") == "Body fat (%)"
    assert table_header_label("payload.skeletal_muscle_mass_kg") == "SMM (kg)"
    assert table_header_label("payload.bmi") == "BMI"

    assert human_resource_label("fitness") == "Fitness"
    assert human_resource_label("fitness.bca") == "Fitness / BCA"
    assert human_resource_label("fitness.weigh-ins") == "Fitness / Weigh-ins"
    assert (
        detail_field_label("payload.segments.right_arm.lean_kg")
        == "Right arm · Lean (kg)"
    )

    weigh_in_record = {
        "id": "w1",
        "is_public": False,
        "updated_at": "2026-12-05T07:30:00.000Z",
        "payload": {"date": "2026-12-05", "weight_kg": 76.2, "notes": "Morning"},
    }
    assert record_title(weigh_in_record) == "76.2 kg · 5 Dec 2026"

    workout_record = {
        "id": "f1",
        "is_public": False,
        "updated_at": "2026-12-05T18:00:00.000Z",
        "payload": {
            "date": "2026-12-05",
            "activity": "strength",
            "title": "Upper Body",
            "duration_minutes": 50,
            "exercises": [
                {
                    "name": "Bench Press",
                    "sets": [{"reps": 8, "weight_kg": 60}, {"reps": 8, "weight_kg": 65}],
                }
            ],
        },
    }
    workout_hero = record_hero("fitness", workout_record).plain
    assert "Upper Body" in workout_hero
    assert "Strength" in workout_hero
    assert "50 min" in workout_hero

    workout_rows = dict(detail_rows(workout_record))
    assert workout_rows["payload.exercises_1"] == "Bench Press · 8×60 kg, 8×65 kg"

    pdf_b64 = base64.b64encode(b"%PDF-1.4\n" + b"0" * 200).decode("ascii")
    bca_record = {
        "id": "b1",
        "is_public": False,
        "updated_at": "2026-12-05T08:00:00.000Z",
        "payload": {
            "date": "2026-12-05",
            "weight_kg": 76.2,
            "device": "InBody 270",
            "body_fat_percent": 18.4,
            "skeletal_muscle_mass_kg": 34.2,
            "segments": {"right_arm": {"lean_kg": 3.2, "fat_kg": 0.6}},
            "impedance": [{"frequency_khz": 250, "right_arm": 299}],
            "custom_metrics": [{"label": "Hydration", "value": 74, "unit": "%"}],
            "attachment": {
                "filename": "scan.pdf",
                "content_type": "application/pdf",
                "data": pdf_b64,
            },
        },
    }
    bca_hero = record_hero("fitness.bca", bca_record).plain
    assert "76.2 kg · 5 Dec 2026" in bca_hero
    assert "InBody 270" in bca_hero
    assert "18.4% fat" in bca_hero
    assert "34.2 kg SMM" in bca_hero

    bca_rows = dict(detail_rows(bca_record))
    assert bca_rows["payload.impedance_1"] == "250 kHz · Right arm: 299"
    assert "Hydration" in bca_rows["payload.custom_metrics_1"]
    assert bca_rows["payload.attachment"].startswith("(embedded file: scan.pdf, ")

    assert "50 min total" in resource_summary("fitness", [workout_record], {}).plain
    assert "Latest 76.2 kg" in resource_summary("fitness.weigh-ins", [weigh_in_record], {}).plain

    assert _generic_cells(
        workout_record,
        ["id", "payload.date", "payload.activity", "payload.title", "payload.duration_minutes"],
    ) == ["f1", "5 Dec 2026", "strength", "Upper Body", "50"]

    assert rich_cell("payload.activity", "strength", "strength").plain == "Strength"
    assert rich_cell("payload.weight_kg", 76.2, "76.2").plain == "76.2 kg"
    assert rich_cell("payload.duration_minutes", 50, "50").plain == "50 min"
    assert rich_cell("payload.distance_km", 5.5, "5.5").plain == "5.5 km"
    assert rich_cell("payload.body_fat_percent", 18.4, "18.4").plain == "18.4%"

    # TTY Rich table formats human headers/units; piped output stays plain and unescaped.
    rich_stream = tty_stream()
    render.rich_table(
        [["2026-12-05", "strength", "Upper Body", "50"]],
        ["payload.date", "payload.activity", "payload.title", "payload.duration_minutes"],
        stream=rich_stream,
    )
    rich_out = rich_stream.getvalue()
    assert "Duration (min)" in rich_out
    assert "50 min" in rich_out
    assert "Strength" in rich_out

    plain_stream = io.StringIO()
    output.render_table(
        [workout_record],
        ["payload.date", "payload.activity", "payload.title", "payload.duration_minutes"],
        stream=plain_stream,
    )
    plain_out = plain_stream.getvalue()
    assert "\x1b[" not in plain_out
    assert "| payload.date | payload.activity | payload.title | payload.duration_minutes |" in plain_out
    assert "2026-12-05" in plain_out
    assert "strength" in plain_out
    assert "Upper Body" in plain_out
    assert "| 50 " in plain_out


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_fitness() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "fitness",
            "owner": "fitness",
            "actions": [
                {
                    "name": "update",
                    "verb": "update",
                    "method": "POST",
                    "requiresId": True,
                    "requiresVersion": True,
                    "inputSchema": {
                        "type": "object",
                        "properties": {
                            "date": {"type": "string"},
                            "activity": {
                                "enum": [
                                    "strength",
                                    "run",
                                    "cycle",
                                    "walk",
                                    "swim",
                                    "mobility",
                                    "sport",
                                    "other",
                                ]
                            },
                            "duration_minutes": {"type": "number"},
                        },
                    },
                    "state": "available",
                }
            ],
        }
        record = {
            "id": "6933a2f4c1b2e8f9a0b3c4d5",
            "version": "v1-" + "a" * 32,
            "payload": {
                "date": "2026-12-05",
                "activity": "strength",
                "title": "Upper Body",
                "duration_minutes": 50,
            },
        }
        screen = FormScreen("fitness", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "strength|run|" in screen.query_one("#field-activity").placeholder
        assert "(YYYY-MM-DD)" in screen.query_one("#field-date").placeholder
        screen.query_one("#field-duration_minutes").value = "60"
        body = screen._build_body()
        assert body["input"] == {"duration_minutes": 60.0}
