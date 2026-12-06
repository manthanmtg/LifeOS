"""LifeosApp — the top-level Textual application.

One server handle (AppContext) is built in ``ui.run_tui``; screens reach
the server only through ``ui.data``. Network work runs in thread workers
and posts results back to the UI thread, so a slow server never freezes
the interface. Errors map to toasts, the offline banner, or the
token-rejected screen — never a raw traceback, never a silent success.
"""

from __future__ import annotations

from typing import Any

from textual import work
from textual.app import App
from textual.reactive import reactive

from ..errors import CompatibilityError, LocalError, ServerError, TransportError
from .context import AppContext
from .data import fetch_catalog, is_token_error
from .screens.dashboard import DashboardScreen
from .screens.human import human_label, humanize_server_error
from .screens.system import HelpScreen, TokenRejectedScreen
from .widgets.statusbar import StatusBar


class LifeosApp(App):
    """The `lifeos tui` application."""

    TITLE = "LifeOS CLI"
    SUB_TITLE = "interactive client"

    BINDINGS = [
        ("q", "quit", "Quit"),
        ("?", "help", "Keys"),
        ("ctrl+r", "refresh", "Refresh"),
    ]

    CSS = """
    Screen {
        background: $surface;
    }
    #statusbar {
        dock: bottom;
        height: 1;
        background: $surface-darken-1;
        color: $text-muted;
    }
    #statusbar.offline {
        background: $surface-darken-1;
        color: $text;
    }
    """

    catalog: reactive[dict[str, Any] | None] = reactive(None)
    offline: reactive[bool] = reactive(False)

    def __init__(self, ctx: AppContext) -> None:
        super().__init__()
        self.ctx = ctx
        self._catalog_error: BaseException | None = None
        self._offline_message: str | None = None

    # ------------------------------------------------------------------
    # Boot & catalog loading

    def on_mount(self) -> None:
        self.push_screen(DashboardScreen())
        self.load_catalog()
        self._sync_status_bars()

    @work(thread=True, group="catalog", exclusive=True)
    def load_catalog(self) -> None:
        """Fetch capabilities off the UI thread."""
        try:
            catalog = fetch_catalog(self.ctx)
        except (ServerError, TransportError, CompatibilityError) as error:
            self.call_from_thread(self._catalog_failed, error)
        except Exception as error:  # unexpected: surface it, never crash-loop
            self.call_from_thread(self._catalog_failed, error)
        else:
            self.call_from_thread(self._catalog_loaded, catalog)

    def _catalog_loaded(self, catalog: dict[str, Any]) -> None:
        self._catalog_error = None
        self.set_offline(False)
        self.catalog = catalog

    def _catalog_failed(self, error: BaseException) -> None:
        self._catalog_error = error
        if isinstance(error, TransportError):
            self.set_offline(True, str(error))
            self.notify(
                "Connection failed. Press ctrl+r to retry.",
                title="offline",
                severity="warning",
            )
        elif is_token_error(error):
            self.push_screen(TokenRejectedScreen(error))
        else:
            self._notify_error(error)

    # ------------------------------------------------------------------
    # Error presentation helpers

    def _notify_error(self, error: BaseException) -> None:
        if isinstance(error, ServerError):
            title = human_label(str(error.code))
            body = humanize_server_error(error)
        elif isinstance(error, LocalError):
            title = "Client error"
            body = str(error)
        else:
            # Never dump an unexpected exception's raw text into a toast.
            title = "Something went wrong"
            body = (
                f"Unexpected {type(error).__name__}. Press ctrl+r to retry;"
                " if it repeats, check the server or re-login."
            )
        self.notify(body, title=title, severity="error", timeout=8)

    # ------------------------------------------------------------------
    # Offline banner propagation

    def set_offline(self, offline: bool, message: str | None = None) -> None:
        self.offline = offline
        self._offline_message = message if offline else None
        self._sync_status_bars()

    def _sync_status_bars(self) -> None:
        # Every screen in the stack carries a StatusBar; sync them all so
        # background screens never come back with a stale banner.
        for screen in self.screen_stack:
            for bar in screen.query(StatusBar):
                bar.set_state(self.offline, self._offline_message)

    # ------------------------------------------------------------------
    # Global bindings

    def action_help(self) -> None:
        self.push_screen(HelpScreen())

    def action_refresh(self) -> None:
        screen = self.screen
        self.load_catalog()
        if isinstance(screen, DashboardScreen):
            # watch_catalog re-populates the dashboard when data arrives.
            self.catalog = None
            self.notify("Refreshing…", title="refresh", timeout=2)
        else:
            reload = getattr(screen, "reload", None)
            if callable(reload):
                reload()
                self.notify("Refreshing…", title="refresh", timeout=2)
            else:
                self.notify(
                    "Nothing to refresh here.", title="refresh", timeout=2
                )

    def watch_catalog(self, catalog: dict[str, Any] | None) -> None:
        screen = self.screen
        if isinstance(screen, DashboardScreen):
            screen.populate(catalog, self._catalog_error)

    # ------------------------------------------------------------------
    # Navigation helpers used by screens

    def open_records(self, resource: str, entry: dict[str, Any]) -> None:
        from .screens.records import RecordsScreen

        self.push_screen(RecordsScreen(resource, entry))

    def notify_error(self, error: BaseException) -> None:
        self._notify_error(error)
