#!/usr/bin/env python3
"""Check compose.production.yaml, the file that a live server runs (#274).

With no arguments it only reads the file, as Compose resolves it, and needs no Docker daemon. This runs in
`make check`.

`--images <api image> <web image>` also starts it, with made-up keys and with networks that cannot reach the
internet, so no real service is asked anything. It proves what only a running server can show: without its keys
the API stops, and with them no made-up car is offered. With a database, the tables are made by one role and the
API works with another that cannot make any. It removes everything that it starts.
"""

import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import uuid
from collections.abc import Callable
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILE = ROOT / "compose.production.yaml"
API, WEB, MIGRATE, INGEST = "kerbscope-api", "kerbscope-web", "kerbscope-migrate", "kerbscope-ingest"
MEMORY = {API: 512 * 1024**2, WEB: 256 * 1024**2, MIGRATE: 256 * 1024**2, INGEST: 256 * 1024**2}  # docs/architecture/PRODUCTION.md
DATABASE = re.search(r"image: (pgvector/\S+)", (ROOT / "backend/compose.yaml").read_text())[1]
KEYS = [
    "ConnectionStrings__kerbscope",
    "DvlaVes__ProductionApiKey",
    "DvsaMot__ApiKey",
    "DvsaMot__ClientId",
    "DvsaMot__ClientSecret",
    "DvsaMot__TokenUrl",
    "Llm__ApiKey",
    "Langfuse__SecretKey",
]
# The role that owns the tables. Only the step that makes them gets it.
OWNER = "ConnectionStrings__kerbscope_owner"
# The job that fills the tables of the search (#670). No other service gets its login or its key, which costs money.
INGEST_KEYS = {"ConnectionStrings__kerbscope": "ConnectionStrings__kerbscope_ingest", "Embeddings__ApiKey": "Embeddings__ApiKey"}
# No server has to set these. Empty here, whatever the shell holds, so the file's own values are read.
NOT_NEEDED = {
    "KERBSCOPE_LANGFUSE_KEY_FILE": "", "KERBSCOPE_LANGFUSE_PROJECT_ID": "", "KERBSCOPE_INGEST_LOGIN_FILE": "", "KERBSCOPE_INGEST_KEY_FILE": "",
}
# What a shell could hold by mistake. None of it may change the live settings.
MISTAKES = {"ASPNETCORE_ENVIRONMENT": "Testing", "KERBSCOPE_ENVIRONMENT": "Testing", "DEBUG": "*"}


def compose(*args: str, env: dict[str, str], check: bool = True, typed: str | None = None) -> subprocess.CompletedProcess[str]:
    # Compose gets an empty settings file, so it never reads this computer's own.
    command = ["docker", "compose", "--env-file", os.devnull, *args]
    result = subprocess.run(command, cwd=ROOT, env=os.environ | env, capture_output=True, text=True, timeout=180, input=typed)
    if check and result.returncode:
        raise RuntimeError(f"{' '.join(command)} failed:\n{result.stderr}")
    return result


