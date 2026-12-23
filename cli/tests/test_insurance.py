"""Insurance policy flags, reports and nested entries."""

import shlex

import pytest

from lifeos import commands, fuzzy
from lifeos.errors import LocalError
from lifeos.main import build_parser, collect_typed_flags


def parse_flags(command: str):
    args, extra = build_parser().parse_known_args(shlex.split(command))
    return commands.build_input(
        args.resource, getattr(args, "action", args.command), collect_typed_flags(extra), None
    )


def test_policy_fields_and_allocations() -> None:
    assert parse_flags(
        'create insurance --name "Family cover" --insurer Example --category Health '
        "--premium 18.25 --first-due 2024-04-30 --pay-until 2030-01-20 --notify true "
        "--nominee Jo Parent 60 --nominee Alex Sibling 40"
    ) == {
        "name": "Family cover",
        "insurer": "Example",
        "category": "Health",
        "premium": 18.25,
        "firstDue": "2024-04-30",
        "payUntil": "2030-01-20",
        "notify": True,
        "nominees": [
            {"name": "Jo", "relation": "Parent", "share": 60},
            {"name": "Alex", "relation": "Sibling", "share": 40},
        ],
    }
    assert parse_flags("update insurance ID --notify false") == {"notify": False}
    assert parse_flags("run insurance set-nominees ID --nominee Jo Parent 100") == {
        "nominees": [{"name": "Jo", "relation": "Parent", "share": 100}]
    }


def test_reports_and_entries() -> None:
    assert parse_flags("run insurance schedule --as-of 2026-12-01 --kind Premium --limit 2") == {
        "asOf": "2026-12-01",
        "kind": "Premium",
        "limit": 2,
    }
    assert parse_flags("run insurance record-payment ID --amount 30.25 --reference abc") == {
        "amount": 30.25,
        "reference": "abc",
    }
    assert parse_flags(
        'run insurance update-claim ID --index 0 --status "In review" '
        "--follow-up 2026-12-01 --received 0"
    ) == {"index": 0, "status": "In review", "followUp": "2026-12-01", "received": 0}
    assert "run insurance schedule" in fuzzy.rank_commands("premium schedule")[0][1].text


@pytest.mark.parametrize(
    "args",
    [
        "delete-payment ID --index -1",
        "add-claim ID --amount 0",
        "record-payment ID --amount nan",
        "set-nominees ID --nominee Jo Parent",
        "update-claim ID --unknown field",
        "schedule --limit 0",
        "schedule --limit 1 --limit 2",
        "schedule --limit abc",
        "add-claim ID --amount 1 --amount 2",
        "add-claim ID --amount 1e999",
        "update-claim ID --received 0 --received 1",
        "update-claim ID --index 0 --index 1",
        "update-claim ID --index abc",
        "update-claim ID --received nan",
        "update-claim ID --received 1e999",
    ],
)
def test_reject_invalid_flags(args: str) -> None:
    with pytest.raises(LocalError):
        parse_flags("run insurance " + args)


@pytest.mark.asyncio
async def test_terminal_insurance_forms_and_reports(monkeypatch) -> None:
    from conftest import VALID_TOKEN
    from fake_server import FakeServer
    from textual.widgets import DataTable, Input

    from lifeos.http import CliHttpClient
    from lifeos.ui.app import LifeosApp
    from lifeos.ui.context import AppContext
    from lifeos.ui.screens.form import FormScreen
    from lifeos.ui.screens.insurance import InsuranceReport

    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=FakeServer().transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        record = {
            "id": "a" * 24,
            "version": "v1-" + "a" * 32,
            "payload": {"notes": "Clear", "nominees": [{"name": "Jo", "share": 100}]},
        }
        screen = FormScreen("insurance", {}, {"name": "update"}, record=record)
        await app.push_screen(screen)
        await pilot.pause()
        screen.query_one("#field-notes", Input).value = ""
        assert screen._build_body()["input"] == {"notes": ""}
        screen.query_one("#field-nominees", Input).value = "[]"
        assert screen._build_body()["input"]["nominees"] == []
        report = FormScreen("insurance", {}, {"name": "summary", "mode": "read"})
        await app.push_screen(report)
        await pilot.pause()
        assert report._build_body() == {}
        report.query_one("#report-policy", Input).value = record["id"]
        assert report._build_body() == {"id": record["id"]}
        report._succeeded({"data": {"active": 1, "currencies": [{"currency": "INR", "paid": 10}]}})
        await pilot.pause()
        assert isinstance(app.screen, InsuranceReport)
        assert app.screen.query_one(DataTable).row_count == 1
        await pilot.press("escape")
        assert app.screen is report

        history = FormScreen("insurance", {}, {"name": "payments", "mode": "read"})
        await app.push_screen(history)
        await pilot.pause()
        history.query_one("#field-limit", Input).value = "1"
        submitted = []
        monkeypatch.setattr(history, "_submit", submitted.append)
        history._succeeded({"data": [{"paid": "2024-02-01"}], "meta": {"nextCursor": "next"}})
        await pilot.pause()
        await pilot.press("n")
        assert submitted == [{"input": {"cursor": "next", "limit": 1}}]
        history._succeeded({"data": [], "meta": {"nextCursor": None}})
        await pilot.pause()
        await pilot.press("n")
        assert isinstance(app.screen, InsuranceReport)
        assert app.screen.query_one(DataTable).row_count == 0


