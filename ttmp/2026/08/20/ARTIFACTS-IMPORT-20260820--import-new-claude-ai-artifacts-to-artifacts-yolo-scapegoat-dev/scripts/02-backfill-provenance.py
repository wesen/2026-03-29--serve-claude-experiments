#!/usr/bin/env python3
"""Backfill conversation provenance for fully-absent pushed conversations.

The push API writes artifact source + manifest but NOT the conversation
meta.json, so artifacts in conversations that were never seeded have no
model/project/claude.ai URL/transcript-link/warnings. For each fully-absent
conversation among the pushed set, copy its meta.json and conversation.md
from the local export onto the PVC (via kubectl exec), then trigger one
index rebuild so the scanner associates provenance.

This only ADDS meta.json + conversation.md; it does not touch artifact
sources or manifests.
"""
import json, os, subprocess, sys

PUSH_LIST = "/tmp/push_list.json"
EXPORT_ROOT = "/home/manuel/Downloads/claude-downloads"
NAMESPACE = "artifacts"
POD = "serve-artifacts-6694b876-vd9cr"
PVC_ROOT = "/artifacts"

def kubectl_exec_stdin(stdin_path, sh_cmd):
    p = subprocess.run(
        ["kubectl", "-n", NAMESPACE, "exec", "-i", POD, "--", "sh", "-c", sh_cmd],
        stdin=open(stdin_path, "rb"), capture_output=True, text=False,
    )
    return p.returncode, p.stderr

def trigger_rebuild():
    # No-op manifest patch on one pushed artifact: writes current manifest
    # back unchanged and calls index.rebuild().
    TOK = open("/tmp/serve_artifacts_token").read().strip()
    p = subprocess.run(
        ["curl", "-s", "-o", "/dev/null", "-w", "%{http_code}",
         "-X", "PATCH", "-H", f"Authorization: Bearer {TOK}",
         "-H", "Content-Type: application/json",
         "-d", '{"tags":[]}',
         "https://artifacts.yolo.scapegoat.dev/api/manifest/0ca67483-5fb6-4e98-ad5b-3201e632d00a/artifacts/z1-gcode-visualizer"],
        capture_output=True, text=True,
    )
    return p.stdout.strip()

def main():
    push = json.load(open(PUSH_LIST))
    convs = sorted({r["uuid"] for r in push})
    print(f"backfilling provenance for {len(convs)} conversations")
    ok = fail = 0
    for i, u in enumerate(convs, 1):
        conv_dir = os.path.join(EXPORT_ROOT, u)
        pvc_dir = f"{PVC_ROOT}/{u}"
        errs = []
        for fname in ("meta.json", "conversation.md"):
            src = os.path.join(conv_dir, fname)
            if not os.path.isfile(src):
                errs.append(f"{fname} missing locally")
                continue
            sh = f"mkdir -p {pvc_dir} && cat > {pvc_dir}/{fname}"
            rc, err = kubectl_exec_stdin(src, sh)
            if rc != 0:
                errs.append(f"{fname}: kubectl rc={rc} {err.decode(errors='replace').strip()[:120]}")
        if errs:
            fail += 1
            print(f"[{i}/{len(convs)}] FAIL {u}: {'; '.join(errs)}")
        else:
            ok += 1
            print(f"[{i}/{len(convs)}] OK   {u}")
    print(f"\nbackfill: {ok} ok, {fail} fail")
    print("triggering index rebuild via no-op manifest patch...")
    code = trigger_rebuild()
    print(f"rebuild trigger HTTP: {code} (200 = rebuilt)")

if __name__ == "__main__":
    main()
