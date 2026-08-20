#!/usr/bin/env python3
"""Push the renderable new claude.ai artifacts to artifacts.yolo.scapegoat.dev.

Reads /tmp/push_list.json (produced by the recon diff) and calls the
serve-artifacts `artifact push` CLI once per artifact, seeding a manifest with
the conversation title and original date. Records per-artifact results to
/tmp/push_results.jsonl and prints a summary.
"""
import json, os, subprocess, sys, time

PUSH_LIST = "/tmp/push_list.json"
RESULTS = "/tmp/push_results.jsonl"
API = "https://artifacts.yolo.scapegoat.dev"
TOKEN_FILE = "/tmp/serve_artifacts_token"
BINARY = "/home/manuel/code/wesen/2026-03-29--serve-claude-experiments/serve-artifacts"

def main():
    token = open(TOKEN_FILE).read().strip()
    items = json.load(open(PUSH_LIST))
    print(f"pushing {len(items)} artifacts to {API}")
    ok, fail = 0, 0
    with open(RESULTS, "w") as rf:
        for i, it in enumerate(items, 1):
            name = it["name"]
            typ = it["type"]
            src = it["source"]
            title = (it.get("conv_name") or "").strip() or name
            date = (it.get("date") or "").strip()
            args = [
                BINARY, "artifact", "push",
                "--api", API,
                "--token", token,
                "--file", src,
                "--name", name,
                "--type", typ,
                "--title", title,
            ]
            if date:
                args += ["--date", date]
            t0 = time.time()
            proc = subprocess.run(args, capture_output=True, text=True)
            dt = time.time() - t0
            rec = {
                "name": name, "type": typ, "src": src, "title": title,
                "date": date, "exit": proc.returncode, "sec": round(dt, 1),
                "stdout": proc.stdout[-400:], "stderr": proc.stderr[-400:],
            }
            rf.write(json.dumps(rec) + "\n"); rf.flush()
            status = "OK" if proc.returncode == 0 else "FAIL"
            if proc.returncode == 0: ok += 1
            else: fail += 1
            print(f"[{i}/{len(items)}] {status} {name} ({dt:.1f}s)", flush=True)
            if proc.returncode != 0:
                print("   stderr:", proc.stderr.strip().splitlines()[-1] if proc.stderr.strip() else "(none)")
    print(f"\nSUMMARY: {ok} ok, {fail} fail of {len(items)}")
    if fail:
        print("failures:")
        for line in open(RESULTS):
            r = json.loads(line)
            if r["exit"] != 0:
                print("  ", r["name"], "->", (r["stderr"].strip().splitlines()[-1] if r["stderr"].strip() else f"exit {r['exit']}"))

if __name__ == "__main__":
    main()
