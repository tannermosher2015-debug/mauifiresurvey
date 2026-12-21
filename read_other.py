# Print what members typed in the "Other" box of comms-survey.html. Read-only.
# Usage: python read_other.py   (Upstash login comes from ~/.secrets; answers stay off the public site)
import json, os, sys, urllib.request

SEC = os.path.join(os.path.expanduser("~"), ".secrets")
sec = lambda n: open(os.path.join(SEC, f"upstash-mauifiresurvey-{n}.txt")).read().strip()

def redis(*cmd):
    req = urllib.request.Request(sec("url"), json.dumps(cmd).encode(),
                                 {"Authorization": "Bearer " + sec("token"), "Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=20))["result"]

def clean(s):
    # Members type this with no login: drop control codes that could rewrite the terminal.
    return "".join(c for c in " ".join(s.split()) if c.isprintable())

def main():
    sys.stdout.reconfigure(encoding="utf-8")
    keys = redis("KEYS", "r4r:comms:*")
    rows = [json.loads(v) for v in (redis("MGET", *keys) if keys else []) if v]
    other = sorted((r for r in rows if r.get("focusPick") == "Other"), key=lambda r: r["ts"])
    print(f"{len(rows)} answers, {len(other)} picked Other")
    for r in other:
        print(f"- {r['ts'][:10]}: {clean(r.get('focusOther', '')) or '(left blank)'}")

if __name__ == "__main__":
    main()
