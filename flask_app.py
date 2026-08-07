from __future__ import annotations

import json
import os
import re
from copy import deepcopy
from datetime import datetime
from pathlib import Path
from typing import Any

from flask import Flask, jsonify, redirect, render_template, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash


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
    },
    "accounts": [
        {"id": "bank", "name": "Bank savings", "kind": "bank", "balance": 0},
        {"id": "sweep", "name": "Sweep", "kind": "investment", "balance": 0, "principal": 0, "returns": 0},
        {"id": "fd", "name": "FD", "kind": "investment", "balance": 0, "principal": 0, "returns": 0, "maturityDate": "", "matured": False},
        {"id": "mutual_funds", "name": "Mutual funds", "kind": "investment", "balance": 0, "principal": 0, "returns": 0},
        {"id": "stocks_index", "name": "Stocks / Index", "kind": "investment", "balance": 0, "principal": 0, "returns": 0},
    ],
    "transactions": [],
    "portfolioLogs": [],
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
    path.write_text(json.dumps(data, indent=2, sort_keys=True), encoding="utf-8")


def safe_username(username: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_.-]", "_", username.strip().lower())


def load_users() -> dict[str, Any]:
    ensure_storage()
    return read_json(USERS_FILE, {})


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
    state["transactions"] = raw.get("transactions") or []
    state["portfolioLogs"] = raw.get("portfolioLogs") or []
    return state


def normalize_accounts(accounts: list[dict[str, Any]]) -> list[dict[str, Any]]:
    defaults = {account["id"]: deepcopy(account) for account in DEFAULT_STATE["accounts"]}
    normalized = []
    bank_cash_to_merge = 0
    for account in accounts:
        account_id = account.get("id")
        if account_id == "cash":
            bank_cash_to_merge += Number(account.get("balance", 0))
            continue
        base = defaults.get(account_id, deepcopy(account))
        merged = {**base, **account}
        if merged.get("kind") == "cash":
            merged["kind"] = "bank" if account_id == "bank" else "investment"
        if merged.get("kind") == "investment":
            merged["principal"] = Number(merged.get("principal", merged.get("balance", 0)))
            merged["returns"] = Number(merged.get("returns", 0))
            merged["balance"] = merged["principal"] + merged["returns"]
        normalized.append(merged)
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
        if user and check_password_hash(user["password_hash"], password):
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
        if len(username) < 3:
            error = "Username must be at least 3 characters."
        elif len(password) < 8:
            error = "Password must be at least 8 characters."
        else:
            users = load_users()
            if username in users:
                error = "That username already exists."
            else:
                users[username] = {
                    "password_hash": generate_password_hash(password, method="pbkdf2:sha256"),
                    "created_at": datetime.utcnow().isoformat() + "Z",
                }
                save_users(users)
                save_state(username, DEFAULT_STATE)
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
