"""`lifeos fuzzy` — interactive fuzzy command finder.

Opens a picker over a curated list of command templates. Type a fuzzy
query (typos tolerated); Tab loads the best match into an editable line
with unresolved values shown as <PLACEHOLDER>s (Tab again cycles to the
next-best match); edit the line; Enter runs it in-process through the
normal parser. Esc or Ctrl-C quits without running anything.

The interactive loop is the only TTY-coupled part: scoring, ranking,
editing, cycling, and execution are pure functions so they stay unit
testable without a terminal.
"""

from __future__ import annotations

import contextlib
import os
import re
import select
import shlex
import shutil
import signal
import sys
import termios
import tty
from dataclasses import dataclass
from difflib import SequenceMatcher

from . import commands
from .errors import EXIT_INTERRUPT, EXIT_USAGE, LocalError

PLACEHOLDER_PATTERN = re.compile(r"<[^<>]+>")

MIN_SCORE = 0.35
MAX_RESULTS = 8

DEFAULT_FOOTER = "Tab accept · Tab again next · ↑/↓ move · Enter run · Esc quit"


@dataclass(frozen=True)
class FuzzyCommand:
    """One curated command template plus natural-language search aliases."""

    text: str
    keywords: tuple[str, ...] = ()


COMMANDS: tuple[FuzzyCommand, ...] = (
    FuzzyCommand(
        "lifeos auth login --server <SERVER>",
        ("connect", "sign in", "token", "add server"),
    ),
    FuzzyCommand("lifeos auth status", ("whoami", "logged in", "check")),
    FuzzyCommand("lifeos auth logout", ("disconnect", "remove token", "revoke")),
    FuzzyCommand("lifeos modules", ("resources", "discover", "what can i do")),
    FuzzyCommand("lifeos describe <RESOURCE>", ("schema", "flags", "help")),
    FuzzyCommand("lifeos describe <RESOURCE> <ACTION>", ("typed flags", "usage")),
    FuzzyCommand("lifeos list expenses", ("show all", "browse", "spending")),
    FuzzyCommand(
        "lifeos list expenses --filter from <YYYY-MM-DD> --filter to <YYYY-MM-DD>",
        ("date range", "filter dates", "month"),
    ),
    FuzzyCommand(
        "lifeos list expenses --filter category <CATEGORY>",
        ("filter by category", "food only", "transport", "shopping"),
    ),
    FuzzyCommand(
        "lifeos list expenses --filter type <TYPE>",
        ("income", "earnings", "expense only"),
    ),
    FuzzyCommand(
        "lifeos run expenses defaults",
        (
            "get categories",
            "show categories",
            "list categories",
            "all categories",
            "categories and subcategories",
            "subcategories",
            "default currency",
            "month start",
        ),
    ),
    FuzzyCommand("lifeos get expenses <ID>", ("show one", "record", "details")),
    FuzzyCommand(
        'lifeos create expenses --amount <AMOUNT> --currency <CURRENCY> '
        '--category <CATEGORY> --date <YYYY-MM-DD> --description "<TEXT>"',
        ("log spending", "add expense", "new expense", "dining", "food", "lunch"),
    ),
    FuzzyCommand(
        "lifeos update expenses <ID> --version <VERSION> --category <CATEGORY>",
        ("edit", "change category", "reclassify", "dining"),
    ),
    FuzzyCommand(
        'lifeos update expenses <ID> --version <VERSION> --description "<TEXT>"',
        ("edit note", "rename", "fix description"),
    ),
    FuzzyCommand(
        "lifeos delete expenses <ID> --version <VERSION> --yes",
        ("remove", "rm", "drop"),
    ),
    FuzzyCommand(
        "lifeos run expenses export --filter from <YYYY-MM-DD> --filter to <YYYY-MM-DD>",
        ("download", "csv", "backup"),
    ),
    FuzzyCommand("lifeos run expenses settings-get", ("settings", "view config", "full settings")),
    FuzzyCommand(
        "lifeos run expenses settings-update --input <FILE>",
        ("edit settings", "manage categories", "change currency"),
    ),
    FuzzyCommand(
        "lifeos run expenses summary --input <FILE>",
        ("billing month", "totals", "how much spent", "monthly summary"),
    ),
    FuzzyCommand(
        "lifeos run expenses list-schedules",
        ("see recurring", "show schedules", "subscriptions list"),
    ),
    FuzzyCommand(
        "lifeos run expenses create-schedule --input <FILE>",
        ("new recurring", "add schedule", "rent", "netflix"),
    ),
    FuzzyCommand(
        "lifeos run expenses update-schedule <ID> --version <VERSION> --input <FILE>",
        ("edit schedule", "pause recurring", "stop subscription"),
    ),
    FuzzyCommand(
        "lifeos run expenses post-recurring",
        ("recurring", "post schedules", "run subscriptions now"),
    ),
    FuzzyCommand("lifeos update-self --check", ("upgrade", "new version", "update cli")),
)


