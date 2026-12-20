"""Refresh data/subnets.json from Bittensor's public Finney RPC.

Read-only: no wallet, no key, no TAO needed. Queries SubtensorModule storage
via JSON-RPC and decodes SCALE values with the stdlib + xxhash.

Usage: python refresh.py [output_path]
"""
import hashlib
import json
import sys
import time
from pathlib import Path

import websocket
import xxhash

RPC = "wss://entrypoint-finney.opentensor.ai:443"
RAO = 1_000_000_000

# storage item -> decoder name
ITEMS = {
    "Tempo": "u16",
    "MaxAllowedValidators": "u16",
    "MinAllowedWeights": "u16",
    "ImmunityPeriod": "u16",
    "SubnetTAO": "u64",
    "SubnetAlphaIn": "u64",
    "SubnetAlphaOut": "u64",
    "SubnetVolume": "u128",
    "SubnetMovingPrice": "u64",
    "Burn": "u64",
    "NetworkRegisteredAt": "u64",
}


def twox128(text: bytes) -> bytes:
    return (
        xxhash.xxh64(text, seed=0).intdigest().to_bytes(8, "little")
        + xxhash.xxh64(text, seed=1).intdigest().to_bytes(8, "little")
    )


def storage_prefix(item: str) -> str:
    return "0x" + (twox128(b"SubtensorModule") + twox128(item.encode())).hex()


class Rpc:
    def __init__(self, url=RPC):
        self.ws = websocket.create_connection(url, timeout=40)
        self.n = 0

    def call(self, method, params):
        self.n += 1
        self.ws.send(json.dumps({"jsonrpc": "2.0", "id": self.n, "method": method, "params": params}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("id") == self.n:
                if "error" in msg:
                    raise RuntimeError(f"{method}: {msg['error']}")
                return msg["result"]

    def keys(self, prefix: str):
        out, start = [], None
        while True:
            page = self.call("state_getKeysPaged", [prefix, 1000, start])
            if not page:
                break
            out.extend(page)
            if len(page) < 1000:
                break
            start = page[-1]
        return out

    def values(self, keys):
        if not keys:
            return []
        changes = self.call("state_queryStorageAt", [keys, None])[0]["changes"]
        by_key = {k: v for k, v in changes}
        return [by_key.get(k) for k in keys]

    def close(self):
        self.ws.close()


def decode(kind: str, hex_value: str):
    raw = bytes.fromhex(hex_value[2:])
    if kind in ("u16", "u64", "u128"):
        return int.from_bytes(raw, "little")
    raise ValueError(kind)


def netuid_of(key: str) -> int:
    return int.from_bytes(bytes.fromhex(key[2:])[-2:], "little")


def snapshot():
    rpc = Rpc()
    try:
        per_item = {}
        for item, kind in ITEMS.items():
            keys = rpc.keys(storage_prefix(item))
            vals = rpc.values(keys)
            decoded = {}
            for k, v in zip(keys, vals):
                if v is not None:
                    decoded[netuid_of(k)] = decode(kind, v)
            per_item[item] = decoded
        head = rpc.call("chain_getHeader", [])
        block = int(head["number"], 16)
    finally:
        rpc.close()

    netuids = sorted(per_item["SubnetTAO"].keys())
    subnets = []
    for n in netuids:
        def get(item, default=0):
            return per_item[item].get(n, default)

        subnets.append({
            "netuid": n,
            "tempo": get("Tempo"),
            "stake_tao": round(get("SubnetTAO") / RAO, 4),
            "alpha_in": round(get("SubnetAlphaIn") / RAO, 4),
            "alpha_out": round(get("SubnetAlphaOut") / RAO, 4),
            "volume_tao": round(get("SubnetVolume") / RAO, 4),
            "price_tao": round(get("SubnetMovingPrice") / RAO, 9),
            "max_validators": get("MaxAllowedValidators"),
            "min_allowed_weights": get("MinAllowedWeights"),
            "immunity_period": get("ImmunityPeriod"),
            "burn_tao": round(get("Burn") / RAO, 6),
            "registered_at": get("NetworkRegisteredAt"),
        })

    return {
        "network": "Bittensor Finney",
        "rpc": RPC,
        "block": block,
        "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "count": len(subnets),
        "totals": {
            "stake_tao": round(sum(s["stake_tao"] for s in subnets), 2),
            "volume_tao": round(sum(s["volume_tao"] for s in subnets), 2),
        },
        "subnets": subnets,
    }


if __name__ == "__main__":
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent / "data" / "subnets.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    data = snapshot()
    out.write_text(json.dumps(data, indent=1), encoding="utf-8")
    print(f"wrote {out} — {data['count']} subnets, block {data['block']}, total stake {data['totals']['stake_tao']:,.0f} TAO")
