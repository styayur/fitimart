"""Python 3.10+. Replay a v1 export or summarize the corresponding CSV locally."""
import csv
import json
import sys
from pathlib import Path


def draw(seed, key):
    h = 2166136261
    for char in json.dumps([seed, key], ensure_ascii=False, separators=(",", ":")):
        h = ((h ^ ord(char)) * 16777619) & 0xffffffff
    h = ((h ^ (h >> 16)) * 0x7feb352d) & 0xffffffff
    h = ((h ^ (h >> 15)) * 0x846ca68b) & 0xffffffff
    return h ^ (h >> 16)


def price(row, rule):
    mode, seed, key = rule["mode"], rule["seed"], row["id"]
    if mode == "uniform":
        return int(rule["uniformAtomic"])
    heat = draw(seed, "heat:" + key) % 101
    pct = {
        "fixed": 100, "zero": 0, "random": 25 + draw(seed, key) % 176,
        "popularity": 50 + heat, "reverse": 150 - heat,
        "scarcity": 100 + draw(seed, "rare:" + key) % 201, "custom": rule["percent"]
    }[mode]
    return int(row["priceAtomic"]) * pct // 100


def analyze(path):
    with path.open(encoding="utf8", newline="") as f:
        if path.suffix == ".csv":
            rows = list(csv.DictReader(f))
            protocol = json.loads(rows[0]["scenario"])
            source = rows[0]["provenance"]
            prices = {r["id"]: int(r["price_atomic"]) for r in rows}
            chosen = {r["id"] for r in rows if r["selected"] == "1"}
            remaining = int(rows[0]["balance_atomic"])
        else:
            study = json.load(f)
            source = study["provenance"]
            rows, protocol = study["snapshot"], study["scenario"]
            rule = protocol["rule"]
            prices = {r["id"]: price(r, rule) for r in rows}
            if protocol["order"] == "random":
                rows.sort(key=lambda r: draw(rule["seed"], r["id"]))
            if protocol["order"] == "ascending":
                rows.sort(key=lambda r: prices[r["id"]])
            chosen = set()
            remaining = int(protocol["wealthAtomic"])
            for event in study["events"]:
                key = event["id"]
                if event["kind"] == "choose" and key not in chosen:
                    remaining -= prices[key]
                    chosen.add(key)
                elif event["kind"] == "remove" and key in chosen:
                    remaining += prices[key]
                    chosen.remove(key)
                else:
                    raise ValueError("Invalid action")
                if remaining < 0 or len(chosen) > protocol["limit"]:
                    raise ValueError("Choice constraints violated")
    spent = sum(prices[key] for key in chosen)
    if protocol["version"] != 1 or remaining + spent != int(protocol["wealthAtomic"]):
        raise ValueError("Invalid protocol or balance")
    return {"provenance": source, "items": len(rows), "selected_positions":
            [i for i, r in enumerate(rows, 1) if r["id"] in chosen],
            "spent_atomic": spent, "remaining_atomic": remaining}


if __name__ == "__main__":
    print(json.dumps(analyze(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("synthetic.json"))))