def test_versioned_commands_and_discovery(monkeypatch, capsys) -> None:
    from unittest.mock import Mock

    versioned = {
        "state": "available",
        "method": "POST",
        "requiresId": True,
        "requiresVersion": True,
    }
    entry = {
        "name": "insurance",
        "owner": "insurance",
        "actions": [
            {**versioned, "name": "archive"},
            {
                **versioned,
                "name": "set-nominees",
                "inputSchema": {"required": ["nominees"], "properties": {"nominees": {}}},
            },
            {
                **versioned,
                "name": "delete-payment",
                "requiresConfirmation": True,
                "inputSchema": {
                    "required": ["index"],
                    "properties": {"index": {"type": "integer"}},
                },
            },
            {
                "name": "payments",
                "state": "available",
                "outputKind": "list",
                "tableColumns": ["paid", "amount"],
            },
        ],
    }
    monkeypatch.setattr(commands, "fetch_capabilities", lambda _: {"resources": [entry]})
    client = Mock()

    def invoke(text):
        args, extra = build_parser().parse_known_args(shlex.split(text))
        args.flags = collect_typed_flags(extra)
        return commands.cmd_run(args, client)

    args = build_parser().parse_args(["describe", "insurance", "--format", "table"])
    commands.cmd_describe(args, client)
    output = capsys.readouterr().out
    assert "--nominee" in output and "--index" in output

    with pytest.raises(LocalError, match="--nominee NAME RELATION SHARE"):
        invoke("run insurance set-nominees ID --version V")
    with pytest.raises(LocalError, match="record id"):
        invoke("run insurance archive")
    with pytest.raises(LocalError, match="--yes"):
        invoke("run insurance delete-payment ID --index 1 --version V")
    client.request.assert_not_called()
    client.request.return_value = {
        "success": True,
        "meta": {"apiVersion": 1},
        "data": {"id": "ID", "version": "V2"},
    }
    invoke("run insurance delete-payment ID --index 1 --version V --yes")
    client.request.assert_called_once_with(
        "POST",
        "/resources/insurance/delete-payment",
        json_body={"id": "ID", "version": "V", "input": {"index": 1}, "confirmed": True},
        query={},
    )
    client.request.return_value = {
        "success": True,
        "data": [{"paid": "2024-01-15", "amount": 500}],
        "meta": {"apiVersion": 1, "nextCursor": "next"},
    }
    invoke("run insurance payments ID --limit 1 --format table")
    text = capsys.readouterr().out
    assert "2024-01-15" in text and "500" in text and "--cursor next" in text

    monkeypatch.setattr(commands, "is_headless", lambda: False)
    monkeypatch.setattr("builtins.input", lambda prompt: "no")
    client.request.return_value = {
        "success": True,
        "meta": {"apiVersion": 1},
        "data": {"version": "latest"},
    }
    with pytest.raises(LocalError, match="Aborted"):
        invoke("run insurance archive ID")
    client.request.assert_called_with("GET", "/resources/insurance/get", query={"id": "ID"})
    monkeypatch.setattr("builtins.input", lambda prompt: "yes")
    invoke("run insurance archive ID")
    assert client.request.call_args.kwargs["json_body"] == {"id": "ID", "version": "latest"}


