"""Entry point: help, version, auth, discovery and the verb grammar.

Help and version work offline. Discovery always uses the selected,
authenticated server. ``run <resource> <action> [id]`` reaches the
eligibility resolver so a rejected operation prints the server's reason
instead of failing invisibly.
"""

from __future__ import annotations

import argparse
import getpass
import sys
from typing import Any

from . import __version__, bca, commands, output
from .auth import (
    CredentialStore,
    read_token_from_stdin,
    resolve_credentials,
    select_profile,
)
from .config import canonical_origin
from .errors import (
    CompatibilityError,
    Interrupted,
    LocalError,
    ServerError,
    TransportError,
)
from .http import CliHttpClient

# Grammar choices for local "did you mean" suggestions (Harness-style).
_SUBCOMMANDS = (
    "auth",
    "modules",
    "describe",
    "list",
    "get",
    "create",
    "update",
    "delete",
    "run",
    "fuzzy",
    "tui",
    "update-self",
)


def _did_you_mean(token: str, choices: tuple[str, ...] = _SUBCOMMANDS) -> str | None:
    import difflib

    matches = difflib.get_close_matches(token, choices, n=1, cutoff=0.5)
    return matches[0] if matches else None


def _hint_for(message: str) -> str:
    """A concrete next step for common argparse failures."""
    lowered = message.lower()
    if "required: id" in lowered:
        return "e.g. `lifeos get expenses <record-id>` — find ids with `lifeos list expenses`."
    if "required" in lowered and "resource" in lowered:
        return "run `lifeos modules` to see available resources."
    if "required" in lowered and "action" in lowered:
        return "run `lifeos describe <resource>` to see available actions."
    if "invalid choice" in lowered:
        return "run `lifeos modules` to list resources and actions."
    if "unrecognized arguments" in lowered:
        return "run `lifeos --help` or `lifeos <command> --help`."
    return ""


class HintArgumentParser(argparse.ArgumentParser):
    """Argparse errors that end with a concrete next step, not just usage."""

    def error(self, message: str) -> None:  # type: ignore[override]
        self.print_usage(sys.stderr)
        text = f"{self.prog}: error: {message}\n"
        lowered = message.lower()
        if "invalid choice" in lowered:
            # Harness-style suggestion: quote the bad value, offer the
            # closest grammar choice.
            import re

            match = re.search(r"invalid choice: '?([^' ]+)'?", lowered)
            if match:
                suggestion = _did_you_mean(match.group(1))
                if suggestion:
                    text += f"\ndid you mean 'lifeos {suggestion}'?\n"
        hint = _hint_for(message)
        if hint:
            text += f"hint: {hint}\n"
        self.exit(2, text)


