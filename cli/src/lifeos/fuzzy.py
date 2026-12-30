"""`lifeos fuzzy` — interactive fuzzy command finder.

Opens a picker over a curated list of command templates. Type a fuzzy
query (typos tolerated); Tab loads the best match into an editable line
with unresolved values shown as <PLACEHOLDER>s (Tab again cycles to the
next-best match); edit the line; Enter runs it in-process through the
normal parser. Esc or Ctrl-C quits without running anything.

The picker is a small Textual app; scoring, ranking, cycling, and
execution stay pure functions so they remain unit-testable without a
terminal. Fuzzy surfaces only catalog verbs/actions — never a second
machine-callable grammar.
"""

from __future__ import annotations

import re
import shlex
from dataclasses import dataclass
from difflib import SequenceMatcher

from textual.app import App, ComposeResult
from textual.widgets import Input, Label, ListItem, ListView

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
        "lifeos list expenses --filter account <ACCOUNT>",
        ("filter by account", "upi", "credit card", "debit card", "cash"),
    ),
    FuzzyCommand(
        'lifeos list expenses --filter search "<TEXT>"',
        ("search expenses", "find merchant", "find description", "find tag"),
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
        "lifeos run expenses settings-update --version <VERSION> --input <FILE>",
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
    FuzzyCommand("lifeos list wishlist", ("wishlists", "show lists", "gift lists")),
    FuzzyCommand(
        'lifeos create wishlist --title "<TEXT>" --currency <CURRENCY>',
        ("new wishlist", "create list", "add wishlist"),
    ),
    FuzzyCommand(
        "lifeos run wishlist ensure --input <FILE>",
        ("get or create list", "ensure wishlist", "upsert list"),
    ),
    FuzzyCommand(
        "lifeos run wishlist get-with-items <ID>",
        ("inspect list", "list with items", "wishlist details"),
    ),
    FuzzyCommand(
        "lifeos list wishlist.items --filter status wanted",
        ("wishes", "wishlist items", "show wishes", "gifts"),
    ),
    FuzzyCommand(
        'lifeos create wishlist.items --title "<TEXT>" --list-name "<TEXT>" --create-list true --price <AMOUNT>',
        ("add wish to list", "new wish in list", "save wish"),
    ),
    FuzzyCommand(
        'lifeos create wishlist.items --title "<TEXT>" --price <AMOUNT> --currency <CURRENCY> --priority <PRIORITY>',
        ("add wish", "new wish", "save item", "gift idea"),
    ),
    FuzzyCommand(
        "lifeos run wishlist.items mark-purchased <ID> --version <VERSION>",
        ("buy wish", "bought", "mark bought", "purchased"),
    ),
    FuzzyCommand(
        "lifeos run wishlist.items move <ID> --version <VERSION> --input <FILE>",
        ("move wish", "change list", "reassign wish"),
    ),
    FuzzyCommand(
        "lifeos run wishlist summary",
        ("wishlist totals", "budget remaining", "wishlist overview"),
    ),
    FuzzyCommand(
        "lifeos list rain-tracker",
        ("rain areas", "weather gauges", "rain stations", "precipitation areas"),
    ),
    FuzzyCommand(
        "lifeos list rain-tracker --filter active true",
        ("active rain areas", "enabled gauges"),
    ),
    FuzzyCommand(
        'lifeos create rain-tracker --name "<TEXT>" --location "<TEXT>" --active true',
        ("new rain area", "add rain gauge", "add weather station"),
    ),
    FuzzyCommand(
        "lifeos list rain-tracker.entries",
        ("rain readings", "rainfall entries", "precipitation log", "rain history"),
    ),
    FuzzyCommand(
        "lifeos list rain-tracker.entries --filter area_id <ID>",
        ("area rainfall", "rain readings for area", "filter rain by area"),
    ),
    FuzzyCommand(
        "lifeos list rain-tracker.entries --filter from <YYYY-MM-DD> --filter to <YYYY-MM-DD>",
        ("rain date range", "rainfall between dates"),
    ),
    FuzzyCommand(
        "lifeos create rain-tracker.entries --area-id <ID> --amount <AMOUNT> --unit <UNIT> --date <YYYY-MM-DD>",
        ("log rain", "add rainfall", "record rain", "new rain reading"),
    ),
    FuzzyCommand(
        "lifeos update rain-tracker.entries <ID> --version <VERSION> --amount <AMOUNT> --unit <UNIT>",
        ("edit rain reading", "fix rainfall amount"),
    ),
    FuzzyCommand(
        "lifeos run rain-tracker analytics --input <FILE>",
        ("rain analytics", "rainfall summary", "wettest day", "dry spell", "rain stats"),
    ),
    FuzzyCommand(
        "lifeos run rain-tracker settings-get",
        ("rain settings", "rain preferences", "default rain unit"),
    ),
    FuzzyCommand(
        "lifeos run rain-tracker settings-update --version <VERSION> --input <FILE>",
        ("update rain settings", "change rain unit", "rain chart type"),
    ),
    FuzzyCommand(
        "lifeos list bookshelf",
        ("books", "library", "reading list", "shelf"),
    ),
    FuzzyCommand(
        "lifeos list bookshelf --filter status reading",
        ("currently reading", "books in progress", "reading now"),
    ),
    FuzzyCommand(
        'lifeos list bookshelf --filter search "<TEXT>"',
        ("search books", "find book", "find author"),
    ),
    FuzzyCommand(
        'lifeos create bookshelf --title "<TEXT>" --author "<TEXT>" --status <STATUS>',
        ("add book", "new book", "save book", "track book"),
    ),
    FuzzyCommand(
        "lifeos update bookshelf <ID> --version <VERSION> --current-page <PAGE>",
        ("update page", "reading progress", "bookmark"),
    ),
    FuzzyCommand(
        "lifeos run bookshelf update-progress <ID> --version <VERSION> --input <FILE>",
        ("book progress", "finish book", "log pages"),
    ),
    FuzzyCommand(
        "lifeos run bookshelf settings-get",
        ("bookshelf settings", "reading goal", "yearly goal"),
    ),
    FuzzyCommand(
        "lifeos run bookshelf settings-update --version <VERSION> --input <FILE>",
        ("update reading goal", "default book status"),
    ),
    FuzzyCommand(
        "lifeos list health",
        ("health profiles", "medical profiles", "family health", "pet health"),
    ),
    FuzzyCommand(
        "lifeos list health --filter type <TYPE>",
        ("filter health profiles", "family profiles", "pet profiles"),
    ),
    FuzzyCommand(
        "lifeos get health <ID>",
        ("inspect health profile", "medications", "vaccinations", "lab results"),
    ),
    FuzzyCommand(
        'lifeos create health --name "<TEXT>" --type <TYPE> --blood-group <GROUP>',
        ("new health profile", "add profile", "add patient"),
    ),
    FuzzyCommand(
        'lifeos update health <ID> --version <VERSION> --emergency-contact "<TEXT>"',
        ("edit health profile", "update allergies", "update blood group"),
    ),
    FuzzyCommand(
        "lifeos list whiteboard",
        ("whiteboards", "sketches", "diagrams", "canvas notes"),
    ),
    FuzzyCommand(
        "lifeos list whiteboard --filter favorite true",
        ("favorite whiteboards", "starred boards"),
    ),
    FuzzyCommand(
        'lifeos create whiteboard --name "<TEXT>" --color <COLOR>',
        ("new whiteboard", "add sketch", "add diagram"),
    ),
    FuzzyCommand(
        "lifeos run whiteboard duplicate <ID>",
        ("copy whiteboard", "clone whiteboard", "duplicate board"),
    ),
    FuzzyCommand(
        "lifeos run whiteboard set-visibility <ID> --version <VERSION> --input <FILE>",
        ("publish whiteboard", "share whiteboard", "make whiteboard public"),
    ),
    FuzzyCommand(
        "lifeos get whiteboard <ID>",
        ("inspect whiteboard", "show board", "board details"),
    ),
    FuzzyCommand(
        'lifeos update whiteboard <ID> --version <VERSION> --name "<TEXT>"',
        ("rename whiteboard", "edit whiteboard", "rename board"),
    ),
    FuzzyCommand(
        "lifeos delete whiteboard <ID> --version <VERSION> --yes",
        ("remove whiteboard", "delete board", "drop whiteboard"),
    ),
    FuzzyCommand(
        "lifeos list compass",
        ("kanban", "compass tasks", "board tasks", "roadmap"),
    ),
    FuzzyCommand(
        "lifeos list compass --filter status in_progress",
        ("in progress tasks", "active tasks", "kanban column"),
    ),
    FuzzyCommand(
        'lifeos create compass --title "<TEXT>" --priority <PRIORITY> --status <STATUS>',
        ("new compass task", "add kanban card", "add board task"),
    ),
    FuzzyCommand(
        "lifeos update compass <ID> --version <VERSION> --priority <PRIORITY>",
        ("edit compass task", "reprioritize task", "change target date"),
    ),
    FuzzyCommand(
        "lifeos run compass move <ID> --version <VERSION> --status <STATUS>",
        ("move kanban card", "move task column", "mark task done"),
    ),
    FuzzyCommand(
        "lifeos list habits",
        ("habits", "routines", "streaks", "daily habits"),
    ),
    FuzzyCommand(
        'lifeos create habits --name "<TEXT>" --frequency <FREQUENCY> --target-count <INT>',
        ("new habit", "add habit", "track routine"),
    ),
    FuzzyCommand(
        "lifeos run habits check-in <ID> --version <VERSION> --date <YYYY-MM-DD>",
        ("log habit", "complete habit", "habit check in", "done today"),
    ),
    FuzzyCommand(
        "lifeos run habits undo-check-in <ID> --version <VERSION> --date <YYYY-MM-DD>",
        ("undo habit", "uncheck habit", "remove completion"),
    ),
    FuzzyCommand(
        "lifeos run habits metrics --date <YYYY-MM-DD>",
        ("habit metrics", "habit stats", "streak summary", "habit progress"),
    ),
    FuzzyCommand(
        "lifeos run habits settings-get",
        ("habit settings", "habit defaults", "habit preferences"),
    ),
    FuzzyCommand(
        "lifeos run habits settings-update --version <VERSION> --default-frequency <FREQUENCY> --default-target <INT>",
        ("update habit settings", "change habit defaults", "edit habit preferences"),
    ),
    FuzzyCommand(
        "lifeos list journal",
        ("journal", "journal entries", "diary", "reflections", "memories"),
    ),
    FuzzyCommand(
        "lifeos get journal <ID>",
        ("read journal entry", "inspect journal", "journal details", "diary entry"),
    ),
    FuzzyCommand(
        'lifeos create journal --date <YYYY-MM-DD> --body "<TEXT>" --kind <KIND> --mood <MOOD>',
        ("new journal entry", "write diary", "add reflection", "log gratitude", "log win"),
    ),
    FuzzyCommand(
        "lifeos update journal <ID> --version <VERSION> --starred true",
        ("star journal entry", "edit journal", "update mood", "favorite memory"),
    ),
    FuzzyCommand(
        "lifeos delete journal <ID> --version <VERSION> --yes",
        ("delete journal entry", "remove diary entry"),
    ),
    FuzzyCommand(
        "lifeos list notes",
        ("notes", "markdown notes", "private notes", "notebooks"),
    ),
    FuzzyCommand(
        'lifeos list notes --filter search "<TEXT>"',
        ("search notes", "find note", "grep notes"),
    ),
    FuzzyCommand(
        "lifeos list notes --filter tag <TAG>",
        ("notes by tag", "filter notes", "tagged notes"),
    ),
    FuzzyCommand(
        "lifeos get notes <ID>",
        ("read note", "inspect note", "open note", "note details"),
    ),
    FuzzyCommand(
        'lifeos create notes --name "<TEXT>" --body "<TEXT>" --tag <TAG>',
        ("new note", "add note", "write note", "jot down"),
    ),
    FuzzyCommand(
        "lifeos update notes <ID> --version <VERSION> --pinned true",
        ("edit note", "pin note", "dashboard note", "update note"),
    ),
    FuzzyCommand(
        'lifeos run notes append <ID> --version <VERSION> --text "<TEXT>"',
        ("append note", "add paragraph", "append to note", "quick note"),
    ),
    FuzzyCommand(
        "lifeos list ideas",
        ("ideas", "brainstorm", "concepts", "notes"),
    ),
    FuzzyCommand(
        "lifeos list ideas --filter status raw",
        ("raw ideas", "draft ideas"),
    ),
    FuzzyCommand(
        "lifeos list ideas --filter status exploring",
        ("exploring ideas", "active ideas"),
    ),
    FuzzyCommand(
        "lifeos list ideas --filter status archived",
        ("archived ideas",),
    ),
    FuzzyCommand(
        "lifeos list ideas --filter promoted true",
        ("promoted ideas", "portfolio ideas"),
    ),
    FuzzyCommand(
        'lifeos create ideas --title "<TEXT>" --category <CATEGORY> --priority <PRIORITY>',
        ("new idea", "capture idea", "add concept"),
    ),
    FuzzyCommand(
        "lifeos update ideas <ID> --version <VERSION> --status <STATUS>",
        ("edit idea", "archive idea"),
    ),
    FuzzyCommand(
        "lifeos update ideas <ID> --version <VERSION> --promoted true",
        ("promote idea", "mark idea for portfolio"),
    ),
    FuzzyCommand(
        "lifeos list reading",
        ("reading queue", "bookmarks", "articles to read", "saved links"),
    ),
    FuzzyCommand(
        "lifeos list reading --filter read false",
        ("unread articles", "reading backlog", "to read"),
    ),
    FuzzyCommand(
        'lifeos create reading --url "<URL>" --title "<TEXT>" --type <TYPE> --priority <PRIORITY>',
        ("save article", "bookmark link", "add to reading queue"),
    ),
    FuzzyCommand(
        "lifeos update reading <ID> --version <VERSION> --read true",
        ("mark read", "finish article", "mark reading item read"),
    ),
    FuzzyCommand(
        "lifeos list todo",
        ("todos", "tasks", "checklist", "to do"),
    ),
    FuzzyCommand(
        "lifeos list todo --filter completed false",
        ("open todos", "pending tasks", "incomplete todos"),
    ),
    FuzzyCommand(
        "lifeos list todo --filter priority high",
        ("high priority todos", "urgent tasks", "important todos"),
    ),
    FuzzyCommand(
        'lifeos list todo --filter search "<TEXT>"',
        ("search todos", "find task", "find todo"),
    ),
    FuzzyCommand(
        'lifeos create todo --title "<TEXT>" --due-date <YYYY-MM-DD>',
        ("add todo", "new task", "remind me"),
    ),
    FuzzyCommand(
        "lifeos update todo <ID> --version <VERSION> --completed true",
        ("complete todo", "finish task", "check off todo"),
    ),
    FuzzyCommand(
        "lifeos delete todo <ID> --version <VERSION> --yes",
        ("delete todo", "remove task", "drop todo"),
    ),
    FuzzyCommand(
        "lifeos list people",
        ("contacts", "crm", "friends", "colleagues", "address book"),
    ),
    FuzzyCommand(
        "lifeos list people --filter favorite true",
        ("favorite contacts", "starred people", "close friends"),
    ),
    FuzzyCommand(
        'lifeos create people --name "<TEXT>" --relationship <RELATIONSHIP>',
        ("add contact", "new person", "save contact"),
    ),
    FuzzyCommand(
        "lifeos update people <ID> --version <VERSION> --last-contacted <YYYY-MM-DD>",
        ("edit contact", "update last contacted", "log catch up"),
    ),
    FuzzyCommand(
        "lifeos list blog",
        ("blog posts", "articles", "drafts", "writing"),
    ),
    FuzzyCommand(
        "lifeos list blog --filter status published",
        ("published posts", "live blog posts"),
    ),
    FuzzyCommand(
        'lifeos create blog --title "<TEXT>" --slug <SLUG> --content "<TEXT>"',
        ("new blog post", "write post", "create draft"),
    ),
    FuzzyCommand(
        "lifeos run blog publish <ID> --version <VERSION>",
        ("publish post", "go live", "publish blog"),
    ),
    FuzzyCommand(
        "lifeos run blog unpublish <ID> --version <VERSION>",
        ("unpublish post", "archive post", "take down post"),
    ),
    FuzzyCommand(
        "lifeos run blog restore <ID> --version <VERSION>",
        ("restore blog post", "unarchive post", "restore draft"),
    ),
    FuzzyCommand(
        "lifeos run blog set-visibility <ID> --version <VERSION> --public <BOOLEAN>",
        ("blog visibility", "make post public", "hide blog post"),
    ),
    FuzzyCommand(
        "lifeos get blog <ID> --body-only",
        ("export blog markdown", "blog body", "download post markdown"),
    ),
    FuzzyCommand(
        "lifeos list reminders --filter completed false",
        ("open reminders", "pending reminders", "my reminders"),
    ),
    FuzzyCommand(
        'lifeos create reminders --title "<TEXT>" --due-at <TIMESTAMP> --notify true --alert-offset-minutes 10 0',
        ("remind me", "new reminder", "add reminder"),
    ),
    FuzzyCommand(
        "lifeos run reminders snooze <ID> --version <VERSION> --minutes 10",
        ("snooze reminder", "delay reminder"),
    ),
    FuzzyCommand(
        "lifeos run reminders complete <ID> --version <VERSION>",
        ("complete reminder", "finish reminder"),
    ),
    FuzzyCommand(
        "lifeos run reminders reopen <ID> --version <VERSION>",
        ("reopen reminder", "undo completion"),
    ),
    FuzzyCommand(
        "lifeos run reminders destinations",
        ("reminder channels", "reminder delivery"),
    ),
    FuzzyCommand("lifeos list insurance", ("insurance policies", "my policies")),
    FuzzyCommand(
        'lifeos create insurance --name "<TEXT>" --insurer "<TEXT>" --category Health',
        ("new insurance policy", "add health insurance"),
    ),
    FuzzyCommand(
        "lifeos run insurance timeline <ID>",
        ("LIC policy term", "paying years", "waiting years", "income start"),
    ),
    FuzzyCommand("lifeos run insurance documents <ID>", ("policy files", "renewal receipts")),
    FuzzyCommand(
        "lifeos run insurance upload-document <ID> --version <VERSION> --file <FILE>",
        ("upload policy document", "save insurance receipt"),
    ),
    FuzzyCommand("lifeos run insurance summary", ("coverage totals", "annual premiums")),
    FuzzyCommand(
        "lifeos run insurance schedule",
        ("insurance due dates", "policy maturity", "premium schedule"),
    ),
    FuzzyCommand("lifeos run insurance payments", ("premium history",)),
    FuzzyCommand(
        "lifeos run insurance record-payment <ID> --version <VERSION>",
        ("record premium", "log insurance payment"),
    ),
    FuzzyCommand("lifeos run insurance claims", ("insurance claims", "claim status")),
    FuzzyCommand(
        'lifeos run insurance add-claim <ID> --version <VERSION> --title "<TEXT>" --amount <AMOUNT>',
        ("new insurance claim", "log claim"),
    ),
    FuzzyCommand("lifeos run insurance nominees", ("insurance beneficiaries", "nominee directory")),
    FuzzyCommand(
        "lifeos run insurance set-nominees <ID> --version <VERSION> --input <FILE>",
        ("allocate nominee shares",),
    ),
    FuzzyCommand(
        "lifeos list maintenance",
        ("maintenance tasks", "repairs", "upkeep", "service schedule"),
    ),
    FuzzyCommand(
        "lifeos list maintenance --filter status overdue",
        ("overdue maintenance", "due repairs"),
    ),
    FuzzyCommand(
        'lifeos create maintenance --name "<TEXT>" --category <CATEGORY> --frequency-months <INT>',
        ("new maintenance task", "add repair", "add service reminder"),
    ),
    FuzzyCommand(
        "lifeos run maintenance due-schedule",
        ("due schedule", "effective status", "upcoming maintenance"),
    ),
    FuzzyCommand(
        "lifeos run maintenance log-completion <ID> --version <VERSION> --input <FILE>",
        ("complete maintenance", "log service", "record repair"),
    ),
    FuzzyCommand(
        "lifeos list crop-history",
        ("crop history", "farm records", "harvest records", "crop cycles"),
    ),
    FuzzyCommand(
        "lifeos list crop-history --filter crop_id <CROP_ID>",
        ("filter crop history", "records for crop"),
    ),
    FuzzyCommand(
        "lifeos get crop-history <ID>",
        ("inspect crop record", "show crop period", "crop details"),
    ),
    FuzzyCommand(
        'lifeos create crop-history --crop-id <CROP_ID> --schedule-period "<TEXT>"',
        ("new crop record", "add harvest period", "log crop cycle"),
    ),
    FuzzyCommand(
        'lifeos update crop-history <ID> --version <VERSION> --notes "<TEXT>"',
        ("edit crop record", "update crop notes"),
    ),
    FuzzyCommand(
        "lifeos delete crop-history <ID> --version <VERSION> --yes",
        ("delete crop record", "remove crop period"),
    ),
    FuzzyCommand(
        "lifeos run crop-history period-lock-status --filter crop_id <CROP_ID> --filter schedule_period <PERIOD>",
        ("crop period lock status", "check period lock", "is crop period locked"),
    ),
    FuzzyCommand(
        "lifeos run crop-history lock-period --crop-id <CROP_ID> --schedule-period <PERIOD> --yes",
        ("lock crop period", "freeze harvest period"),
    ),
    FuzzyCommand(
        "lifeos run crop-history unlock-period --crop-id <CROP_ID> --schedule-period <PERIOD> --yes",
        ("unlock crop period", "unfreeze harvest period"),
    ),
    FuzzyCommand(
        'lifeos run crop-history rename-crop --crop-id <CROP_ID> --new-crop-id <NEW_CROP_ID> --name "<TEXT>" --yes',
        (
            "rename crop",
            "change crop name",
            "rename crop id",
            "fix crop label",
        ),
    ),
    FuzzyCommand(
        "lifeos list recurring-expenses",
        ("subscriptions", "recurring bills", "monthly charges"),
    ),
    FuzzyCommand(
        "lifeos run recurring-expenses renew <ID> --version <VERSION>",
        ("renew subscription", "advance renewal date"),
    ),
    FuzzyCommand(
        "lifeos list expense-spaces",
        ("trip expenses", "project budgets", "expense spaces"),
    ),
    FuzzyCommand(
        "lifeos run expense-spaces analytics <ID>",
        ("space analytics", "expense space breakdown", "space spend report"),
    ),
    FuzzyCommand(
        "lifeos run expense-spaces report-download <ID>",
        ("space pdf report", "download expense space report", "export space pdf"),
    ),
    FuzzyCommand(
        "lifeos list expense-spaces.entries",
        ("space entries", "project spending entries"),
    ),
    FuzzyCommand(
        "lifeos list emi-tracker",
        ("loans", "emi", "mortgage", "debt tracker"),
    ),
    FuzzyCommand(
        "lifeos run emi-tracker schedule <ID>",
        ("amortization", "emi schedule", "loan payoff"),
    ),
    FuzzyCommand(
        "lifeos run emi-tracker simulate <ID>",
        ("simulate loan", "extra payment", "prepayment calculator", "what if emi"),
    ),
    FuzzyCommand(
        "lifeos run emi-tracker record-payment <ID>",
        ("log emi payment", "pay emi", "mark loan payment"),
    ),
    FuzzyCommand(
        "lifeos run emi-tracker record-prepayment <ID>",
        ("loan prepayment", "part payment", "extra principal payment"),
    ),
    FuzzyCommand(
        "lifeos run emi-tracker record-rate-change <ID>",
        ("floating rate change", "interest rate update", "loan rate reset"),
    ),
    FuzzyCommand(
        "lifeos run emi-tracker export-schedule <ID>",
        ("export emi csv", "download loan schedule", "amortization csv"),
    ),
    FuzzyCommand(
        "lifeos list lending",
        ("money lent", "borrowers", "lending loans"),
    ),
    FuzzyCommand(
        "lifeos run lending borrowers",
        ("list borrowers", "lending contacts", "people borrowers"),
    ),
    FuzzyCommand(
        "lifeos run lending repay <ID>",
        ("record repayment", "repay loan", "log loan repayment"),
    ),
    FuzzyCommand(
        "lifeos list calculators",
        ("sip", "emi calculator", "tax", "converters"),
    ),
    FuzzyCommand(
        "lifeos run calculators calculate <ID>",
        ("compute calculator", "run sip", "calculate"),
    ),
    FuzzyCommand(
        "lifeos list analytics",
        ("metrics", "visits", "traffic events"),
    ),
    FuzzyCommand(
        "lifeos run analytics summary",
        ("analytics report", "visit summary", "top pages"),
    ),
    FuzzyCommand(
        "lifeos list shopping-list",
        ("groceries", "shopping list", "buy list"),
    ),
    FuzzyCommand(
        "lifeos list shopping-list --filter completed false",
        ("open shopping lists", "active groceries", "pending shopping list"),
    ),
    FuzzyCommand(
        'lifeos list shopping-list --filter search "<TEXT>"',
        ("search shopping list", "find grocery item", "find shopping list"),
    ),
    FuzzyCommand(
        "lifeos run shopping-list duplicate <ID>",
        ("copy shopping list", "duplicate groceries", "clone shopping list"),
    ),
    FuzzyCommand(
        "lifeos run shopping-list add-item <ID>",
        ("add grocery item", "add shopping item", "add to shopping list"),
    ),
    FuzzyCommand(
        "lifeos run shopping-list check-item <ID>",
        ("check off grocery", "mark purchased", "toggle shopping item"),
    ),
    FuzzyCommand(
        "lifeos list ai-usage",
        ("llm tokens", "openai cost", "anthropic usage", "ai spend"),
    ),
    FuzzyCommand(
        "lifeos list ai-usage --filter provider <PROVIDER>",
        ("filter ai usage", "openai usage", "anthropic tokens", "provider spend"),
    ),
    FuzzyCommand(
        "lifeos list ai-usage --filter synced <BOOL>",
        ("synced ai usage", "manual ai usage", "imported llm usage"),
    ),
    FuzzyCommand(
        "lifeos run ai-usage provider-summaries",
        ("ai providers", "provider usage"),
    ),
    FuzzyCommand(
        "lifeos run ai-usage limits",
        ("ai rate limits", "openai limits", "anthropic limits", "provider limits"),
    ),
    FuzzyCommand(
        "lifeos run ai-usage sync --days <DAYS>",
        ("sync ai usage", "refresh llm usage", "import openai usage"),
    ),
    FuzzyCommand(
        "lifeos list vehicle",
        ("car", "vehicles", "service log", "fuel log"),
    ),
    FuzzyCommand(
        "lifeos list slides",
        ("presentations", "decks", "talks", "slides"),
    ),
    FuzzyCommand(
        "lifeos list slides --filter format <FORMAT>",
        ("marp slides", "pdf decks", "pptx slides", "filter slides by format"),
    ),
    FuzzyCommand(
        "lifeos list slides --filter visibility <VISIBILITY>",
        ("public decks", "private slides", "link only decks", "filter slides by visibility"),
    ),
    FuzzyCommand(
        "lifeos run slides link <ID> --version <VERSION> --deck-url <URL>",
        ("link deck", "attach deck url", "slides link"),
    ),
    FuzzyCommand(
        "lifeos run slides download <ID>",
        ("download deck", "export marp", "save slides"),
    ),
    FuzzyCommand(
        "lifeos run slides set-visibility <ID> --version <VERSION> --visibility <VISIBILITY>",
        ("deck visibility", "make slides public", "make deck private"),
    ),
    FuzzyCommand(
        "lifeos list bills",
        ("receipts", "invoices", "bills"),
    ),
    FuzzyCommand(
        "lifeos list bills.folders",
        ("bill folders", "organize bills"),
    ),
    FuzzyCommand(
        "lifeos list warranty",
        ("warranties", "coverage", "devices", "appliances"),
    ),
    FuzzyCommand(
        "lifeos list warranty --filter category <CATEGORY>",
        ("appliance warranty", "electronics warranty", "computer warranty", "mobile warranty"),
    ),
    FuzzyCommand(
        "lifeos list warranty --filter archived <TEXT>",
        ("archived warranties", "active warranties", "hidden warranties"),
    ),
    FuzzyCommand(
        'lifeos list warranty --filter search "<TEXT>"',
        ("search warranties", "find serial number", "find brand", "find warranty"),
    ),
    FuzzyCommand(
        'lifeos create warranty --name "<TEXT>" --category <CATEGORY>',
        ("add warranty", "track device", "new appliance", "register warranty"),
    ),
    FuzzyCommand(
        "lifeos run warranty archive <ID> --version <VERSION>",
        ("archive warranty", "retire warranty"),
    ),
    FuzzyCommand(
        "lifeos run warranty unarchive <ID> --version <VERSION>",
        ("restore warranty", "unarchive warranty"),
    ),
    FuzzyCommand(
        "lifeos list portfolio",
        ("profile", "bio", "portfolio"),
    ),
    FuzzyCommand(
        "lifeos list binge",
        ("movies", "series", "anime", "watchlist", "shows"),
    ),
    FuzzyCommand(
        "lifeos list binge --filter status <STATUS>",
        ("currently watching", "to watch", "completed shows", "watchlist filter"),
    ),
    FuzzyCommand(
        "lifeos list binge --filter type <TYPE>",
        ("filter movies", "filter anime", "filter series", "documentaries"),
    ),
    FuzzyCommand(
        'lifeos list binge --filter search "<TEXT>"',
        ("search watchlist", "find movie", "find show"),
    ),
    FuzzyCommand(
        'lifeos create binge --title "<TEXT>" --type <TYPE> --status <STATUS>',
        ("add movie", "add show", "add anime", "track watch"),
    ),
    FuzzyCommand(
        "lifeos update binge <ID> --version <VERSION> --status <STATUS> --rating <INT>",
        ("update watch status", "rate movie", "rate show", "update episode"),
    ),
    FuzzyCommand(
        "lifeos run binge summary",
        ("what to watch next", "watchlist summary", "binge stats"),
    ),
    FuzzyCommand(
        "lifeos list fitness",
        ("workouts", "training", "exercise log", "gym sessions"),
    ),
    FuzzyCommand(
        "lifeos list fitness --filter activity <ACTIVITY>",
        ("filter workouts", "strength workouts", "running log", "cardio"),
    ),
    FuzzyCommand(
        "lifeos list fitness --filter from <YYYY-MM-DD> --filter to <YYYY-MM-DD>",
        ("workout date range", "workouts this week", "training history"),
    ),
    FuzzyCommand(
        'lifeos create fitness --date <YYYY-MM-DD> --activity <ACTIVITY> --title "<TEXT>" --duration <MINUTES>',
        ("log workout", "add workout", "record gym", "new workout"),
    ),
    FuzzyCommand(
        "lifeos update fitness <ID> --version <VERSION> --duration <MINUTES>",
        ("edit workout", "update workout duration"),
    ),
    FuzzyCommand(
        "lifeos create fitness.bca --input <JSON_FILE> --report <REPORT_FILE>",
        ("attach bca report", "import inbody scan", "body composition pdf"),
    ),
    FuzzyCommand(
        "lifeos list fitness.bca",
        ("body composition", "bca scans", "inbody", "body fat"),
    ),
    FuzzyCommand(
        "lifeos create fitness.bca --date <YYYY-MM-DD> --weight-kg <KG> --body-fat-percent <PERCENT> --skeletal-muscle-mass-kg <KG>",
        ("log bca scan", "add body composition", "record inbody"),
    ),
    FuzzyCommand(
        "lifeos list fitness.weigh-ins",
        ("weigh-ins", "weight log", "body weight", "scale"),
    ),
    FuzzyCommand(
        "lifeos create fitness.weigh-ins --date <YYYY-MM-DD> --weight-kg <KG>",
        ("log weight", "add weigh-in", "record weight"),
    ),
    FuzzyCommand("lifeos update-self --check", ("upgrade", "new version", "update cli")),
    FuzzyCommand("lifeos tui", ("dashboard", "interactive", "browse app")),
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
# The picker (a small Textual app)


class QueryInput(Input):
    """Input that hands Tab to the app instead of moving focus."""

    async def _on_key(self, event) -> None:  # type: ignore[override]
        if event.key == "tab":
            event.stop()
            event.prevent_default()
            self.app.action_fill()
            return
        await super()._on_key(event)


class FuzzyApp(App):
    """The fuzzy picker screen: query line, ranked matches, footer."""

    BINDINGS = [
        ("escape", "cancel", "Cancel"),
        ("enter", "run", "Run"),
    ]

    CSS = """
    #header {
        dock: top;
        height: 1;
        padding: 0 1;
        text-style: bold;
        color: $accent;
    }
    #query {
        margin: 0 1;
    }
    #results {
        height: 1fr;
        padding: 0 1;
    }
    #footer {
        dock: bottom;
        height: 1;
        padding: 0 1;
        color: $text-muted;
    }
    """

    def __init__(self) -> None:
        super().__init__()
        self._ranked: list[tuple[float, FuzzyCommand]] = []
        self._selected = 0
        self._fill_state = 0
        self._filled_text: str | None = None
        self._filling = False

    def compose(self) -> ComposeResult:
        yield Label(" LIFEOS / COMMAND FINDER", id="header")
        yield QueryInput(placeholder="type a fuzzy query…", id="query")
        yield ListView(id="results")
        yield Label(DEFAULT_FOOTER, id="footer")

    def on_mount(self) -> None:
        self._set_footer(DEFAULT_FOOTER)
        self._refresh_ranking("")
        self.query_one("#query", QueryInput).focus()

    # ------------------------------------------------------------------
    # Query handling

    def on_input_changed(self, event: Input.Changed) -> None:
        if event.input.id != "query" or self._filling:
            return
        if event.value and event.value == self._filled_text:
            # Our own Tab-fill echoed back after the guard was lifted;
            # treat it as unchanged rather than a fresh edit.
            return
        self._refresh_ranking(event.value)

    def _refresh_ranking(self, query: str) -> None:
        self._ranked = rank_commands(query)
        self._selected = 0
        self._fill_state = 0
        self._filled_text = None
        self._populate()
        self._set_footer(DEFAULT_FOOTER)

    def _populate(self) -> None:
        listing = self.query_one("#results", ListView)
        listing.clear()
        for score, command in self._ranked:
            pct = f"{int(round(score * 100)):3d}%" if score < 1.0 else "    "
            label = Label(f"{pct}  {command.text}")
            item = ListItem(label)
            item.data = command.text  # type: ignore[attr-defined]
            listing.append(item)

    def on_list_view_highlighted(self, event: ListView.Highlighted) -> None:
        if event.list_view.id == "results":
            listing = self.query_one("#results", ListView)
            if listing.highlighted_child is not None:
                self._selected = listing.highlighted_child

    # ------------------------------------------------------------------
    # Tab fill / Enter run / Esc cancel

    def action_fill(self) -> None:
        if not self._ranked:
            self._set_footer("no match — keep typing, or Esc to quit")
            return
        listing = self.query_one("#results", ListView)
        highlighted = listing.highlighted_child
        selected_index = 0
        if highlighted is not None:
            try:
                selected_index = listing.children.index(highlighted)
            except ValueError:  # pragma: no cover - defensive
                selected_index = 0
        if self.query_one("#query", QueryInput).value != (self._filled_text or ""):
            self._fill_state = selected_index
        else:
            self._fill_state = choose_fill_index(len(self._ranked), self._fill_state, False)
        text = self._ranked[self._fill_state][1].text
        self._filling = True
        self.query_one("#query", QueryInput).value = text
        self._filling = False
        self._filled_text = text
        self._selected = selected_index
        self._set_footer("edit the line, then Enter to run · Tab again for the next match")

    def on_input_submitted(self, event: Input.Submitted) -> None:
        if event.input.id == "query":
            self.action_run()

    def action_run(self) -> None:
        line = self.query_one("#query", QueryInput).value
        try:
            tokens = shlex.split(line)
        except ValueError as error:
            self._set_footer(f"cannot parse line: {error}")
            return
        if tokens and tokens[0] in ("lifeos", "./lifeos"):
            tokens = tokens[1:]
        missing = unresolved_placeholders(tokens)
        if missing:
            self._set_footer("replace before running: " + ", ".join(missing))
            return
        self.exit(line)

    def action_cancel(self) -> None:
        self.exit(None)

    def _set_footer(self, text: str) -> None:
        self.query_one("#footer", Label).update(text)


def run_picker() -> str | None:
    """Run the picker; returns the accepted line or None."""
    app = FuzzyApp()
    app.run()
    return app.return_value
