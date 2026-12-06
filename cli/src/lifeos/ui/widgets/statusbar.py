"""Bottom status bar: profile, origin, and the offline banner."""

from __future__ import annotations

from rich.text import Text
from textual.widgets import Static

from lifeos import __version__

from ..context import AppContext
from ..theme import OFFLINE_BANNER_STYLE


class StatusBar(Static):
    """One line: profile@origin + client version on the left, offline banner
    on the right."""

    def __init__(self, ctx: AppContext) -> None:
        super().__init__(id="statusbar")
        self._ctx = ctx
        self._offline = False
        self._message: str | None = None

    def on_mount(self) -> None:
        self._offline = bool(getattr(self.app, "offline", False))
        self._refresh()

    def set_state(self, offline: bool, message: str | None = None) -> None:
        self._offline = offline
        self._message = message
        self._refresh()

    def _refresh(self) -> None:
        left = Text(f" {self._ctx.profile} @ {self._ctx.origin} · lifeos v{__version__} ")
        if self._offline:
            line = Text()
            line.append(left)
            warning = Text(
                " OFFLINE — connection failed, press ctrl+r to retry ",
                style=OFFLINE_BANNER_STYLE,
            )
            line.append(warning)
            self.update(line)
            self.add_class("offline")
        else:
            self.update(left)
            self.remove_class("offline")
