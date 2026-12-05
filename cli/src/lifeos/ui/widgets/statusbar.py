"""Bottom status bar: profile, origin, and the offline banner."""

from __future__ import annotations

from rich.text import Text
from textual.widgets import Static

from ..context import AppContext


class StatusBar(Static):
    """One line: profile@origin on the left, offline banner on the right."""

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
        left = Text(f" {self._ctx.profile} @ {self._ctx.origin} ")
        if self._offline:
            line = Text()
            line.append(left)
            warning = Text(
                " OFFLINE — connection failed, press r to retry ",
                style="bold black on red",
            )
            line.append(warning)
            self.update(line)
            self.add_class("offline")
        else:
            self.update(left)
            self.remove_class("offline")
