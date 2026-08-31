from __future__ import annotations

import json
import os
import re
import tempfile
from copy import deepcopy
from datetime import datetime
from pathlib import Path
from typing import Any

from flask import Flask, jsonify, redirect, render_template, request, session, url_for


BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
USER_DATA_DIR = DATA_DIR / "user_data"
USERS_FILE = DATA_DIR / "users.json"

app = Flask(__name__)
app.secret_key = os.environ.get("TRACKER_SECRET_KEY", "ophidiomaniacs-secret-key-v10")


DEFAULT_STATE: dict[str, Any] = {
    "profile": {
        "currentBalance": 0,
        "monthlySalary": 0,
        "birthday": "",
        "futureAssumptions": {},
        "futurePredictionRows": {},
        "futureProjectedSalary": {},
    },
    "accounts": [
        {"id": "bank", "name": "Bank savings", "kind": "bank", "balance": 0},
        {"id": "ultra_short", "name": "Ultra Short Fund", "kind": "investment", "balance": 0, "principal": 0, "returns": 0},
        {"id": "bank_fund", "name": "Bank Fund", "kind": "investment", "balance": 0, "principal": 0, "returns": 0},
        {"id": "mutual_funds", "name": "Mutual funds", "kind": "investment", "balance": 0, "principal": 0, "returns": 0},
        {"id": "stocks_index", "name": "Stocks / Index", "kind": "investment", "balance": 0, "principal": 0, "returns": 0},
        {"id": "us_stocks", "name": "US Stocks", "kind": "investment", "balance": 0, "principal": 0, "returns": 0},
    ],
    "bankAccounts": [],
    "transactions": [],
    "portfolioLogs": [],
    "salaryLogs": [],
    "sips": [],
    "sipInstallments": [],
}


def ensure_storage() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    USER_DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not USERS_FILE.exists():
        write_json(USERS_FILE, {})