@pytest.mark.asyncio
async def test_terminal_policy_deletion_and_payment_actions(monkeypatch) -> None:
    from conftest import VALID_TOKEN
    from fake_server import FakeServer
    from textual.widgets import Input

    from lifeos.http import CliHttpClient
    from lifeos.ui.app import LifeosApp
    from lifeos.ui.context import AppContext
    from lifeos.ui.screens.form import DeleteModal, FormScreen
    from lifeos.ui.screens.records import RecordsScreen

    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=FakeServer().transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        record = {"id": "a" * 24, "version": "V", "payload": {"name": "Family"}}
        decisions = []
        modal = DeleteModal("insurance", record)
        await app.push_screen(modal, decisions.append)
        await pilot.pause()
        modal.query_one(Input).focus()
        await pilot.press("enter")
        assert not decisions and app.screen is modal
        modal.query_one(Input).value = "delete"
        await pilot.press("enter")
        assert decisions == [True]
        await app.push_screen(DeleteModal("insurance", record), decisions.append)
        await pilot.press("escape")
        assert decisions == [True, None]

        action = {
            "name": "delete-payment",
            "requiresId": True,
            "requiresVersion": True,
            "requiresConfirmation": True,
            "inputSchema": {"required": ["index"]},
        }
        listing = RecordsScreen("insurance", {"actions": [action]})
        monkeypatch.setattr(listing, "reload", lambda: None)
        await app.push_screen(listing)
        listing._actions_modal_closed((action, record))
        await pilot.pause()
        form = app.screen
        assert isinstance(form, FormScreen)
        submitted = []
        monkeypatch.setattr(form, "_submit", submitted.append)
        form.query_one("#field-index", Input).value = "0"
        form.action_submit()
        assert not submitted
        form.query_one("#form-confirm", Input).value = "yes"
        form.action_submit()
        assert submitted == [
            {"id": record["id"], "version": "V", "input": {"index": 0}, "confirmed": True}
        ]


def test_life_terms_and_examples():
    assert parse_flags(
        "create insurance --category Life --lic-plan labh-16 --prior-payments 10"
    ) == {"category": "Life", "licPlan": "labh-16", "priorPayments": 10}
    assert parse_flags(
        "update insurance ID --term-type Maturity --paying-years 15 "
        "--waiting-years 5 --payout-every 5 --payout-amount 1234.56"
    ) == {
        "termType": "Maturity",
        "payingYears": 15,
        "waitingYears": 5,
        "payoutEvery": 5,
        "payoutAmount": 1234.56,
    }
    assert parse_flags("run insurance timeline ID --as-of 2025-01-01") == {"asOf": "2025-01-01"}
    with pytest.raises(LocalError):
        parse_flags("update insurance ID --waiting-years -1")
    assert "insurance timeline" in fuzzy.rank_commands("paying years")[0][1].text


def test_document_flags_and_local_paths(tmp_path):
    from lifeos import insurance_files

    source = tmp_path / "receipt.pdf"
    source.write_bytes(b"test")
    fields = parse_flags(
        f'run insurance upload-document ID --file {source} --name April --category "Renewal receipts"'
    )
    insurance_files.prepare("upload-document", fields, typed=True)
    assert fields == {
        "name": "April",
        "category": "Renewal receipts",
        "filename": "receipt.pdf",
        "data": "dGVzdA==",
    }
    assert parse_flags("run insurance rename-category ID --category Tax --name Proof") == {
        "category": "Tax",
        "name": "Proof",
    }
    fields = parse_flags(
        f"run insurance download-document ID --document-id ABC --output {tmp_path / 'copy'}"
    )
    target = insurance_files.prepare("download-document", fields, typed=True)
    assert fields == {"documentId": "ABC"}
    envelope = {"data": {"size": 4, "data": "dGVzdA=="}}
    insurance_files.save_download(envelope, target)
    assert target.read_bytes() == b"test"
    assert target.stat().st_mode & 0o077 == 0
    assert envelope["data"] == {"size": 4, "savedTo": str(target)}
    with pytest.raises(LocalError, match="exists"):
        insurance_files.save_download({"data": {"size": 1, "data": "YQ=="}}, target)
    assert target.read_bytes() == b"test"


def test_invalid_insurance_files(tmp_path):
    from lifeos import insurance_files

    with pytest.raises(LocalError):
        insurance_files.prepare("upload-document", {"file": str(tmp_path)}, typed=False)
    with pytest.raises(LocalError):
        insurance_files.prepare("download-document", {"output": str(tmp_path)}, typed=False)
    with pytest.raises(LocalError):
        insurance_files.prepare("download-document", {}, typed=True)
    with pytest.raises(LocalError):
        insurance_files.prepare("upload-document", {}, typed=True)
    with pytest.raises(LocalError):
        insurance_files.prepare("upload-document", {"file": str(tmp_path)}, typed=True)
    for data in (b"", b"x" * (insurance_files.MAX_BYTES + 1)):
        (tmp_path / "file").write_bytes(data)
        with pytest.raises(LocalError):
            insurance_files.prepare("upload-document", {"file": str(tmp_path / "file")}, typed=True)
    for data in ("invalid!", "YQ=="):
        with pytest.raises(LocalError):
            insurance_files.save_download({"data": {"size": 2, "data": data}}, tmp_path / "bad")
        assert not (tmp_path / "bad").exists()


