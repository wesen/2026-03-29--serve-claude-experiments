#!/usr/bin/env python3
"""devctl plugin for serve-artifacts.

Speaks the NDJSON stdio protocol v2. Implements:

  config.mutate  — publish committed dev defaults (port, dir, watch, urls).
  validate.run   — check that `go` is on PATH and the artifacts dir exists.
  build.run      — refresh the embedded JSX/TSX bundle and build the binary.
  launch.plan    — one supervised service: ./serve-artifacts serve --watch,
                   with an HTTP health check on the index page.
  command.run    — `regen-bundle`: rerun `go generate ./pkg/server`.

Design notes:
  - stdout is protocol-only NDJSON; all human output goes to stderr.
  - The built binary `serve-artifacts` (repo root) is a build artifact, not
    committed (it is gitignored). build.run produces it; launch.plan runs it.
  - Defaults are committed policy; env vars (SERVE_ARTIFACTS_PORT,
    SERVE_ARTIFACTS_DIR, SERVE_ARTIFACTS_WATCH) override them so a user or
    container can change the port/dir without editing the plugin.
"""
import json
import os
import shlex
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

PLUGIN_NAME = "serve-artifacts"

# Committed dev defaults. Overridable via env for flexibility.
DEFAULT_PORT = int(os.environ.get("SERVE_ARTIFACTS_PORT", "8080"))
DEFAULT_DIR = os.environ.get("SERVE_ARTIFACTS_DIR", "./imports")
DEFAULT_WATCH = os.environ.get("SERVE_ARTIFACTS_WATCH", "1") == "1"


def emit(obj):
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()


def log(msg):
    sys.stderr.write(f"[{PLUGIN_NAME}] {msg}\n")
    sys.stderr.flush()


def run_streaming(argv, cwd, dry_run, timeout_s):
    """Run a subprocess, streaming its output to stderr, return exit code.

    Keeps stdout reserved for protocol frames. Respects dry_run (logs the
    command instead of running it) and a hard timeout.
    """
    pretty = " ".join(argv)
    if dry_run:
        log(f"(dry-run) would run: {pretty}  [cwd={cwd}]")
        return 0
    log(f"running: {pretty}  [cwd={cwd}]")
    try:
        proc = subprocess.Popen(
            argv,
            cwd=cwd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )
    except FileNotFoundError as e:
        log(f"command not found: {e}")
        return 127
    # Enforce the timeout across the output-reading phase, not just wait().
    # A process that hangs without closing stdout would otherwise block the
    # for-loop indefinitely and proc.wait(timeout=...) would never be reached.
    # A timer kills the process group; the read loop then ends on EOF/closed pipe.
    timed_out = {"hit": False}
    timer = threading.Timer(timeout_s, lambda: (setattr(timed_out, "hit", True), proc.kill()))
    timer.start()
    try:
        for line in proc.stdout:
            sys.stderr.write(line)
            sys.stderr.flush()
        return proc.wait()
    finally:
        timer.cancel()
        if timed_out["hit"]:
            log(f"timed out after {timeout_s}s: {pretty}")
            return 124


def env_bool(name, default):
    v = os.environ.get(name)
    if v is None:
        return default
    return v in ("1", "true", "True", "yes")


# ---- handshake ---------------------------------------------------------------

emit({
    "type": "handshake",
    "protocol_version": "v2",
    "plugin_name": PLUGIN_NAME,
    "capabilities": {
        "ops": ["config.mutate", "validate.run", "build.run", "launch.plan",
                "command.run"],
        "commands": [
            {"name": "regen-bundle",
             "help": "Regenerate the embedded JSX/TSX precompiled bundle (go generate ./pkg/server)"},
        ],
    },
    "declares": {"side_effects": "process", "idempotent": False},
})

# ---- request loop ------------------------------------------------------------