def read_json(path: Path, fallback: Any) -> Any:
    try:
        if path.exists():
            return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        backup = path.with_suffix(f".bad-{datetime.now().strftime('%Y%m%d%H%M%S')}.json")
        path.replace(backup)
    return deepcopy(fallback)


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(data, indent=2, sort_keys=True)
    # Replace the file in one operation so a request cannot leave a half-written
    # JSON document if the process is interrupted or two requests overlap.
    fd, temp_name = tempfile.mkstemp(prefix=f".{path.name}.", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as temp_file:
            temp_file.write(serialized)
            temp_file.flush()
            os.fsync(temp_file.fileno())
        os.replace(temp_name, path)
    finally:
        if os.path.exists(temp_name):
            os.unlink(temp_name)


def safe_username(username: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_.-]", "_", username.strip().lower())


def load_users() -> dict[str, Any]:
    ensure_storage()
    users = read_json(USERS_FILE, {})
    if isinstance(users, dict) and users:
        return users

    # Recover accounts if an older non-atomic write left users.json empty or
    # malformed and read_json moved it to a timestamped .bad backup.
    backups = sorted(DATA_DIR.glob("users.bad-*.json"), key=lambda item: item.stat().st_mtime, reverse=True)
    for backup in backups:
        candidate = read_json(backup, {})
        if isinstance(candidate, dict) and candidate:
            write_json(USERS_FILE, candidate)
            return candidate
    return users if isinstance(users, dict) else {}


def save_users(users: dict[str, Any]) -> None:
    write_json(USERS_FILE, users)


def current_username() -> str | None:
    return session.get("username")


def require_login_json():
    if not current_username():
        return jsonify({"error": "Login required"}), 401
    return None


def user_state_path(username: str) -> Path:
    return USER_DATA_DIR / f"{safe_username(username)}.json"


def normalize_state(raw: dict[str, Any] | None) -> dict[str, Any]:
    state = deepcopy(DEFAULT_STATE)
    if not raw:
        return state
    incoming_profile = raw.get("profile") or {}
    for key in state["profile"]:
        if key in incoming_profile:
            state["profile"][key] = incoming_profile[key]
    incoming_accounts = raw.get("accounts") or deepcopy(DEFAULT_STATE["accounts"])
    state["accounts"] = normalize_accounts(incoming_accounts)
    state["bankAccounts"] = normalize_bank_accounts(raw.get("bankAccounts") or [])
    state["transactions"] = normalize_account_references(raw.get("transactions") or [])
    state["portfolioLogs"] = normalize_account_references(raw.get("portfolioLogs") or [])
    state["salaryLogs"] = raw.get("salaryLogs") or []
    state["sips"] = normalize_account_references(raw.get("sips") or [])
    state["sipInstallments"] = normalize_account_references(raw.get("sipInstallments") or [])
    return state


def normalize_bank_accounts(accounts: list[dict[str, Any]]) -> list[dict[str, Any]]:
    normalized = []
    for item in accounts:
        account = dict(item)
        account_id = str(account.get("id") or "").strip()
        label = str(account.get("label") or account.get("name") or "").strip()
        if not account_id or not label:
            continue
        account["id"] = account_id
        account["label"] = label
        account["balance"] = Number(account.get("balance", 0))
        account["is_default"] = bool(account.get("is_default", False))
        normalized.append(account)
    default_seen = False
    for account in normalized:
        if account["is_default"] and not default_seen:
            default_seen = True
        else:
            account["is_default"] = False
    if normalized and not default_seen:
        normalized[0]["is_default"] = True
    return normalized


def normalize_account_references(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    normalized = []
    for item in rows:
        row = dict(item)
        if row.get("account") in {"sweep", "fd"}:
            row["account"] = "bank_fund"
        if row.get("category") in {"Sweep", "FD"}:
            row["category"] = "Bank Fund"
        normalized.append(row)
    return normalized


def normalize_accounts(accounts: list[dict[str, Any]]) -> list[dict[str, Any]]:
    defaults = {account["id"]: deepcopy(account) for account in DEFAULT_STATE["accounts"]}
    bank_fund_from_legacy = {
        "principal": 0.0,
        "returns": 0.0,
    }
    normalized = []
    bank_cash_to_merge = 0
    for account in accounts:
        account_id = account.get("id")
        if account_id == "cash":
            bank_cash_to_merge += Number(account.get("balance", 0))
            continue
        if account_id in {"sweep", "fd"}:
            bank_fund_from_legacy["principal"] += Number(account.get("principal", account.get("balance", 0)))
            bank_fund_from_legacy["returns"] += Number(account.get("returns", 0))
            continue
        base = defaults.get(account_id, deepcopy(account))
        merged = {**base, **account}
        if account_id == "bank_fund":
            merged["name"] = "Bank Fund"
        if account_id == "ultra_short":
            merged["name"] = "Ultra Short Fund"
        if merged.get("kind") == "cash":
            merged["kind"] = "bank" if account_id == "bank" else "investment"
        if merged.get("kind") == "investment":
            merged["principal"] = Number(merged.get("principal", merged.get("balance", 0)))
            merged["returns"] = Number(merged.get("returns", 0))
            merged["balance"] = merged["principal"] + merged["returns"]
        normalized.append(merged)
    existing_ids = {account.get("id") for account in normalized}
    if "bank_fund" in existing_ids:
        for account in normalized:
            if account.get("id") == "bank_fund":
                account["principal"] = Number(account.get("principal", 0)) + bank_fund_from_legacy["principal"]
                account["returns"] = Number(account.get("returns", 0)) + bank_fund_from_legacy["returns"]
                account["balance"] = account["principal"] + account["returns"]
    else:
        bank_fund = deepcopy(defaults["bank_fund"])
        bank_fund["principal"] = bank_fund_from_legacy["principal"]
        bank_fund["returns"] = bank_fund_from_legacy["returns"]
        bank_fund["balance"] = bank_fund["principal"] + bank_fund["returns"]
        normalized.append(bank_fund)
    if "ultra_short" not in existing_ids:
        normalized.append(deepcopy(defaults["ultra_short"]))
    if "us_stocks" not in existing_ids:
        normalized.append(deepcopy(defaults["us_stocks"]))
    if "bank" not in {account.get("id") for account in normalized}:
        normalized.insert(0, deepcopy(defaults["bank"]))
    for account in normalized:
        if account.get("id") == "bank":
            account["balance"] = Number(account.get("balance", 0)) + bank_cash_to_merge
    return normalized


def Number(value: Any) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0


def load_state(username: str) -> dict[str, Any]:
    path = user_state_path(username)
    if not path.exists():
        write_json(path, DEFAULT_STATE)
    return normalize_state(read_json(path, DEFAULT_STATE))


def save_state(username: str, state: dict[str, Any]) -> dict[str, Any]:
    normalized = normalize_state(state)
    write_json(user_state_path(username), normalized)
    return normalized


@app.route("/")
def index():
    if not current_username():
        return redirect(url_for("login"))
    return render_template("index.html", username=current_username())


@app.route("/login", methods=["GET", "POST"])
def login():
    error = None
    if request.method == "POST":
        username = safe_username(request.form.get("username", ""))
        password = request.form.get("password", "")
        users = load_users()
        user = users.get(username)
        if user and user.get("password") == password:
            session["username"] = username
            return redirect(url_for("index"))
        error = "Invalid username or password."
    return render_template("login.html", error=error, mode="login")


@app.route("/register", methods=["GET", "POST"])
def register():
    error = None
    if request.method == "POST":
        username = safe_username(request.form.get("username", ""))
        password = request.form.get("password", "")
        birthday = request.form.get("birthday", "")
        if len(username) < 3:
            error = "Username must be at least 3 characters."
        elif len(password) < 8:
            error = "Password must be at least 8 characters."
        elif not birthday:
            error = "Birthday is required."
        else:
            users = load_users()
            if username in users:
                error = "That username already exists."
            else:
                users[username] = {
                    "password": password,
                    "created_at": datetime.utcnow().isoformat() + "Z",
                }
                save_users(users)
                state = deepcopy(DEFAULT_STATE)
                state["profile"]["birthday"] = birthday
                save_state(username, state)
                session["username"] = username
                return redirect(url_for("index"))
    return render_template("login.html", error=error, mode="register")


@app.route("/logout", methods=["POST"])
def logout():
    session.clear()
    return redirect(url_for("login"))


@app.get("/api/state")
def api_get_state():
    auth_error = require_login_json()
    if auth_error:
        return auth_error
    return jsonify(load_state(current_username()))


@app.put("/api/state")
def api_put_state():
    auth_error = require_login_json()
    if auth_error:
        return auth_error
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Expected a JSON object"}), 400
    return jsonify(save_state(current_username(), payload))


@app.post("/api/reset")
def api_reset_state():
    auth_error = require_login_json()
    if auth_error:
        return auth_error
    return jsonify(save_state(current_username(), DEFAULT_STATE))


@app.get("/health")
def health():
    return jsonify({"ok": True})


ensure_storage()


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5051, debug=True)
