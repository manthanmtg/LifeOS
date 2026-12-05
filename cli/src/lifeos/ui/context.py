"""AppContext: the shared server handle for the TUI.

One client, one profile, one origin — built once in ``ui.run_tui`` and
passed to every screen. The token never enters the context or any UI
state; it lives inside the client's transport only.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass
class AppContext:
    client: Any  # CliHttpClient (or a same-shape test double)
    profile: str
    origin: str