# ---------------------------------------------------------------------------
# Scoring (pure)


def is_subsequence(needle: str, haystack: str) -> bool:
    """True when every character of needle appears in order in haystack."""
    iterator = iter(haystack)
    return all(char in iterator for char in needle)


def word_score(token: str, word: str) -> float:
    """Typo-tolerant similarity for one query token against one word."""
    if token == word:
        return 1.0
    if word.startswith(token):
        return 0.92
    ratio = SequenceMatcher(None, token, word).ratio()
    if is_subsequence(token, word):
        # A subsequence hit is strong evidence even when the ratio dips.
        return max(ratio, 0.6 + 0.3 * ratio)
    return ratio


def token_best(token: str, command: FuzzyCommand) -> float:
    """Best similarity for one token across the command text and keywords."""
    words = command.text.lower().split()
    best = max((word_score(token, word) for word in words), default=0.0)
    for keyword in command.keywords:
        keyword_best = max(
            (word_score(token, word) for word in keyword.lower().split()),
            default=0.0,
        )
        # Keyword hits rank just below literal text matches.
        best = max(best, 0.9 * keyword_best)
    return best


def score_query(query: str, command: FuzzyCommand) -> float:
    """Confidence 0..1 that the command answers the query."""
    tokens = [token for token in re.split(r"\s+", query.strip().lower()) if token]
    if not tokens:
        return 1.0  # empty query: the curated order itself
    scores = [token_best(token, command) for token in tokens]
    total = sum(scores) / len(scores)
    weak = sum(1 for score in scores if score < 0.4)
    if weak:
        total *= 0.7**weak  # every poorly-matched token drags the rank down
    return round(total, 4)


def rank_commands(
    query: str, candidates: tuple[FuzzyCommand, ...] = COMMANDS
) -> list[tuple[float, FuzzyCommand]]:
    """Visible candidates, best first; ties keep the curated order."""
    scored = [(score_query(query, command), command) for command in candidates]
    visible = [(score, command) for score, command in scored if score >= MIN_SCORE]
    visible.sort(key=lambda pair: -pair[0])  # stable sort: list order breaks ties
    return visible


def choose_fill_index(
    candidate_count: int, state_index: int, line_changed_since_fill: bool
) -> int:
    """Tab after an untouched fill cycles; any edit restarts at the best."""
    if line_changed_since_fill or candidate_count == 0:
        return 0
    return (state_index + 1) % candidate_count


# ---------------------------------------------------------------------------
# Line editing (pure)


@dataclass
class LineEditor:
    """A minimal single-line editor with a movable cursor."""

    text: str = ""
    cursor: int = 0

    def insert(self, char: str) -> None:
        self.text = self.text[: self.cursor] + char + self.text[self.cursor :]
        self.cursor += len(char)

    def backspace(self) -> None:
        if self.cursor > 0:
            self.text = self.text[: self.cursor - 1] + self.text[self.cursor :]
            self.cursor -= 1

    def delete(self) -> None:
        if self.cursor < len(self.text):
            self.text = self.text[: self.cursor] + self.text[self.cursor + 1 :]

    def left(self) -> None:
        self.cursor = max(0, self.cursor - 1)

    def right(self) -> None:
        self.cursor = min(len(self.text), self.cursor + 1)

    def home(self) -> None:
        self.cursor = 0

    def end(self) -> None:
        self.cursor = len(self.text)

    def clear(self) -> None:
        self.text = ""
        self.cursor = 0

    def delete_word_back(self) -> None:
        start = len(self.text[: self.cursor].rstrip())
        space = self.text[:start].rfind(" ")
        self.text = self.text[: space + 1] + self.text[self.cursor :]
        self.cursor = space + 1


# ---------------------------------------------------------------------------
# Execution


def unresolved_placeholders(tokens: list[str]) -> list[str]:
    """Distinct <...> placeholders that would be sent to the parser."""
    found: list[str] = []
    for token in tokens:
        for match in PLACEHOLDER_PATTERN.finditer(token):
            if match.group(0) not in found:
                found.append(match.group(0))
    return found


