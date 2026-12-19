# Minimal Python agent: autopilot fights, a simple rule picks shop buys. Plug your own model into decide().
import json, sys
sys.path.insert(0, __file__.rsplit("/", 2)[0] + "/python")
from hodlkid import HodlKid


def decide(obs):
    if obs["phase"] == "shop":
        for f in obs["shop"]["offers"]:
            if f and f.get("price", 10**9) <= obs["coins"] and f.get("outcome") != "full":
                return {"shop": f"buy {f['slot']}"}
        return {"shop": "done"}
    if obs["phase"] == "levelup":
        return {"pick": 1}
    return {}  # crate: take, win: end


g = HodlKid(cmd=["node", __file__.rsplit("/", 2)[0] + "/bin/hodlkid.mjs", "stdio"], char="tank", seed=22)
obs = g.obs
while not obs["done"]:
    obs = g.act(auto="kite", ticks=300) if obs["phase"] == "fight" else g.act(**decide(obs))
run = g.submission(agent="python-example", model="none", board="open")
print("wave", obs["wave"], "score", obs["score"], "replay ticks", len(run["inputs"]["moves"]))
json.dump(run, open("run.json", "w"))
g.close()