def build_parser(*, bca_help: bool = False) -> argparse.ArgumentParser:
    # Subcommand-level options use SUPPRESS defaults so a flag given before
    # the subcommand (parsed by the main parser) is not clobbered, and
    # --format json stays global even after the subcommand.
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--format", choices=("table", "json"), default=argparse.SUPPRESS)
    common.add_argument("--profile", default=argparse.SUPPRESS)
    common.add_argument("--server", default=argparse.SUPPRESS)

    parser = HintArgumentParser(
        prog="lifeos",
        description="Command line client for the LifeOS CLI API.",
        parents=[common],
    )
    parser.add_argument("--version", action="version", version=f"lifeos {__version__}")

    sub = parser.add_subparsers(dest="command", required=True, parser_class=HintArgumentParser)

    auth = sub.add_parser("auth", help="Credential management.", parents=[common])
    auth_sub = auth.add_subparsers(dest="auth_command", required=True)
    login = auth_sub.add_parser(
        "login",
        help="Validate and store a token (--browser local, --device remote).",
        parents=[common],
        usage="%(prog)s --server URL [--token-stdin | --browser | --device]",
        epilog=(
            "example: echo <token> | lifeos auth login --token-stdin "
            "--server https://life.example\n"
            "same machine: lifeos auth login --browser --server https://life.example\n"
            "cloud machine: lifeos auth login --device --server https://life.example\n"
            "(--browser delivers over loopback; --device shows a short code to "
            "approve inside LifeOS from any browser)"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    login.add_argument(
        "--token-stdin",
        action="store_true",
        help="Read one token line from an explicitly chosen pipe.",
    )
    login.add_argument(
        "--browser",
        action="store_true",
        help=(
            "Open the approval page in your browser on this machine; the "
            "token is delivered over loopback."
        ),
    )
    login.add_argument(
        "--device",
        action="store_true",
        help=(
            "Show a short code and approve it in LifeOS from any browser; "
            "the CLI polls over HTTPS (use on cloud machines)."
        ),
    )
    auth_sub.add_parser("status", help="Show the current credential state.", parents=[common])
    auth_sub.add_parser("logout", help="Remove the stored credential.", parents=[common])

    sub.add_parser(
        "modules",
        help="List modules and their CLI status.",
        parents=[common],
        epilog="agent tip: use --format json and branch on each module's status.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )

    describe = sub.add_parser(
        "describe",
        help="Describe a resource or action.",
        parents=[common],
        usage="%(prog)s RESOURCE [ACTION]",
        epilog="example: lifeos describe expenses update",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    describe.add_argument("resource")
    describe.add_argument("action", nargs="?", default=None)

    list_p = sub.add_parser(
        "list",
        help="List records of a resource.",
        parents=[common],
        usage="%(prog)s RESOURCE [--filter KEY VALUE ...] [--limit N] [--cursor CURSOR]",
        epilog=(
            "examples:\n"
            "  lifeos list expenses --format json\n"
            "  lifeos list expenses --filter from 2026-12-01 --filter to 2027-01-01\n"
            "discover resources: lifeos modules"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    list_p.add_argument("resource")
    list_p.add_argument("--filter", action="append", nargs=2, metavar=("KEY", "VALUE"))
    list_p.add_argument("--limit", type=int, default=None)
    list_p.add_argument("--cursor", default=None)

    get_p = sub.add_parser(
        "get",
        help="Get one record by id.",
        parents=[common],
        usage="%(prog)s RESOURCE ID",
        epilog=(
            "example: lifeos get expenses 6933a2f4c1b2e8f9a0b3c4d5\n"
            "find ids first: lifeos list expenses"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    get_p.add_argument("resource")
    get_p.add_argument("id")
    get_p.add_argument(
        "--body-only", action="store_true", help="Export only the Blog Markdown body."
    )

    for verb, usage_line, epilog in (
        (
            "create",
            "%(prog)s RESOURCE [--input FILE|- | TYPED-FLAGS...]",
            "examples:\n"
            "  lifeos create expenses --amount 180 --currency INR \\\n"
            '    --description "Lunch" --category Food --date 2026-12-05\n'
            "typed flags: lifeos describe expenses create",
        ),
        (
            "update",
            "%(prog)s RESOURCE ID --version VERSION [--input FILE|- | TYPED-FLAGS...]",
            "example: lifeos update expenses <id> --category Dining --version <observed>\n"
            "get the version first: lifeos get expenses <id>",
        ),
        (
            "delete",
            "%(prog)s RESOURCE ID --version VERSION [--yes]",
            "example: lifeos delete expenses <id> --version <observed> --yes",
        ),
    ):
        if bca_help and verb in ("create", "update"):
            usage_line = usage_line.replace("RESOURCE", "fitness.bca") + " [--report FILE]"
            epilog = bca.help_text(verb)
        verb_p = sub.add_parser(
            verb,
            help=f"{verb.title()} a record.",
            parents=[common],
            usage=usage_line,
            epilog=epilog,
            formatter_class=argparse.RawDescriptionHelpFormatter,
        )
        verb_p.add_argument("resource")
        if verb in ("update", "delete"):
            verb_p.add_argument("id", nargs="?", default=None)
        verb_p.add_argument("--input", default=None, help="JSON object file, or - for stdin.")
        verb_p.add_argument("--version", default=None)
        verb_p.add_argument("--parent-id", default=None, dest="parent_id")
        if verb == "delete":
            verb_p.add_argument("--yes", action="store_true")
        verb_p.set_defaults(flags={})

    run_p = sub.add_parser(
        "run",
        help="Run a named action on a resource.",
        parents=[common],
        usage="%(prog)s RESOURCE ACTION [ID]",
        epilog=(
            "examples:\n"
            "  lifeos run expenses export --filter from 2026-12-01 --filter to 2027-01-01\n"
            "  lifeos run expenses settings-get\n"
            "list actions: lifeos describe <resource>"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    run_p.add_argument("resource")
    run_p.add_argument("action")
    run_p.add_argument("id", nargs="?", default=None)
    run_p.add_argument("--input", default=None)
    run_p.add_argument("--filter", action="append", nargs=2, metavar=("KEY", "VALUE"))
    run_p.add_argument("--version", default=None)
    run_p.add_argument("--parent-id", default=None, dest="parent_id")
    run_p.add_argument("--yes", action="store_true")
    run_p.set_defaults(flags={})

    update_p = sub.add_parser(
        "update-self",
        help="Update lifeos itself from the server (verified wheel).",
        parents=[common],
    )
    update_p.add_argument(
        "--check",
        action="store_true",
        help="Report availability without installing.",
    )

    sub.add_parser(
        "tui",
        help="Launch the interactive full-screen app.",
        parents=[common],
        epilog=(
            "example: lifeos tui\n"
            "dashboard -> modules -> records -> detail/forms; every screen\n"
            "shows its keys in the footer; press ? anywhere for the help.\n"
            "agents and scripts: keep using the classic grammar."
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )

    sub.add_parser(
        "fuzzy",
        help="Interactive fuzzy command finder: search, Tab to fill, Enter to run.",
        parents=[common],
        epilog=(
            "example: lifeos fuzzy\n"
            "type a fuzzy query (typos ok), Tab accepts the best match into the\n"
            "line with <PLACEHOLDER>s, edit it, Enter runs it. Tab again cycles\n"
            "to the next-best match; Esc quits without running anything."
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )

    return parser


def collect_typed_flags(extra: list[str]) -> dict[str, list[str]]:
    """Collect leftover --flag [value ...] pairs as typed-expense flags."""
    flags: dict[str, list[str]] = {}
    index = 0
    while index < len(extra):
        token = extra[index]
        if not token.startswith("--"):
            raise LocalError(2, f"Unexpected argument: {token}")
        flag = token
        index += 1
        values: list[str] = []
        while index < len(extra) and not extra[index].startswith("--"):
            values.append(extra[index])
            index += 1
        flags.setdefault(flag, []).extend(values)
    return flags


def do_auth_login(args: argparse.Namespace) -> int:
    modes = sum(1 for flag in ("browser", "device", "token_stdin") if getattr(args, flag, False))
    if modes > 1:
        raise LocalError(
            2,
            "Use one of --browser, --device or --token-stdin, not several.",
        )
    if (args.browser or args.device) and commands.is_headless():
        what = "browser login" if args.browser else "device login"
        raise LocalError(
            2,
            f"{what} is interactive and needs a terminal.",
            hint="Run it in a terminal; scripts should use --token-stdin.",
        )
    server = getattr(args, "server", None) or __import__("os").environ.get("LIFEOS_SERVER")
    if not server:
        raise LocalError(2, "auth login requires --server or LIFEOS_SERVER.")
    if args.device:
        from . import device_login

        return device_login.run_device_login(args)
    if args.browser:
        from . import browser_login

        return browser_login.run_browser_login(args)

    origin = canonical_origin(server)
    profile = select_profile(getattr(args, "profile", None))

    if args.token_stdin:
        token = read_token_from_stdin()
    else:
        if commands.is_headless():
            raise LocalError(
                2,
                "Refusing an interactive prompt while redirected; "
                "use --token-stdin or the environment.",
            )
        token = getpass.getpass("Personal access token (input hidden): ")
    token = token.strip()

    # Validate against the real server before saving anything.
    from .auth import validate_and_store

    layer = validate_and_store(origin, profile, token)
    where = (
        "the OS keyring"
        if layer == "keyring"
        else "the local credential file (keyring unavailable on this machine)"
    )
    sys.stderr.write(
        f"Saved credential for profile '{profile}' at {origin} in {where}.\n"
        "Server-side management lives in Settings -> CLI Access.\n"
    )
    return 0


def do_auth_status(args: argparse.Namespace, store: CredentialStore) -> int:
    credentials = resolve_credentials(
        select_profile(getattr(args, "profile", None)), getattr(args, "server", None), store
    )
    client = CliHttpClient(str(credentials.origin), credentials.token)
    try:
        envelope = client.request("GET", "/session")
    finally:
        client.close()
    data = (envelope.get("data") or {}) if isinstance(envelope, dict) else {}
    return commands.cmd_auth_status(
        args,
        client,
        credentials,
        generation=data.get("generationId"),
        mode=data.get("mode"),
        expires=data.get("expiresAt"),
        token_name=data.get("tokenName"),
    )


def main(argv: list[str] | None = None) -> int:
    if argv is None:
        argv = sys.argv[1:]
    parser = build_parser(bca_help="fitness.bca" in argv and ("--help" in argv or "-h" in argv))
    json_parser_errors = ("--format" in argv and "json" in argv) or "--format=json" in argv
    try:
        args, extra = parser.parse_known_args(argv)
    except SystemExit as exit_error:
        code = exit_error.code or 0
        # --format json is treated as global even on parser errors.
        if code not in (0, None) and json_parser_errors:
            output.emit_json_error(
                {
                    "success": False,
                    "error": {
                        "code": "INVALID_INPUT",
                        "message": "Could not parse the command line.",
                    },
                    "meta": {"apiVersion": 1, "requestId": "req-local"},
                }
            )
            return 2
        return code
    try:
        # Typed flags live in the leftover args of mutating verbs.
        if getattr(args, "command", None) in ("create", "update", "delete", "run"):
            args.flags = collect_typed_flags(extra)
        elif extra:
            raise LocalError(2, f"Unexpected argument(s): {' '.join(extra)}")

        if args.command == "auth":
            store = CredentialStore()
            if args.auth_command == "login":
                return do_auth_login(args)
            credentials = resolve_credentials(
                select_profile(getattr(args, "profile", None)), getattr(args, "server", None), store
            )
            if args.auth_command == "status":
                return do_auth_status(args, store)
            return commands.cmd_auth_logout(args, store, credentials)

        # Self-update needs no credential: /api/cli/install-info is public.
        if args.command == "update-self":
            from . import update

            return update.cmd_update_self(args)

        # Fuzzy finder is interactive-only and needs no credential or server.
        if args.command == "fuzzy":
            from . import fuzzy

            return fuzzy.cmd_fuzzy(args)

        # The TUI is interactive-only and resolves its own credentials.
        if args.command == "tui":
            from . import ui

            return ui.run_tui(args)

        credentials = resolve_credentials(
            select_profile(getattr(args, "profile", None)), getattr(args, "server", None)
        )
        client = CliHttpClient(str(credentials.origin), credentials.token)
        try:
            if args.command == "modules":
                return commands.cmd_modules(args, client)
            if args.command == "describe":
                return commands.cmd_describe(args, client)
            if args.command == "list":
                return commands.cmd_list(args, client)
            if args.command == "get":
                return commands.cmd_get(args, client)
            if args.command in ("create", "update", "delete"):
                return commands.cmd_mutate(args, client, args.command)
            if args.command == "run":
                return commands.cmd_run(args, client)
        finally:
            client.close()
        parser.error(f"Unknown command: {args.command}")
        return 2  # pragma: no cover
    except LocalError as error:
        _emit_local_error(error, args)
        return error.exit_code
    except ServerError as error:
        _emit_server_error(error, args)
        return error.exit_code
    except TransportError as error:
        print(f"error: {error}", file=sys.stderr)
        return error.exit_code
    except CompatibilityError as error:
        print(f"error: {error}", file=sys.stderr)
        return error.exit_code
    except KeyboardInterrupt:
        print("Interrupted.", file=sys.stderr)
        return Interrupted().exit_code


def _emit_local_error(error: LocalError, args: argparse.Namespace) -> None:
    if output.is_machine_output(getattr(args, "format", None)):
        envelope_error: dict[str, Any] = {
            "code": "CLIENT_ERROR",
            "message": str(error),
        }
        if error.hint:
            envelope_error["hint"] = error.hint
        output.emit_json_error(
            {
                "success": False,
                "error": envelope_error,
                "meta": {"apiVersion": 1, "requestId": "req-local"},
            }
        )
        return
    print(f"error: {error}", file=sys.stderr)


def _emit_server_error(error: ServerError, args: argparse.Namespace) -> None:
    if output.is_machine_output(getattr(args, "format", None)):
        output.emit_json_error(error.envelope())
    else:
        print(f"error: {error}", file=sys.stderr)


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