def execute_line(line: str) -> int:
    """Run an edited command line through the normal parser, in-process."""
    from . import main as main_module

    tokens = shlex.split(line)
    if tokens and tokens[0] in ("lifeos", "./lifeos"):
        tokens = tokens[1:]
    if not tokens:
        return 0
    missing = unresolved_placeholders(tokens)
    if missing:
        raise LocalError(
            EXIT_USAGE,
            "Unfilled placeholder(s): " + ", ".join(missing),
            hint="Replace each <...> with a real value before running.",
        )
    return main_module.main(tokens)


def cmd_fuzzy(args) -> int:  # noqa: ARG001 - parser parity with other verbs
    """Entry point for `lifeos fuzzy`."""
    if commands.is_headless():
        raise LocalError(
            EXIT_USAGE,
            "fuzzy is an interactive command and needs a terminal.",
            hint="Run it in a TTY; use `lifeos modules` when scripting.",
        )
    line = run_picker()
    if line is None:
        return EXIT_INTERRUPT
    return execute_line(line)


# ---------------------------------------------------------------------------
# Terminal interaction (the only TTY-coupled part)


_KEY_NAMES = {
    "[A": "UP",
    "[B": "DOWN",
    "[C": "RIGHT",
    "[D": "LEFT",
    "[H": "HOME",
    "[F": "END",
    "[3~": "DELETE",
    "[1~": "HOME",
    "[4~": "END",
    "[Z": "SHIFT-TAB",
    "OA": "UP",
    "OB": "DOWN",
    "OC": "RIGHT",
    "OD": "LEFT",
    "OH": "HOME",
    "OF": "END",
}

_CONTROL_KEYS = {
    b"\x03": "CTRL-C",
    b"\x04": "CTRL-D",
    b"\x09": "TAB",
    b"\x0a": "ENTER",
    b"\x0d": "ENTER",
    b"\x7f": "BACKSPACE",
    b"\x08": "BACKSPACE",
    b"\x15": "CTRL-U",
    b"\x17": "CTRL-W",
}

_ESCAPE_TIMEOUT = 0.02


def read_key() -> str:
    """Read one keypress; returns a key name or the typed character."""
    fd = sys.stdin.fileno()
    first = os.read(fd, 1)
    if first in _CONTROL_KEYS:
        return _CONTROL_KEYS[first]
    if first == b"\x1b":
        chunk = _read_escape_tail(fd)
        if not chunk:
            return "ESC"
        return _KEY_NAMES.get(chunk.decode("latin-1"), "IGNORED")
    # Multi-byte UTF-8: collect continuation bytes (0b10xxxxxx).
    extra = 0
    if first >= b"\xf0":
        extra = 3
    elif first >= b"\xe0":
        extra = 2
    elif first >= b"\xc0":
        extra = 1
    data = first
    while extra > 0:
        data += os.read(fd, 1)
        extra -= 1
    try:
        char = data.decode("utf-8")
    except UnicodeDecodeError:
        return "IGNORED"
    return char if char.isprintable() else "IGNORED"


def _read_escape_tail(fd: int) -> bytes:
    """Drain the bytes following ESC within a short window."""
    chunk = b""
    while len(chunk) < 6:
        ready, _, _ = select.select([fd], [], [], _ESCAPE_TIMEOUT)
        if not ready:
            break
        chunk += os.read(fd, 1)
    return chunk


@contextlib.contextmanager
def raw_terminal():
    """Put the terminal in raw mode; always restore, even on exceptions."""
    fd = sys.stdin.fileno()
    original = termios.tcgetattr(fd)
    try:
        tty.setraw(fd)
        yield
    finally:
        termios.tcsetattr(fd, termios.TCSADRAIN, original)


def render(
    query_line: str,
    ranked: list[tuple[float, FuzzyCommand]],
    selected: int,
    footer: str,
) -> list[str]:
    """The picker screen as plain lines (truncated to terminal width)."""
    width = shutil.get_terminal_size().columns
    lines = [
        " LIFEOS  /  COMMAND FINDER",
        query_line,
    ]
    capacity = max(1, min(MAX_RESULTS, shutil.get_terminal_size().lines - 4))
    start = max(0, min(selected - capacity + 1, len(ranked) - capacity))
    for index in range(start, min(start + capacity, len(ranked))):
        score, command = ranked[index]
        marker = ">" if index == selected else " "
        pct = f"{int(round(score * 100)):3d}%" if score < 1.0 else "    "
        lines.append(f"{marker} {pct}  {command.text}")
    if not ranked:
        lines.append("  No matches. Try a different search.")
    lines.append(footer)
    return [line[: width - 1] for line in lines]