def file_problems(config: dict) -> list[str]:
    problems = []

    def need(is_right: bool, problem: str) -> None:
        if not is_right:
            problems.append(problem)

    services, networks = config["services"], config["networks"]
    if services.keys() != MEMORY.keys():
        return [f"the services must be {', '.join(MEMORY)}"]
    for name, service in services.items():
        environment = service.get("environment") or {}
        need("ports" not in service, f"{name} opens a port on the server")
        need("build" not in service, f"{name} builds its image, but a server only downloads it")
        need(service.get("read_only") is True, f"{name} can write to its file system")
        need(service.get("cap_drop") == ["ALL"] and not service.get("cap_add"), f"{name} has added rights")
        need(service.get("security_opt") == ["no-new-privileges:true"], f"{name} can gain rights")
        extra = {"privileged", "user", "network_mode", "pid", "volumes", "env_file"} & service.keys()
        need(not extra, f"{name} has settings that this file must not have: {sorted(extra)}")
        need("DEBUG" not in environment, f"{name} sets DEBUG")
        need(not {*KEYS, *INGEST_KEYS, *INGEST_KEYS.values(), OWNER} & environment.keys(), f"{name} has a key in its environment")
        limit = int(service.get("mem_limit", 0))
        need(0 < limit == int(service.get("memswap_limit", 0)), f"{name} has no memory limit, or can swap")
        need(limit == MEMORY[name], f"{name} does not have the memory limit in the production guide")
        logging = service.get("logging", {})
        logs = {"driver": "json-file", "options": {"max-size": "10m", "max-file": "3"}}
        need(logging == logs, f"the log of {name} has no limit, or not the one in the guide")
        need(name == WEB or "caddy_net" not in service["networks"], f"{name} is on the proxy's network")
    for name in (API, WEB):
        asks = json.dumps(services[name].get("healthcheck", {}))
        need("/dev/tcp/127.0.0.1/" in asks, f"{name} has no health check that asks it directly")

    api, web, migrate, ingest = (services[name] for name in (API, WEB, MIGRATE, INGEST))
    # A release must need no new file (#267). check_file names no key file, so this is the file's own default.
    langfuse = config["secrets"].get("Langfuse__SecretKey", {}).get("file")
    need(langfuse == os.devnull, "a server with no Langfuse key must need no file for it")

    for name in INGEST_KEYS.values():
        need(config["secrets"].get(name, {}).get("file") == os.devnull, f"a server without the search's job must need no file for {name}")

    def given(service: dict) -> dict[str, str]:
        return {secret["target"].removeprefix("/run/secrets/"): secret["source"] for secret in service.get("secrets", [])}

    need(given(api) == {key: key for key in KEYS}, "the API does not get each key as a file, and only its own")
    need(given(migrate) == {"ConnectionStrings__kerbscope": OWNER}, "the database step must get the owner's login only")
    waits = api.get("depends_on", {}).get(MIGRATE, {})
    need(waits.get("condition") == "service_completed_successfully" and waits.get("required", True), "the API does not wait for the database step")
    need(migrate.get("restart") == "no", "the database step runs again after a failure")
    need(migrate["image"] == api["image"], "the database step and the API are of two releases")
    need(set(migrate["networks"]) == {"kerbscope"}, "the database step must be on Kerbscope's own network only")
    need(given(ingest) == INGEST_KEYS, "the search's job must get its own login and key only")
    need(ingest.get("profiles") == ["ingest"], "the search's job must start only when it is called, because a run costs money")
    need(ingest.get("restart") == "no", "the search's job runs again after a failure, and a run costs money")
    need(ingest["image"] == api["image"], "the search's job and the API are of two releases")
    need(set(ingest["networks"]) == {"kerbscope"}, "the search's job must be on Kerbscope's own network only")
    need("secrets" not in web, "the web server gets a key that it does not need")
    settings = api["environment"]
    need(settings.get("ASPNETCORE_ENVIRONMENT") == "Production", "the API is not set to Production")
    need(settings.get("DvlaVes__Environment") == "production", "the API is not set to DVLA's real service")
    need(set(api["networks"]) == {"kerbscope"}, "the API must be on Kerbscope's own network only")
    need(set(web["networks"]) == {"kerbscope", "caddy_net"}, "the web server must be on both networks")
    need(not networks["kerbscope"].get("internal"), "the API cannot reach DVLA, DVSA, the AI and the database")
    need(networks["caddy_net"].get("external") is True, "caddy_net is the server's, so it must be external")
    return problems


def check_file() -> list[str]:
    settings = {"KERBSCOPE_API_IMAGE": "api:example", "KERBSCOPE_WEB_IMAGE": "web:example", "KERBSCOPE_SECRETS": "/example"}
    read = ["--file", str(FILE), "--profile", "ingest", "config", "--format", "json"]
    problems = file_problems(json.loads(compose(*read, env=settings | NOT_NEEDED | MISTAKES).stdout))
    for name in settings:
        if compose(*read, env=settings | {name: ""}, check=False).returncode == 0:
            problems.append(f"the file can be used without {name}")
    return problems