def test_chunked_upload_preserves_metadata_and_returns_only_completed_policy():
    import base64

    from lifeos.insurance_files import PART_BYTES, send_upload

    action = {"inputSchema": {"properties": {"chunk": {}}}}
    raw = b"a" * (2 * PART_BYTES + 1)
    fields = {"filename": "scan.pdf", "name": "Scan", "category": "Other"}
    body = {"id": "p", "version": "v", "input": {**fields, "data": base64.b64encode(raw).decode()}}
    received = bytearray()
    completed = {"data": {"id": "p", "payload": {}, "version": "next"}}

    def send(request):
        part = request["input"].copy()
        chunk = part.pop("chunk")
        data = base64.b64decode(part.pop("data"), validate=True)
        assert request["id"] == "p" and request["version"] == "v"
        assert part == fields
        assert chunk.get("uploadId") == ("transfer" if received else None)
        assert chunk["offset"] == len(received) and chunk["total"] == len(raw)
        assert len(data) <= PART_BYTES
        received.extend(data)
        if len(received) == len(raw):
            return completed
        return {"data": {"uploadId": "transfer", "nextOffset": len(received)}}

    assert send_upload(action, body, send) is completed
    assert received == raw
    assert send_upload({}, body, lambda request: request) is body
    body["input"]["data"] = base64.b64encode(raw[:PART_BYTES]).decode()
    assert send_upload(action, body, lambda request: request) is body


def test_upload_stops_on_bad_acknowledgement_or_invalid_input():
    from lifeos.errors import CompatibilityError
    from lifeos.insurance_files import MAX_BYTES, PART_BYTES, PART_CHARS, send_upload

    action = {"inputSchema": {"properties": {"chunk": {}}}}
    body = {"id": "p", "input": {"data": "AAAA" * (PART_CHARS // 4 + 1)}}
    ack = {"data": {"uploadId": "transfer", "nextOffset": PART_BYTES}}
    for responses in [[{}], [{"data": {"uploadId": "t", "nextOffset": 1}}], [ack, ack]]:
        with pytest.raises(CompatibilityError):
            send_upload(action, body, lambda _, queue=responses: queue.pop(0))
        assert not responses
    for fields in [{"chunk": {}}, {"data": "!" * (PART_CHARS + 4)}, {"data": "A" * (MAX_BYTES * 2)}]:
        with pytest.raises(LocalError):
            send_upload(action, {"input": fields}, lambda _: pytest.fail("unexpected request"))


def test_ten_mib_upload_and_download(tmp_path):
    import base64

    from lifeos import insurance_files as files

    size = 10 * 1024 * 1024
    source = tmp_path / "policy.pdf"
    source.write_bytes(b"%PDF-" + b"a" * (size - 5))
    fields = {"category": "Policy documents", "file": str(source)}
    files.prepare("upload-document", fields, typed=True)
    body = {"id": "p", "version": "v", "input": fields}
    limit = {"maximum": size // 2}
    action = {"inputSchema": {"properties": {"chunk": {"properties": {"total": limit}}}}}
    with pytest.raises(LocalError, match="lower file limit"):
        files.send_upload(action, body, lambda _: pytest.fail("unexpected request"))
    limit["maximum"] = size
    received = bytearray()

    def send(request):
        part = request["input"]
        assert part["chunk"]["total"] == size
        assert part["chunk"]["offset"] == len(received)
        assert len(part["data"]) <= files.PART_CHARS
        received.extend(base64.b64decode(part["data"], validate=True))
        if len(received) < size:
            return {"data": {"uploadId": "transfer", "nextOffset": len(received)}}
        return {"data": {"id": "p", "payload": {}}}

    files.send_upload(action, body, send)
    copy = tmp_path / "download.pdf"
    encoded = base64.b64encode(received).decode()
    files.save_download({"data": {"size": size, "data": encoded}}, copy)
    assert copy.read_bytes() == source.read_bytes()
    # These two lengths have the same base64 length. Enforce the decoded limit.
    fields["data"] = base64.b64encode(received + b"x").decode()
    with pytest.raises(LocalError, match="10 MiB"):
        files.send_upload(action, body, lambda _: pytest.fail("unexpected request"))
