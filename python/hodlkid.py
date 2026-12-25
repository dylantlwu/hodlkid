"""HODL Kid agent SDK for Python: a thin wrapper around the Node engine (`hodlkid stdio`).

    from hodlkid import HodlKid
    g = HodlKid(char="banker", seed=44)          # needs Node 20+; runs `npx -y hodlkid stdio` by default
    obs = g.obs
    while not obs["done"]:
        if obs["phase"] == "fight":
            obs = g.act(auto="kite", ticks=300)   # or angle=..., ticks=6 / move="WD"
        else:
            obs = g.act(shop="done")              # or pick=2, shop="buy 1", ...
    run = g.submission(agent="my-agent", model="my-model", board="llm")

Only the standard library is used.
"""
import json
import shutil
import subprocess


class HodlKid:
    def __init__(self, cmd=None, **new_game):
        if cmd is None:
            cmd = ["hodlkid", "stdio"] if shutil.which("hodlkid") else ["npx", "-y", "hodlkid", "stdio"]
        self.p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
        self.obs = self._send({"new": new_game})

    def _send(self, msg):
        self.p.stdin.write(json.dumps(msg) + "\n")
        self.p.stdin.flush()
        out = json.loads(self.p.stdout.readline())
        if isinstance(out, dict) and "error" in out and len(out) == 1:
            raise RuntimeError(out["error"])
        return out

    def act(self, **action):
        """Fight: angle=radians | move="WD" | move=[dx, dy] | auto="strong"|"kite"|"safe"|"greedy", ticks=N. Between waves: shop="buy 1" | pick=2."""
        self.obs = self._send(action)
        return self.obs

    def summary(self, full=False):
        return self._send({"summary": True, "full": full})["text"]

    def submission(self, **meta):
        return self._send({"submission": meta})

    def close(self):
        self.p.terminate()
