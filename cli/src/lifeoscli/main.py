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

from . import __version__, commands, output
from .auth import (
    CredentialStore,
    read_token_from_stdin,
    resolve_credentials,
    select_profile,
)
from .config import canonical_origin, save_profile
from .errors import (
    CompatibilityError,
    Interrupted,
    LocalError,
    ServerError,
    TransportError,
)
from .http import CliHttpClient


def build_parser() -> argparse.ArgumentParser:
    # Subcommand-level options use SUPPRESS defaults so a flag given before
    # the subcommand (parsed by the main parser) is not clobbered, and
    # --format json stays global even after the subcommand.
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--format", choices=("table", "json"), default=argparse.SUPPRESS)
    common.add_argument("--profile", default=argparse.SUPPRESS)
    common.add_argument("--server", default=argparse.SUPPRESS)

    parser = argparse.ArgumentParser(
        prog="lifeoscli",
        description="Command line client for the LifeOS CLI API.",
        parents=[common],
    )
    parser.add_argument("--version", action="version", version=f"lifeoscli {__version__}")

    sub = parser.add_subparsers(dest="command", required=True)

    auth = sub.add_parser("auth", help="Credential management.", parents=[common])
    auth_sub = auth.add_subparsers(dest="auth_command", required=True)
    login = auth_sub.add_parser("login", help="Validate and store a token.", parents=[common])
    login.add_argument(
        "--token-stdin",
        action="store_true",
        help="Read one token line from an explicitly chosen pipe.",
    )
    auth_sub.add_parser("status", help="Show the current credential state.", parents=[common])
    auth_sub.add_parser("logout", help="Remove the stored credential.", parents=[common])

    sub.add_parser("modules", help="List modules and their CLI status.", parents=[common])

    describe = sub.add_parser("describe", help="Describe a resource or action.", parents=[common])
    describe.add_argument("resource")
    describe.add_argument("action", nargs="?", default=None)

    list_p = sub.add_parser("list", help="List records of a resource.", parents=[common])
    list_p.add_argument("resource")
    list_p.add_argument("--filter", action="append", nargs=2, metavar=("KEY", "VALUE"))
    list_p.add_argument("--limit", type=int, default=None)
    list_p.add_argument("--cursor", default=None)

    get_p = sub.add_parser("get", help="Get one record by id.", parents=[common])
    get_p.add_argument("resource")
    get_p.add_argument("id")

    for verb in ("create", "update", "delete"):
        verb_p = sub.add_parser(verb, help=f"{verb.title()} a record.", parents=[common])
        verb_p.add_argument("resource")
        if verb in ("update", "delete"):
            verb_p.add_argument("id", nargs="?", default=None)
        verb_p.add_argument("--input", default=None, help="JSON object file, or - for stdin.")
        verb_p.add_argument("--version", default=None)
        verb_p.add_argument("--parent-id", default=None, dest="parent_id")
        if verb == "delete":
            verb_p.add_argument("--yes", action="store_true")
        verb_p.set_defaults(flags={})

    run_p = sub.add_parser("run", help="Run a named action on a resource.", parents=[common])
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
        help="Update lifeoscli itself from the server (verified wheel).",
        parents=[common],
    )
    update_p.add_argument(
        "--check",
        action="store_true",
        help="Report availability without installing.",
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
        flags[flag] = values
    return flags


def do_auth_login(args: argparse.Namespace) -> int:
    server = getattr(args, "server", None) or __import__("os").environ.get("LIFEOS_SERVER")
    if not server:
        raise LocalError(
            2, "auth login requires --server or LIFEOS_SERVER."
        )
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
    client = CliHttpClient(str(origin), token)
    try:
        envelope = client.request("GET", "/session")
    finally:
        client.close()
    if not isinstance(envelope, dict) or envelope.get("success") is not True:
        raise LocalError(3, "The server rejected this token; nothing was saved.")
    output.require_envelope_success(envelope)

    store = CredentialStore()
    store.set(profile, origin, token)
    save_profile(profile, origin)
    sys.stderr.write(
        f"Saved credential for profile '{profile}' at {origin}.\n"
        "Server-side revocation lives in Settings -> CLI Access.\n"
    )
    return 0


def do_auth_status(args: argparse.Namespace, store: CredentialStore) -> int:
    credentials = resolve_credentials(select_profile(getattr(args, "profile", None)), getattr(args, "server", None), store)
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
    )


def main(argv: list[str] | None = None) -> int:
    if argv is None:
        argv = sys.argv[1:]
    parser = build_parser()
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
    else:
        print(f"error: {error}", file=sys.stderr)


def _emit_server_error(error: ServerError, args: argparse.Namespace) -> None:
    if output.is_machine_output(getattr(args, "format", None)):
        output.emit_json_error(error.envelope())
    else:
        print(f"error: {error}", file=sys.stderr)


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