class Live:
    """The production file, running on this computer in networks of its own."""

    def __init__(self, api: str, web: str):
        self.project = f"kerbscope-production-{secrets.token_hex(4)}"
        self.marker = f"KERBSCOPE-MARKER-{secrets.token_hex(12)}"
        self.web = web
        self.folder = Path(tempfile.mkdtemp(prefix="kerbscope-production-"))
        # The containers' own users read the files, so they must be open to them.
        self.folder.chmod(0o755)
        self.keys = self.folder / "keys"
        self.keys.mkdir()
        self.keys.chmod(0o755)
        # Only the networks change, and a database comes with them. Neither network can reach the internet.
        override = self.folder / "compose.yaml"
        override.write_text(
            "networks:\n  kerbscope:\n    internal: true\n"
            "  caddy_net:\n    external: false\n    internal: true\n"
            f"services:\n  db:\n    image: {DATABASE}\n    environment:\n      POSTGRES_PASSWORD: {self.marker}\n"
            "    networks: [kerbscope]\n    healthcheck:\n      test: [CMD, pg_isready, --host=127.0.0.1]\n"
            "      interval: 1s\n      retries: 60\n")
        self.options = ["--project-name", self.project, "--file", str(FILE), "--file", str(override)]
        self.env = {"KERBSCOPE_API_IMAGE": api, "KERBSCOPE_WEB_IMAGE": web, "KERBSCOPE_SECRETS": str(self.keys)} | NOT_NEEDED

    def release(self, *args: str, **images: str) -> subprocess.CompletedProcess[str]:
        """tools/release.sh, as a server runs it."""
        files = os.pathsep.join(self.options[3::2])
        env = self.env | images | {"COMPOSE_FILE": files, "COMPOSE_PROJECT_NAME": self.project, "COMPOSE_ENV_FILES": os.devnull}
        return subprocess.run([str(ROOT / "tools/release.sh"), *args], env=os.environ | env, capture_output=True, text=True, timeout=180)

    def compose(self, *args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
        return compose(*self.options, *args, env=self.env, check=check)

    def write_keys(self, values: dict[str, str]) -> None:
        for name in [*KEYS, OWNER]:
            file = self.keys / name
            file.write_text(values.get(name, ""))
            file.chmod(0o644)

    def inside(self, service: str, script: str) -> str:
        return self.compose("exec", "-T", service, "bash", "-c", script).stdout.strip()

    def ask(self, url: str, body: dict | None = None) -> tuple[int, str]:
        """As the server's proxy asks: from the network that only the web server is on. 0 is no answer."""
        script = (
            "const body = process.argv[2]; fetch(process.argv[1], { signal: AbortSignal.timeout(20000),"
            " ...(body && { method: 'POST', body, headers: { 'content-type': 'application/json' } }) }).then(async (r) =>"
            " console.log(JSON.stringify([r.status, await r.text()])), () => console.log('[0, \"\"]'))"
        )
        result = subprocess.run(
            ["docker", "run", "--rm", "--network", f"{self.project}_caddy_net", self.web, "node", "--eval", script, url, *([json.dumps(body)] if body else [])],
            capture_output=True, text=True, check=True, timeout=60,
        )
        status, body = json.loads(result.stdout)
        return status, body

    def remove(self) -> None:
        self.compose("down", "--volumes", "--timeout", "5", check=False)
        shutil.rmtree(self.folder)


def refusal_problems(live: Live) -> list[str]:
    live.write_keys({})
    started = live.compose("up", "--detach", "--wait", WEB, check=False)
    logs = live.compose("logs", "--no-log-prefix", API)
    said = logs.stdout + logs.stderr
    problems = []
    if started.returncode == 0:
        problems.append("with no keys, the site starts")
    if "Kerbscope has no key for DVLA or DVSA" not in said:
        problems.append(f"with no keys, the API does not say why it stops:\n{started.stderr[-1000:]}\n{said[-1000:]}")
    if live.compose("ps", "--status", "running", "--quiet", WEB).stdout.strip():
        problems.append("with no keys, the web server runs")
    live.compose("down", "--timeout", "5")
    return problems


def running_problems(live: Live) -> list[str]:
    # DVLA and DVSA only. Without a key for the AI, nothing can be paid for.
    values = {name: live.marker for name in KEYS if name.startswith("Dv")}
    live.write_keys(values | {"DvsaMot__TokenUrl": f"https://localhost/{live.marker}"})
    live.compose("up", "--detach", "--wait", WEB)
    problems = []

    status, cars = live.ask(f"http://{WEB}:3000/api/v1/vehicles/sample-cars")
    if status != 200 or json.loads(cars) != {"plates": []}:
        problems.append(f"the live site offers made-up cars: {status} {cars}")
    status, _ = live.ask(f"http://{WEB}:3000/")
    if status != 200:
        problems.append(f"the home page does not work: {status}")
    # The web server gets an answer to the same question, so no answer here means that the way is closed.
    if live.ask(f"http://{API}:8080/health/live")[0] != 0:
        problems.append("the API answers on the proxy's network")
    ask_api = f"node --eval 'fetch(\"http://{API}:8080/health/live\").then((r) => console.log(r.status))'"
    if live.inside(WEB, ask_api) != "200":
        problems.append("the web server cannot reach the API")

    for service in (API, WEB):
        if live.inside(service, "id -u") == "0":
            problems.append(f"{service} runs as root")
        if "Read-only file system" not in live.inside(service, "touch /app/new-file 2>&1 || true"):
            problems.append(f"{service} can change its own files")
        rights = live.inside(service, "grep -E '^(CapEff|CapBnd|NoNewPrivs)' /proc/1/status").split()
        if rights != ["CapEff:", "0" * 16, "CapBnd:", "0" * 16, "NoNewPrivs:", "1"]:
            problems.append(f"{service} has rights that it does not need: {rights}")
        container = live.compose("ps", "--quiet", service).stdout.strip()
        described = subprocess.run(["docker", "inspect", container], capture_output=True, text=True, check=True).stdout
        if live.marker in described:
            problems.append(f"a key of {service} is in its settings, not in a file")
        if json.loads(described)[0]["HostConfig"]["PortBindings"]:
            problems.append(f"{service} opens a port on the server")
    logs = live.compose("logs", "--no-log-prefix")
    if live.marker in logs.stdout + logs.stderr:
        problems.append("a key is in the logs")
    # The web server hides the words of a message (console-lines.ts), so any line past its start is a problem here.
    said = live.compose("logs", "--no-log-prefix", WEB)
    if "is hidden here" in said.stdout + said.stderr or "EROFS" in logs.stdout + logs.stderr:
        problems.append(f"the web server had a fault, or a server tries to write to its own files:\n{said.stderr}")
    return problems


def database_problems(live: Live) -> list[str]:
    """The release steps of docs/architecture/PRODUCTION.md, with the SQL of docs/DATABASE.md."""
    def login(user: str, password: str = live.marker) -> str:
        return f"Host=db;Database=postgres;Username={user};Password={password}"

    def sql(statement: str, user: str = "postgres") -> subprocess.CompletedProcess[str]:
        signed_in = f"postgresql://{user}:{live.marker}@127.0.0.1/postgres"
        return live.compose("exec", "-T", "db", "psql", signed_in, "-v", "ON_ERROR_STOP=1", "-tA", "-c", statement, check=False)

    values = {name: live.marker for name in KEYS if name.startswith("Dv")}
    values["DvsaMot__TokenUrl"] = f"https://localhost/{live.marker}"
    problems = []
    live.compose("down", "--timeout", "5")
    live.compose("up", "--detach", "--wait", "db")

    live.write_keys(values | {OWNER: login("postgres", "wrong"), KEYS[0]: login("kerbscope_app")})
    if live.compose("up", "--detach", "--wait", WEB, check=False).returncode == 0:
        problems.append("the site starts although the database step failed")
    if live.compose("ps", "--status", "running", "--quiet", API).stdout.strip():
        problems.append("the API runs although the database step failed")

    live.write_keys(values | {OWNER: login("postgres"), KEYS[0]: login("kerbscope_app")})
    live.compose("rm", "--stop", "--force", API, WEB, MIGRATE)
    made = live.release("tables")
    if "Kerbscope's tables are ready." not in made.stdout:
        problems.append(f"the database step did not make the tables: {made.stdout}")
    rights = re.search(r"```sql\n(.*?)```", (ROOT / "docs/DATABASE.md").read_text(), re.DOTALL)[1]
    for name, value in {"<database>": "postgres", "<app_role>": "kerbscope_app", "<app_password>": live.marker}.items():
        rights = rights.replace(name, value)
    if (given := sql(rights)).returncode:
        problems.append(f"the SQL in docs/DATABASE.md does not work: {given.stderr}")

    if (released := live.release()).returncode:
        return [*problems, f"a first release does not start:\n{released.stderr[-1500:]}"]
    rating = {"id": str(uuid.uuid4()), "topic": "mot-history-analyst", "factIds": [], "isHelpful": True, "reasons": []}
    status, said = live.ask(f"http://{WEB}:3000/api/v1/assistant/ratings", rating)
    if status != 204 or sql("SELECT count(*) FROM answer_ratings").stdout.strip() != "1":
        problems.append(f"a rating does not reach the database: {status} {said}")
    if "permission denied" not in sql("CREATE TABLE extra (id int)", "kerbscope_app").stderr:
        problems.append("the API's role can make a table")
    owner = live.inside(API, "ls /run/secrets")
    if OWNER in owner:
        problems.append("the API can read the owner's login")
    logs = live.compose("logs", "--no-log-prefix", API, WEB, MIGRATE)
    if live.marker in logs.stdout + logs.stderr:
        problems.append("a password is in the logs")
    problems += ingest_problems(live, sql)
    return problems + next_release_problems(live, values)


def ingest_problems(live: Live, sql: Callable[[str], subprocess.CompletedProcess[str]]) -> list[str]:
    """The search's job with its own login. No network here reaches OpenAI, so nothing can be paid."""
    def ingest(*args: str, **files: str) -> tuple[int, str]:
        command = [*live.options, "run", "--rm", "-T", INGEST, *args]
        done = compose(*command, env=live.env | files, check=False, typed="not,a,recall,file\n")
        return done.returncode, done.stdout + done.stderr

    problems = []
    code, said = ingest("--only", "passages")
    if code or "it is off" not in said:
        problems.append(f"without its files, the search's job does not say that it is off: {code} {said}")

    rights = next(block for block in re.findall(r"```sql\n(.*?)```", (ROOT / "docs/DATABASE.md").read_text(), re.DOTALL) if "CREATE ROLE <ingestion_role>" in block)
    for name, value in {"<database>": "postgres", "<ingestion_role>": "kerbscope_ingest", "<ingestion_password>": live.marker}.items():
        rights = rights.replace(name, value)
    if (given := sql(rights)).returncode:
        problems.append(f"the SQL for the search's job does not work: {given.stderr}")
    values = {"KERBSCOPE_INGEST_LOGIN_FILE": f"Host=db;Database=postgres;Username=kerbscope_ingest;Password={live.marker}", "KERBSCOPE_INGEST_KEY_FILE": live.marker}
    files = {}
    for name, value in values.items():
        file = live.keys / name
        file.write_text(value)
        file.chmod(0o644)
        files[name] = str(file)

    # One file without the other is a mistake, and a timer must not stay green.
    for name, file in files.items():
        code, said = ingest(**{name: file})
        if code != 1 or "so it did nothing" not in said:
            problems.append(f"with only {name}, the search's job does not fail: {code} {said}")

    # Before the owner approves a run that costs money, a release has the login alone, and is no failure (#698).
    login = files["KERBSCOPE_INGEST_LOGIN_FILE"]
    code, said = ingest("--only", "passages", KERBSCOPE_INGEST_LOGIN_FILE=login)
    if code or "stay as they are" not in said:
        problems.append(f"a release without OpenAI's key reports a failure: {code} {said}")

    # The recall card needs the login alone (#698). No network here reaches DVSA, so the download fails, and only that.
    code, said = ingest("--only", "recall-card", KERBSCOPE_INGEST_LOGIN_FILE=login)
    failed = sql("SELECT string_agg(source_id, ',') FROM rag_ingestion_runs WHERE result = 'Failed'").stdout.strip().split(",")
    if code != 1 or "so it did nothing" in said or failed != ["dvsa-recalls-card"]:
        problems.append(f"the recall card's part of the job needs more than the database login: {code} {failed} {said}")

    # A file of recalls that a person downloaded comes in as input, so the server needs no folder for it.
    code, said = ingest("--recalls-file", "/dev/stdin", "--downloaded-on", "2027-01-01", **files)
    runs = sql("SELECT count(*) FROM rag_ingestion_runs WHERE result = 'Failed' AND problem = 'OpenAI gave no answer.'").stdout.strip()
    if code != 1 or runs in ("", "0"):
        problems.append(f"the search's job does not reach its tables, or hides that OpenAI gave no answer: {code} {runs} {said}")
    if "The recall file does not have the columns that we know." not in said:
        problems.append(f"the search's job does not read a file of recalls from its input: {said}")
    if live.marker in said:
        problems.append("the search's job writes a password or a key")
    if (released := live.release(**files)).returncode or "The release is online" not in released.stderr:
        problems.append(f"a release stops when the search's job fails:\n{released.stderr[-1500:]}")
    return problems


def next_release_problems(live: Live, values: dict[str, str]) -> list[str]:
    """Release 1 runs. Release 2 cannot change the tables, so release 1 must go on answering. Then it can."""
    def servers() -> str:
        return live.compose("ps", "--status", "running", "--quiet", "--no-trunc", API, WEB).stdout

    def answers() -> bool:
        return live.ask(f"http://{WEB}:3000/api/v1/vehicles/sample-cars")[0] == 200

    # Release 2 is the same two images with new names. Compose then replaces the servers, as for any new release.
    second = {name: f"{live.project}-{name.lower()}:2" for name in ("KERBSCOPE_API_IMAGE", "KERBSCOPE_WEB_IMAGE")}
    problems = []
    first = servers()
    try:
        for name, image in second.items():
            subprocess.run(["docker", "tag", live.env[name], image], check=True)
        live.write_keys(values | {OWNER: f"Host=db;Database=postgres;Username=postgres;Password=wrong-{live.marker}"})
        if live.release(**second).returncode == 0:
            problems.append("a release says that it worked, although the database step failed")
        if servers() != first or not answers():
            problems.append("a failed database step takes the running site down")

        live.write_keys(values | {OWNER: f"Host=db;Database=postgres;Username=postgres;Password={live.marker}"})
        if (released := live.release(**second)).returncode:
            problems.append(f"the second release does not start:\n{released.stderr[-1500:]}")
        elif servers() == first or not answers():
            problems.append("the second release did not replace the servers, or does not answer")
    finally:
        live.compose("rm", "--stop", "--force", API, WEB, MIGRATE, check=False)
        subprocess.run(["docker", "image", "rm", *second.values()], capture_output=True)
    return problems


def check_live(api: str, web: str) -> list[str]:
    live = Live(api, web)
    try:
        return refusal_problems(live) + running_problems(live) + database_problems(live)
    finally:
        live.remove()


def main() -> int:
    images = sys.argv[2:]
    if images and (sys.argv[1] != "--images" or len(images) != 2) or len(sys.argv) == 2:
        print("Use: check_production.py [--images <api image> <web image>]", file=sys.stderr)
        return 2
    problems = check_file()
    if images:
        problems += check_live(*images)
    print("\n".join(problems) or "The production Compose file keeps its rules")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
