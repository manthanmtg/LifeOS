"""Body composition scan options shared by the CLI and terminal form."""

from __future__ import annotations

import base64
import math
import textwrap
from pathlib import Path

from .errors import LocalError

# Keep units in the option names. The group order also drives the terminal form.
GROUPS = {
    "Scan": ("date", "weight_kg", "device", "height_cm", "age_years", "gender", "notes"),
    "Composition": (
        "body_fat_percent",
        "skeletal_muscle_mass_kg",
        "body_fat_mass_kg",
        "body_water_l",
        "intracellular_water_l",
        "extracellular_water_l",
        "ecw_ratio",
        "ecw_ratio_recheck",
        "protein_kg",
        "minerals_kg",
        "soft_lean_mass_kg",
        "fat_free_mass_kg",
        "body_cell_mass_kg",
    ),
    "Indices and measurements": (
        "bmi",
        "whr",
        "abdominal_circumference_cm",
        "visceral_fat_level",
        "visceral_fat_area_cm2",
        "visceral_fat_mass_kg",
        "smi",
        "ffmi",
        "asmi",
        "asmi_unit",
        "phase_angle_deg",
    ),
    "Device assessment": (
        "body_type",
        "biological_age_years",
        "obesity_degree_percent",
        "bmr_kcal",
        "tdee_kcal",
        "total_score",
        "upper_body_balance",
        "lower_body_balance",
        "target_weight_kg",
    ),
    "Controls (signed kg)": ("weight_control_kg", "muscle_control_kg", "fat_control_kg"),
}
TEXT_FIELDS = {
    "date",
    "device",
    "gender",
    "notes",
    "asmi_unit",
    "body_type",
    "upper_body_balance",
    "lower_body_balance",
}
EXAMPLES = {
    "segments": '{"right_arm":{"lean_kg":3.2,"fat_kg":0.6}}',
    "impedance": '[{"frequency_khz":50,"right_arm":299,"trunk":24}]',
    "custom_metrics": '[{"label":"Hydration","value":74,"unit":"%"}]',
}
REPORT_TYPES = {
    ".pdf": "application/pdf",
    ".jpeg": "image/jpeg",
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}
MAX_BYTES = 5 * 1024 * 1024


def option(field: str) -> str:
    return "--" + field.replace("_", "-")


def _kind(field: str) -> str:
    if field in TEXT_FIELDS:
        return "string"
    if field in ("weight_kg", "height_cm"):
        return "number"
    if field.endswith("_control_kg"):
        return "signed-number"
    return "nonneg-number"


FLAGS = {option(field): (field, _kind(field)) for group in GROUPS.values() for field in group}
FLAGS.update({option(field): (field, "bca-json") for field in EXAMPLES})
FLAGS["--report"] = ("attachment", "bca-report")


def signed_number(field: str, text: str) -> float:
    try:
        value = float(text)
        if math.isfinite(value):
            return value
    except ValueError:
        pass
    raise LocalError(2, f"{option(field)} needs a finite number.", hint="Use kg, e.g. -2.5.")


def report(filename: str) -> dict[str, str]:
    """Only resolve paths explicitly entered in --report or the TUI file field."""
    try:
        path = Path(filename).expanduser()
        mime = REPORT_TYPES.get(path.suffix.lower())
        if not mime or not path.is_file():
            raise LocalError(2, "Choose a PDF, JPEG, PNG or WebP file with --report.")
        with path.open("rb") as stream:
            data = stream.read(MAX_BYTES + 1)
    except (OSError, RuntimeError, ValueError) as exc:
        raise LocalError(2, "Cannot read --report. Check the path and permissions.") from exc
    if not 0 < len(data) <= MAX_BYTES:
        raise LocalError(2, "Choose a non-empty --report file up to 5 MiB.")
    return {
        "filename": path.name,
        "content_type": mime,
        "data": base64.b64encode(data).decode("ascii"),
    }


def help_text(verb: str) -> str:
    lines = [
        "Body composition scan",
        "  Required: --date YYYY-MM-DD and --weight-kg KG."
        if verb == "create"
        else "  Supply the scan ID and observed --version. Only changed fields are needed.",
        "  Use flags or --input FILE|- (JSON). Add --report FILE to either mode.",
        "  PDF, JPEG, PNG or WebP up to 5 MiB. Enter measurements separately.",
    ]
    for title, fields in GROUPS.items():
        lines.extend(
            [
                "",
                title,
                textwrap.fill(
                    "  ".join(map(option, fields)),
                    width=80,
                    break_on_hyphens=False,
                    initial_indent="  ",
                    subsequent_indent="  ",
                ),
            ]
        )
    lines.extend(["", "Nested measurements (JSON, each replaces the full field)"])
    lines.extend(f"  {option(field)} '{example}'" for field, example in EXAMPLES.items())
    lines.extend(
        [
            "  Regions: right_arm, left_arm, trunk, right_leg, left_leg.",
            "  Use one row per frequency in kHz. Readings are in ohms.",
            "",
            "Examples",
            "  lifeos create fitness.bca --date 2026-12-05 --weight-kg 76.2"
            if verb == "create"
            else '  lifeos update fitness.bca "$id" --version "$version" --fat-control-kg -2',
            "  lifeos create fitness.bca --input scan.json --report scan.pdf --format json"
            if verb == "create"
            else '  lifeos update fitness.bca "$id" --version "$version" --report scan.pdf',
            f"  lifeos describe fitness.bca {verb} --format json",
        ]
    )
    return "\n".join(lines)
