#!/usr/bin/env python3
"""Check compose.production.yaml, the file that a live server runs (#274).

With no arguments it only reads the file, as Compose resolves it, and needs no Docker daemon. This runs in
`make check`.

`--images <api image> <web image>` also starts it, with made-up keys and with networks that cannot reach the
internet, so no real service is asked anything. It proves what only a running server can show: without its keys
the API stops, and with them no made-up car is offered. It removes everything that it starts.
"""

import json
import os
import secrets
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILE = ROOT / "compose.production.yaml"
API, WEB = "kerbscope-api", "kerbscope-web"
MEMORY = {API: 512 * 1024**2, WEB: 256 * 1024**2}  # the limits in #256
KEYS = [
    "ConnectionStrings__kerbscope",
    "DvlaVes__ProductionApiKey",
    "DvsaMot__ApiKey",
    "DvsaMot__ClientId",
    "DvsaMot__ClientSecret",
    "DvsaMot__TokenUrl",
    "Llm__ApiKey",
]
# What a shell could hold by mistake. None of it may change the live settings.
MISTAKES = {"ASPNETCORE_ENVIRONMENT": "Testing", "KERBSCOPE_ENVIRONMENT": "Testing", "DEBUG": "*"}


def compose(*args: str, env: dict[str, str], check: bool = True) -> subprocess.CompletedProcess[str]:
    # Compose gets an empty settings file, so it never reads this computer's own.
    command = ["docker", "compose", "--env-file", os.devnull, *args]
    result = subprocess.run(command, cwd=ROOT, env=os.environ | env, capture_output=True, text=True, timeout=180)
    if check and result.returncode:
        raise RuntimeError(f"{' '.join(command)} failed:\n{result.stderr}")
    return result


def file_problems(config: dict) -> list[str]:
    problems = []

    def need(is_right: bool, problem: str) -> None:
        if not is_right:
            problems.append(problem)

    services, networks = config["services"], config["networks"]
    if not {API, WEB} <= services.keys():
        return [f"the services must be named {API} and {WEB}"]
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
        need(not set(KEYS) & environment.keys(), f"{name} has a key in its environment")
        limit = int(service.get("mem_limit", 0))
        need(0 < limit == int(service.get("memswap_limit", 0)), f"{name} has no memory limit, or can swap")
        need(name == WEB or "caddy_net" not in service["networks"], f"{name} is on the proxy's network")
    for name, limit in MEMORY.items():
        need(int(services[name].get("mem_limit", 0)) == limit, f"{name} does not have the memory limit in #256")
        asks = json.dumps(services[name].get("healthcheck", {}))
        need("/dev/tcp/127.0.0.1/" in asks, f"{name} has no health check that asks it directly")

    api, web = services[API], services[WEB]
    given = sorted(secret["target"].removeprefix("/run/secrets/") for secret in api.get("secrets", []))
    need(given == KEYS, "the API does not get each key as a file")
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
    read = ["--file", str(FILE), "config", "--format", "json"]
    problems = file_problems(json.loads(compose(*read, env=settings | MISTAKES).stdout))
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
        # Only the networks change. Neither can reach the internet.
        override = self.folder / "compose.yaml"
        override.write_text("networks:\n  kerbscope:\n    internal: true\n  caddy_net:\n    external: false\n    internal: true\n")
        self.options = ["--project-name", self.project, "--file", str(FILE), "--file", str(override)]
        self.env = {"KERBSCOPE_API_IMAGE": api, "KERBSCOPE_WEB_IMAGE": web, "KERBSCOPE_SECRETS": str(self.keys)}

    def compose(self, *args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
        return compose(*self.options, *args, env=self.env, check=check)

    def write_keys(self, values: dict[str, str]) -> None:
        for name in KEYS:
            file = self.keys / name
            file.write_text(values.get(name, ""))
            file.chmod(0o644)

    def inside(self, service: str, script: str) -> str:
        return self.compose("exec", "-T", service, "bash", "-c", script).stdout.strip()

    def ask(self, url: str) -> tuple[int, str]:
        """As the server's proxy asks: from the network that only the web server is on. 0 is no answer."""
        script = (
            "fetch(process.argv[1], { signal: AbortSignal.timeout(20000) }).then(async (r) =>"
            " console.log(JSON.stringify([r.status, await r.text()])), () => console.log('[0, \"\"]'))"
        )
        result = subprocess.run(
            ["docker", "run", "--rm", "--network", f"{self.project}_caddy_net", self.web, "node", "--eval", script, url],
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
    if "EROFS" in logs.stdout or "read-only file system" in logs.stdout.lower():
        problems.append("a server tries to write to its own files")
    return problems


def check_live(api: str, web: str) -> list[str]:
    live = Live(api, web)
    try:
        return refusal_problems(live) + running_problems(live)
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