for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    try:
        req = json.loads(line)
    except json.JSONDecodeError as e:
        emit({"type": "response", "request_id": "", "ok": False,
              "error": {"code": "E_PROTOCOL_INVALID",
                        "message": f"bad json: {e}"}})
        continue

    rid = req.get("request_id", "")
    op = req.get("op", "")
    ctx = req.get("ctx", {}) or {}
    inp = req.get("input", {}) or {}
    dry_run = bool(ctx.get("dry_run", False))
    repo_root = ctx.get("repo_root", "") or os.getcwd()
    deadline_ms = int(ctx.get("deadline_ms", 30000) or 30000)
    # Leave a margin under the deadline for our own overhead.
    timeout_s = max(1, (deadline_ms - 500) // 1000)

    if op == "config.mutate":
        port = int(os.environ.get("SERVE_ARTIFACTS_PORT", str(DEFAULT_PORT)))
        art_dir = os.environ.get("SERVE_ARTIFACTS_DIR", DEFAULT_DIR)
        watch = env_bool("SERVE_ARTIFACTS_WATCH", DEFAULT_WATCH)
        emit({
            "type": "response", "request_id": rid, "ok": True,
            "output": {"config_patch": {"set": {
                "services.serve-artifacts.port": port,
                "services.serve-artifacts.dir": art_dir,
                "services.serve-artifacts.watch": watch,
                "services.serve-artifacts.url": f"http://127.0.0.1:{port}",
                "artifacts.bundle-manifest": "pkg/server/precompiled/manifest.json",
                "artifacts.binary": "serve-artifacts",
            }, "unset": []}},
        })

    elif op == "validate.run":
        errors = []
        warnings = []
        if not shutil.which("go"):
            errors.append({"code": "E_MISSING_TOOL",
                           "message": "missing tool: go (install Go toolchain)"})
        go_bin = shutil.which("go")
        if go_bin:
            # Confirm go can actually run (version exits 0).
            rc = run_streaming(["go", "version"], repo_root, dry_run, 5)
            if rc != 0:
                errors.append({"code": "E_TOOL_BROKEN",
                               "message": f"`go version` exited {rc}"})
        art_dir_abs = os.path.join(repo_root, DEFAULT_DIR) if not os.path.isabs(DEFAULT_DIR) else DEFAULT_DIR
        if not os.path.isdir(art_dir_abs):
            warnings.append({"code": "W_MISSING_DIR",
                             "message": f"artifacts dir not found: {DEFAULT_DIR} (create it or set SERVE_ARTIFACTS_DIR)"})
        else:
            # Warn if the dir is empty (nothing to serve).
            if not any(os.scandir(art_dir_abs)):
                warnings.append({"code": "W_EMPTY_DIR",
                                 "message": f"artifacts dir is empty: {DEFAULT_DIR}"})
        # python3 is only needed for this plugin itself; note if absent.
        if not shutil.which("python3"):
            errors.append({"code": "E_MISSING_TOOL",
                           "message": "missing tool: python3 (required by the devctl plugin)"})
        emit({
            "type": "response", "request_id": rid,
            "ok": not errors,
            "output": {"valid": not errors, "errors": errors, "warnings": warnings},
        })

    elif op == "build.run":
        # Default steps: regen-bundle then build. Honor input.steps subset.
        requested = inp.get("steps", []) or []
        steps_all = ["regen-bundle", "build-binary"]
        steps = [s for s in steps_all if s in requested] if requested else steps_all
        results = []
        artifacts = {}
        for name in steps:
            t0 = time.time()
            if name == "regen-bundle":
                rc = run_streaming(
                    ["go", "generate", "./pkg/server"], repo_root, dry_run, timeout_s)
                results.append({"name": "regen-bundle", "ok": rc == 0,
                                "duration_ms": int((time.time() - t0) * 1000)})
                if rc != 0 and not dry_run:
                    break
            elif name == "build-binary":
                rc = run_streaming(
                    ["go", "build", "-o", "serve-artifacts", "./cmd/serve-artifacts"],
                    repo_root, dry_run, timeout_s)
                ok = rc == 0
                results.append({"name": "build-binary", "ok": ok,
                                "duration_ms": int((time.time() - t0) * 1000)})
                if ok or dry_run:
                    artifacts["serve-artifacts-bin"] = "serve-artifacts"
                if rc != 0 and not dry_run:
                    break
            else:
                results.append({"name": name, "ok": False,
                                "duration_ms": 0})
                log(f"unknown build step: {name}")
                break
        any_fail = any((not r["ok"]) for r in results) and not dry_run
        emit({
            "type": "response", "request_id": rid,
            "ok": not any_fail,
            "output": {"steps": results, "artifacts": artifacts},
        })

    elif op == "launch.plan":
        port = int(os.environ.get("SERVE_ARTIFACTS_PORT", str(DEFAULT_PORT)))
        art_dir = os.environ.get("SERVE_ARTIFACTS_DIR", DEFAULT_DIR)
        watch = env_bool("SERVE_ARTIFACTS_WATCH", DEFAULT_WATCH)
        # Build the serve command. Use a shell wrapper so a missing binary
        # produces a clear error instead of a silent supervisor failure; also
        # lets the user's env (SERVE_ARTIFACTS_WRITE_TOKEN) flow through.
        serve_args = ["./serve-artifacts", "serve",
                      "--dir", art_dir, "--port", str(port)]
        if watch:
            serve_args.append("--watch")
        # Shell-quote every element so a SERVE_ARTIFACTS_DIR containing spaces
        # or shell metacharacters survives the bash -lc string intact.
        cmd = ["bash", "--noprofile", "--norc", "-lc",
               " ".join(shlex.quote(a) for a in serve_args)]
        emit({
            "type": "response", "request_id": rid, "ok": True,
            "output": {"services": [{
                "name": "serve-artifacts",
                "command": cmd,
                "env": {},
                "health": {
                    "type": "http",
                    "url": f"http://127.0.0.1:{port}/",
                    "timeout_ms": 30000,
                },
            }]},
        })

    elif op == "command.run":
        name = inp.get("name", "")
        if name == "regen-bundle":
            rc = run_streaming(
                ["go", "generate", "./pkg/server"], repo_root, dry_run, timeout_s)
            emit({"type": "response", "request_id": rid, "ok": rc == 0,
                  "output": {"exit_code": rc}})
        else:
            emit({"type": "response", "request_id": rid, "ok": False,
                  "error": {"code": "E_UNKNOWN_COMMAND",
                            "message": f"unknown command: {name}"}})

    else:
        emit({"type": "response", "request_id": rid, "ok": False,
              "error": {"code": "E_UNSUPPORTED",
                        "message": f"unsupported op: {op}"}})