def draw(out, lines: list[str]) -> int:
    """Paint the screen; returns the number of physical lines drawn."""
    styled = []
    for index, line in enumerate(lines):
        if index == 0:
            styled.append(f"\x1b[1;36m{line}\x1b[0m")
        elif index == len(lines) - 1:
            styled.append(f"\x1b[2m{line}\x1b[0m")
        elif index >= 2 and line.startswith("> "):
            styled.append(f"\x1b[1;36m{line}\x1b[0m")
        else:
            styled.append(line)
    out.write("\r\x1b[J" + "\r\n".join(styled))
    out.flush()
    return len(lines)


def erase(out, drawn: int) -> None:
    """Remove the whole picker region from the screen."""
    if drawn > 1:
        out.write(f"\x1b[{drawn - 1}A")
    out.write("\r\x1b[J")
    out.flush()


def picker_loop(out, read=read_key) -> str | None:
    """The interactive state machine; returns the accepted line or None."""
    editor = LineEditor()
    ranked = rank_commands(editor.text)
    selected = 0
    fill_state = 0
    filled_text: str | None = None
    footer = DEFAULT_FOOTER
    drawn = 0

    def handle_resize(_signum, _frame) -> None:  # pragma: no cover - signal path
        pass  # redraw happens every keystroke; we only swallow the signal

    previous_resize = signal.signal(signal.SIGWINCH, handle_resize)
    try:
        while True:
            if drawn:
                erase(out, drawn)
            drawn = draw(out, render(_query_line(editor), ranked, selected, footer))
            key = read()
            if key == "CTRL-C" or key == "ESC" or key == "CTRL-D":
                erase(out, drawn)
                return None
            if key == "TAB":
                if not ranked:
                    footer = "no match — keep typing, or Esc to quit"
                    continue
                if editor.text != (filled_text or ""):
                    fill_state = selected
                else:
                    fill_state = choose_fill_index(len(ranked), fill_state, False)
                editor.clear()
                editor.insert(ranked[fill_state][1].text)
                filled_text = editor.text
                footer = "edit the line, then Enter to run · Tab again for the next match"
                continue
            if key == "ENTER":
                try:
                    tokens = shlex.split(editor.text)
                except ValueError as error:
                    footer = f"cannot parse line: {error}"
                    continue
                if tokens and tokens[0] in ("lifeos", "./lifeos"):
                    tokens = tokens[1:]
                missing = unresolved_placeholders(tokens)
                if missing:
                    footer = "replace before running: " + ", ".join(missing)
                    continue
                erase(out, drawn)
                return editor.text
            if key == "UP":
                selected = max(0, selected - 1)
            elif key == "DOWN":
                selected = min(max(len(ranked) - 1, 0), selected + 1)
            elif key == "LEFT":
                editor.left()
            elif key == "RIGHT":
                editor.right()
            elif key == "HOME":
                editor.home()
            elif key == "END":
                editor.end()
            elif key == "DELETE":
                editor.delete()
            elif key == "BACKSPACE":
                editor.backspace()
            elif key == "CTRL-U":
                editor.clear()
            elif key == "CTRL-W":
                editor.delete_word_back()
            elif key in ("IGNORED", "SHIFT-TAB"):
                continue
            else:
                editor.insert(key)
            if editor.text != filled_text:
                filled_text = None
                fill_state = 0
                footer = DEFAULT_FOOTER
                ranked = rank_commands(editor.text)
                selected = min(selected, max(len(ranked) - 1, 0))
    finally:
        signal.signal(signal.SIGWINCH, previous_resize)


def _query_line(editor: LineEditor) -> str:
    """The editable line with the cursor shown as an inverse block."""
    before = editor.text[: editor.cursor]
    at = editor.text[editor.cursor] if editor.cursor < len(editor.text) else " "
    after = editor.text[editor.cursor + 1 :]
    return f"> {before}\x1b[7m{at}\x1b[0m{after}"


def run_picker() -> str | None:
    """Run the picker over the real terminal; returns the line or None."""
    with raw_terminal():
        return picker_loop(sys.stdout)
