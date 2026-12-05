"""`lifeos tui` — the interactive full-screen app.

This package is the only entrypoint to the Textual client. It resolves
credentials exactly like the classic commands, builds one AppContext,
and hands it to every screen. No credential or grammar duplication:
the TUI is a face over the same engine.
"""

from __future__ import annotations

from .. import commands
from ..auth import resolve_credentials, select_profile
from ..errors import EXIT_INTERRUPT, LocalError
from .context import AppContext


def run_tui(args) -> int:
    """Resolve credentials, run the app, and clean up the client."""
    if commands.is_headless():
        raise LocalError(
            2,
            "tui is an interactive command and needs a terminal.",
            hint="Run it in a TTY; use `lifeos modules` when scripting.",
        )
    from .app import LifeosApp

    credentials = resolve_credentials(
        select_profile(getattr(args, "profile", None)),
        getattr(args, "server", None),
    )
    from ..http import CliHttpClient

    client = CliHttpClient(str(credentials.origin), credentials.token)
    try:
        app = LifeosApp(
            AppContext(
                client=client,
                profile=credentials.profile,
                origin=str(credentials.origin),
            )
        )
    except BaseException:
        client.close()
        raise
    try:
        app.run()
    except KeyboardInterrupt:
        return EXIT_INTERRUPT
    finally:
        client.close()
    return 0
