// 自动生成（tools/agent-kit-sync.mjs），不要手改
export default {
 "chars": {
  "rookie": {
   "name": "HODL Kid",
   "desc": "Balanced. Starts with two Pea Shooters; HP +3, damage +10%, one extra pick on level-up."
  },
  "gunner": {
   "name": "YOLO Kid",
   "desc": "Starts with two Limit Order Snipers; range +30, HP +2; gets bolder each wave: damage % +1.5 × wave (+15% at wave 10, +30% at wave 20)."
  },
  "scout": {
   "name": "Delivery Kid",
   "desc": "Starts with two Take-Profit Boomerangs; speed +20%, pickup +50%, melee damage +3, HP +3, armor +1. Fast and sturdy early."
  },
  "banker": {
   "name": "Diamond Kid",
   "desc": "Starts with two Coin Sprays and a Term Deposit; +10 starting coins, attack speed −10%; harvest +0.6 × wave (+6 at wave 10, +12 at wave 20). Diamond hands get paid."
  },
  "tank": {
   "name": "Builder Kid",
   "desc": "Starts with two Wrenches and a Trading Bot; armor +3, HP +8, speed −15%."
  },
  "twin": {
   "name": "Alt Kid",
   "desc": "Starts with two Pea Shooters; ranged damage +1, attack speed +10%."
  },
  "gambler": {
   "name": "Degen",
   "desc": "Starts with two FUD Flamethrowers; luck +20, HP −4; first reroll free in every shop."
  },
  "diversify": {
   "name": "Index Kid",
   "desc": "A bit of everything, profits from nothing: 8 weapon slots; each weapon −15% damage; set thresholds are the usual 2/3/4."
  },
  "ground": {
   "name": "Street Shiller",
   "desc": "Flyers and footwork: the shop only stocks close-range weapons; melee damage +2, armor +1, HP +4; close-range hits have a 3% chance to heal 1; no pure ranged damage from shops or level-ups."
  },
  "quant": {
   "name": "Quant Kid",
   "desc": "Trusts the model, not luck: crit chance is always 0, each point of crit becomes +1.5% damage; attack speed +10%, dodge −5."
  },
  "futures": {
   "name": "100x Kid",
   "desc": "Opened 100x, forgot the stop-loss: max HP locked at 8, max-HP bonuses become +2% damage per point; damage +30%; the first lethal hit each wave burns 40% of your coins (min 10) to put you back at 3 HP. Can't pay? Rekt."
  },
  "bagholder": {
   "name": "Bagholder Kid",
   "desc": "Always buys the top, never scared to sell: weapons sell for full price; buying costs 8% more; every merge refunds 5 coins in fees."
  },
  "streamer": {
   "name": "Streamer Kid",
   "desc": "Every stream is a disaster: +1 hype every 4 s without getting hit (max 15), each stack +3% damage and +2% speed, 1 coin in tips per stack at wave end; getting hit halves hype; dodge +5."
  },
  "zen": {
   "name": "Zen HODLer",
   "desc": "Buy and don't look for a year: standing still gives +35% damage, +20% attack speed and ~0.5 HP/s; moving gives −20% damage; speed −10%, pickup range +150%."
  },
  "spender": {
   "name": "NGMI",
   "desc": "Paycheck to paycheck: the poorer, the stronger (broke: +40% damage, +20% attack speed); every coin spent in the shop gives +0.4% damage next wave (max +40%); no interest; you drop half your coins at wave end; HP +3."
  },
  "piggy": {
   "name": "Piggy Bank Kid",
   "desc": "Starts with a Golden Piggy Bank following you (can't be sold): 30% of the coins you pick up go into it; at 20 coins it smashes itself, blasting a circle based on the coins inside and spilling them back on the ground to pick up again; harvest +3. Cost: half of the unsmashed coins are lost at the end of each wave."
  },
  "coinzap": {
   "name": "Static Kid",
   "desc": "Every coin you pick up has a 50% chance to zap a random enemy (2 + 20% luck); luck +40, HP +2. Cost: attack speed −50%, XP −30%."
  },
  "redpack": {
   "name": "Red Envelope Kid",
   "desc": "Red Envelopes drop 25× more often (up to 20 per wave) and vanish after 4 s; grabbing one blasts a circle around you (10 + 60% max HP) and pushes enemies back; HP +10. Cost: Red Envelopes don't heal, and HP regen does nothing."
  },
  "leek": {
   "name": "Retail Farmer",
   "desc": "Killed enemies leave a sprout that grows into a crop after 5 s and withers after 15 s; walk over a crop to harvest it: a sweep around it (20 + 150% melee damage, radius 75) that drops 3 coins, +1 per 10 harvest. Cost: enemies don't drop coins; all your money comes from crops."
  },
  "dog": {
   "name": "Doge Walker",
   "desc": "Starts with a doge (can't be sold) that bites nearby enemies (5 per bite, every 0.8 s); 20% of the coins you pick up feed it, and every 10 coins it levels up: size +10%, bite +3, attack speed +5%, up to level 20, kept for the whole run; each point of harvest adds +2% bite damage. The doge has 40 + 10 × level HP; when knocked out it loses a level and comes back after 6 s. Cost: weapon damage −30%, and coins fed to the doge don't go to your wallet."
  },
  "jackpot": {
   "name": "Slots Kid",
   "desc": "Starts with an on-chain slot machine (can't be sold) that spins every 25 coins you pick up: 3 bulls = every enemy takes 4 + 20% luck damage; 3 coins = 6 coins burst at your feet; 3 hearts = full heal; 3 bears = you freeze for 1 s; 2 of a kind = 20% of that effect; all different = nothing. Every 20 luck adds +5% chance to turn a pair into a triple. Cost: weapon damage −35%."
  },
  "runner": {
   "name": "Courier Kid",
   "desc": "Every 240 distance you run, you drop a transfer parcel that explodes after 1 s (radius 55, damage 9 × (1 + speed%)) and drops 1 coin. Cost: enemy coin drops −50%; standing still for over 1 s makes you take +30% damage."
  },
  "listing": {
   "name": "Listing Kid",
   "desc": "Level-ups need 40% less XP; every level-up releases a shockwave around you (radius 150, damage = level × 8) that pushes enemies back. Cost: level-ups offer only 2 choices; shop items cost 20% more."
  }
 },
 "weapons": {
  "pistol": {
   "name": "Pea Shooter",
   "desc": "Single shot. Nothing fancy",
   "bullet": {
    "1": "Pierce 1",
    "2": "Pierce 1",
    "3": "Pierce 1",
    "4": "Pierce 1"
   }
  },
  "keyboard": {
   "name": "Mechanical Keyboard",
   "desc": "Close-range sweep",
   "tier3": "each swing sends out an extra shockwave, reaching 1.6× as far (50% damage)",
   "tier4": "every 3th hit always crits",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "laser": {
   "name": "Chart Laser",
   "desc": "Pierces a whole line",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "horn": {
   "name": "Shill Megaphone",
   "desc": "Shockwave around you",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "shotgun": {
   "name": "Airdrop Shotgun",
   "desc": "5 pellets, point-blank",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "sniper": {
   "name": "Limit Order Sniper",
   "desc": "Long range, hits hard, pierces 3",
   "bullet": {
    "1": "Pierce 3",
    "2": "Pierce 3",
    "3": "Pierce 3",
    "4": "Pierce 3"
   }
  },
  "drone": {
   "name": "Copy-Trade Drone",
   "desc": "Orbits you, finds its own targets",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "boomerang": {
   "name": "Take-Profit Boomerang",
   "desc": "Out and back, hits both ways",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "coin": {
   "name": "Coin Spray",
   "desc": "Sprays 3 small coins in a fan; every 8th shot is a big coin (costs 1, ×3 damage, pierces 2, lands as a pickup). Damage scales with coins held or recently spent, whichever's higher",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "flame": {
   "name": "FUD Flamethrower",
   "desc": "Point-blank flames, burns for 2 s",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "baofu_car": {
   "name": "Supercar",
   "desc": "Floors it through a whole row; 3 s of no firing after buying while you pick up the car. Wen supercar? Now",
   "bullet": {
    "1": "Pierce 2",
    "2": "Pierce 2",
    "3": "Pierce 2",
    "4": "Pierce 2"
   }
  },
  "baofu_yacht": {
   "name": "Yacht",
   "desc": "Raises a ring of big waves; 4 s of no firing after buying while you're on deck",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "baofu_market": {
   "name": "Buy The Market",
   "desc": "Wipes the screen; 5 s of no firing after buying while you sign the papers",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "wrench": {
   "name": "Wrench",
   "desc": "Close-range bonk, scales with Engineering",
   "tier3": "Enemies hit are frozen for 0.3 s",
   "tier4": "Every 6th hit builds a turret at your feet (up to 2 per wave)",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "shortspear": {
   "name": "Short Spear",
   "desc": "Stabs straight ahead, piercing a whole line. Longer reach than the Mechanical Keyboard",
   "tier3": "Enemies hit are frozen for 0.3 s",
   "tier4": "the tip explodes in a circle (50% damage)",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "grenade": {
   "name": "Dump Grenade",
   "desc": "Lobbed into the thickest crowd, blows up after 0.6 s; clears the front row, fast enemies can dodge it",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "lightning": {
   "name": "Lightning Network",
   "desc": "Hits one, jumps to the next, ×0.8 damage per jump. Great against conga lines",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "consensus": {
   "name": "Consensus Node",
   "desc": "No aiming: hits everything around you on a timer",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "honeypot": {
   "name": "Honeypot Contract",
   "desc": "Plants contracts in crowds; whoever steps in gets hurt and stuck (you can check in, you can't check out)",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "rugpull": {
   "name": "Rug Pull",
   "desc": "Lays a rug in the crowd and yanks it after 1.5 s, hurting and flinging everything on it",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "shills": {
   "name": "Shill Accounts",
   "desc": "Airdrops a swarm of alts that poke into crowds and tank for you. T3 stirs drama (poked enemies take +20% from other minions), T4 slams a ring every 4th hit",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "shillbot": {
   "name": "Shill Bot",
   "desc": "Posts at the lowest-HP enemy from a safe distance, low HP. T3 bullets pierce 1, T4 fires two",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "ironfan": {
   "name": "Diehard Fan",
   "desc": "Tanky and draws aggro (even elites chase it), sticks by you. T3 body-blocks (enemies within 40 −40% speed), T4 takes 30% of the hits meant for you",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "groupadmin": {
   "name": "Group Admin",
   "desc": "Doesn't fight; buffs damage and attack speed of minions within 110 (best buff only, no stacking). T3 heals 1/s in the aura, T4 revives a freshly dead minion every 10 s",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "poster": {
   "name": "Referral Poster",
   "desc": "Stays at its drop point and spawns temporary alts (they leave after a few seconds). T3 temp alts have a 20% chance to spawn another on kill, T4 spawns T2 alts that last 12 s",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "boomer": {
   "name": "Spam Bomber",
   "desc": "Rushes the thickest crowd and explodes on contact (scales with blast radius %). T3 stuns 1 s, T4 splits into 2 T1 Spam Bombers",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "hunter": {
   "name": "Airdrop Hunter",
   "desc": "Its kills always drop 1 coin. From T2 it collects coins within 120 for you (doesn't attack while collecting), T3 also grabs Red Envelopes to heal you, T4 collected coins have a 10% chance to double",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "bullrun": {
   "name": "Bull Run",
   "desc": "A bull lowers its head and charges straight through the horde, sending enemies flying (invulnerable while charging). Tier III stuns anything it hits for 0.6 s; Tier IV stomps when the charge ends, hitting a ring for 1.5× damage",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "daodun": {
   "name": "Sword & Shield",
   "desc": "A Shiba furball with a kitchen cleaver and a knight's shield (what da dog doin'?) that takes 40% less damage. Every few seconds it yells \"Sword & shield!\" and every enemy within 120 goes after it for 2.5 s. Tier III pulls elites too; Tier IV counters: hit it up close and it strikes back",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "doge": {
   "name": "Doge",
   "desc": "A Shiba stands at the edge of the horde and barks forward (such wow): enemies in a 90-range cone get hit and pushed back. Tier III scares them stiff for 0.5 s; Tier IV barks all 360°",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "spincat": {
   "name": "Spin Cat",
   "desc": "A cat dives into the thickest crowd and spins in place, hitting everything around it every 0.4 s (scales with Blast radius %). Tier III pulls nearby enemies in; Tier IV spins wider",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "emptywallet": {
   "name": "Empty Wallet",
   "desc": "The poorer you are, the harder it hits; flat broke, every hit knocks back; with cash in your pocket you can barely lift it",
   "tier3": "every hit crits while you're broke",
   "tier4": "the arc grows to 1.6×",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "vaulthammer": {
   "name": "Vault Hammer",
   "desc": "Leaps onto an enemy and slams the landing circle; hits harder the more coins you hold",
   "tier3": "Enemies hit are frozen for 0.4 s",
   "tier4": "the shockwave reaches 1.7× further, 50% damage on the outer ring",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "liqblade": {
   "name": "Liquidation Blade",
   "desc": "A long, thin quick-draw slash that hits everything in a line; hits harder the lower your HP (×2 near empty)",
   "tier3": "regular enemies left below 10% HP are executed (bosses excluded)",
   "tier4": "an execute resets the cooldown, strike again right away",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "kscissors": {
   "name": "Candle Shears",
   "desc": "Snips each enemy twice; +1% damage for every shop reroll this run (up to +80%)",
   "tier3": "if the second snip kills, it snips the next enemy nearby",
   "tier4": "if both snips crit, one more snip",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "coldbrick": {
   "name": "Cold Wallet Brick",
   "desc": "One heavy smack that sends enemies flying; anything they crash into takes half damage",
   "tier3": "both enemies that collide are frozen for 0.5 s",
   "tier4": "enemies smacked into a wall take another hit (100% damage)",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "leverspear": {
   "name": "Leverage Lance",
   "desc": "+20% per hit on the same enemy (up to ×3); resets when you switch targets",
   "tier3": "at full stacks this thrust has ×1.6 range",
   "tier4": "at full stacks each thrust explodes on the target (60% damage)",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "dealerpair": {
   "name": "Wash Trade Twins",
   "desc": "Sweeps front and back at once, hitting enemies behind you too; each side deals half damage",
   "tier3": "when both front and back hit an enemy, each side deals ×1.5 damage",
   "tier4": "pulls enemies hit 30 toward you",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "leeksickle": {
   "name": "Exit Liquidity Sickle",
   "desc": "Spins a full circle and hits everything around you; only every 3rd spin deals full damage, the rest deal 40%",
   "tier3": "kills on the full-damage spin drop 1 extra coins",
   "tier4": "the full-damage spin goes around twice",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "scooter": {
   "name": "Delivery Scooter",
   "desc": "You are the weapon: ram enemies in front of you while moving and send them flying; faster means harder hits; does nothing while you stand still",
   "tier3": "when a rammed enemy crashes into another, that one takes 50% damage too",
   "tier4": "invulnerable for 0.3 s after ramming",
   "bullet": {
    "1": "",
    "2": "",
    "3": "",
    "4": ""
   }
  },
  "brick": {
   "name": "Brick Gun",
   "desc": "Bounces between enemies; the first shot only reaches 150",
   "bullet": {
    "1": "Bounce 2",
    "2": "Bounce 3",
    "3": "Bounce 4",
    "4": "Bounce 5"
   }
  },
  "splitgun": {
   "name": "Fork Gun",
   "desc": "Splits on hit, pops open crowds; slow bullets",
   "bullet": {
    "1": "Splits into 2 on hit",
    "2": "Splits into 2 on hit",
    "3": "Splits into 3 on hit",
    "4": "Splits into 3 on hit"
   }
  },
  "rebound": {
   "name": "Dead-Cat Bounce Gun",
   "desc": "Bounces off walls, +20% damage per bounce; stops at the first enemy",
   "bullet": {
    "1": "Wall bounce 2 (+20% each)",
    "2": "Wall bounce 2 (+20% each)",
    "3": "Wall bounce 3 (+20% each)",
    "4": "Wall bounce 4 (+20% each)"
   }
  }
 },
 "items": {
  "sharp": {
   "name": "Diamond Hands",
   "desc": "Damage +6%"
  },
  "spring": {
   "name": "Energy Drink",
   "desc": "Attack speed +8%"
  },
  "vital": {
   "name": "Spa Day",
   "desc": "Max HP +4"
  },
  "medkit": {
   "name": "Cat Therapy",
   "desc": "Regen +3 (Regen 0.36 HP/s)"
  },
  "boots": {
   "name": "New Kicks",
   "desc": "Speed +6%"
  },
  "magnet": {
   "name": "Money Magnet",
   "desc": "Pickup +40%"
  },
  "plating": {
   "name": "Stop-Loss",
   "desc": "Armor +1"
  },
  "lucky": {
   "name": "Insider Tip",
   "desc": "Luck +15, Armor -1"
  },
  "piggy": {
   "name": "Piggy Bank",
   "desc": "Harvest +3; permanent, every wave: Harvest +1; weapons sell for 10% less"
  },
  "scope": {
   "name": "Telescope",
   "desc": "Range +15"
  },
  "dice": {
   "name": "Dice",
   "desc": "Crit +4%"
  },
  "bull": {
   "name": "Bull Gloves",
   "desc": "Melee damage +2 (melee weapons only)"
  },
  "bear": {
   "name": "Bear Scope",
   "desc": "Ranged damage +2 (ranged weapons only)"
  },
  "wrench": {
   "name": "Toolbox",
   "desc": "Engineering +2 (turrets +3 per shot, mines +6 per blast, Wrench / Honeypot Contract / Rug Pull +2 / 3 / 4 per hit, minion HP +1)"
  },
  "lighter": {
   "name": "Lighter",
   "desc": "Elemental damage +1 (elemental weapons only); Elemental damage another +0.25 × wave (wave 4: +1, wave 8: +2); the catch: 2% chance per second to self-burn for 1 HP (~1.2 HP per minute, stacks to 5%)"
  },
  "coffee": {
   "name": "Iced Americano",
   "desc": "Attack speed +12%, Max HP -2"
  },
  "glass": {
   "name": "10x Leverage",
   "desc": "Damage +20%, Max HP -4"
  },
  "leech": {
   "name": "Vampire Mask",
   "desc": "Lifesteal +6%, Regen -2"
  },
  "slide": {
   "name": "Kneepads",
   "desc": "Dodge +9%, Armor -1"
  },
  "hongbao": {
   "name": "Red Envelope Rain",
   "desc": "Red Envelope drop chance on kill +5% (normally 1%); Picking up Red Envelopes (Heal pickups)heal 1 more (normally 3 + 5% max HP); the catch: Red Envelopes vanish after 5 s (normally 8 s)"
  },
  "kettle": {
   "name": "Self-Care Kettle",
   "desc": "Regen +2 (Regen 0.24 HP/s); Picking up Red Envelopes (Heal pickups)heal 3 more (normally 3 + 5% max HP)"
  },
  "cactus": {
   "name": "Cactus",
   "desc": "Armor +2; Touching you hurts them: 6 (+armor)"
  },
  "turret": {
   "name": "Trading Bot",
   "desc": "Engineering +1; Drops 1 turrets at random spots each wave start (they don't follow you): hits enemies within 210 every 1.1 s, 4 + 1.5 × Engineering per shot"
  },
  "mine": {
   "name": "Landmines",
   "desc": "Engineering +1; Plants a mine at a random spot every 6 s (up to 12): boom on contact, damage 10 + 3 × Engineering; the catch: you take 1 if you're standing next to it"
  },
  "still": {
   "name": "Touch Grass",
   "desc": "Standing still: Damage +25%, Attack speed +15%; Moving: Damage -15%"
  },
  "surf": {
   "name": "Surfboard",
   "desc": "Moving: Speed +10%, Dodge +5%; Standing still: Dodge -10%"
  },
  "fomo": {
   "name": "FOMO",
   "desc": "permanent, every wave: Damage +3%, Max HP -1"
  },
  "coupon": {
   "name": "Coupon",
   "desc": "Shop 8% cheaper; weapons sell for 20% at most; Limit 3"
  },
  "deposit": {
   "name": "Term Deposit",
   "desc": "Wave end: 1 interest per 8 coins held (up to 12); weapons sell for 20% at most"
  },
  "nuke": {
   "name": "Panic Sell All",
   "desc": "8% chance for kills to explode, damage 2 + 2 × current wave (wave 5: 12, wave 10: 22), radius 50; the catch: you take 1 if it blows within 60 of you"
  },
  "whale": {
   "name": "Whale",
   "desc": "Max HP +10, Armor +3, Speed -10%"
  },
  "minimal": {
   "name": "Minimalism",
   "desc": "Per empty weapon slot: Damage +15%, Attack speed +10% (6 slots holding only 2 = Damage +60%, Attack speed +40%); Unique"
  },
  "allin": {
   "name": "All In",
   "desc": "Damage +40%, Armor -3, Dodge -5%"
  },
  "bubble": {
   "name": "Bubble",
   "desc": "Enemy count +20%; Coin drops +50%; Limit 2"
  },
  "hedge": {
   "name": "Hedge",
   "desc": "Armor +1 per melee weapon, Range +10 per ranged weapon"
  },
  "fullpos": {
   "name": "Full Position",
   "desc": "At full HP: Damage +30%"
  },
  "diamond": {
   "name": "Generational Bottom",
   "desc": "Regen -5; Below half HP: Damage +50%, Attack speed +30%, Lifesteal +10%; Unique"
  },
  "printer": {
   "name": "Money Printer",
   "desc": "Harvest +15; permanent, every wave: Harvest +2; prices ×1.05 the moment you buy it; Unique"
  },
  "golden": {
   "name": "Legendary Card",
   "desc": "Damage +15%, Attack speed +15%, Crit +10%, Speed +10%, Max HP +10; the shop stops offering 1-star items; Unique"
  },
  "fork": {
   "name": "Hard Fork",
   "desc": "Weapon slots +1; Unique"
  },
  "rebate": {
   "name": "Cashback",
   "desc": "per 10 coins spent in the last shop, damage this wave +2% (up to +20%); no interest"
  },
  "cashrain": {
   "name": "Money Rain",
   "desc": "Coin Spray big coins explode on landing (damage ×0.5, radius 50), exploded coins can't be picked up"
  },
  "credit": {
   "name": "Credit Card",
   "desc": "you can go negative, up to 30 in debt; debt counts as broke (broke-mode bonuses maxed); debt grows 20% each wave start; shop locks once debt passes 30, pay it back before buying again; Unique"
  },
  "chop": {
   "name": "Impulse Buy",
   "desc": "Damage +5%, Attack speed +5%; Shop prices +5%"
  },
  "yolo": {
   "name": "YOLO",
   "desc": "Crit +15% while holding under 10 coins, Speed +10%; Damage -15% while holding over 30 coins"
  },
  "sanjin": {
   "name": "Easy Come Easy Go",
   "desc": "once per wave, when 25 enemies are on the field (or 50% of the wave has passed)yeets all your coins at once: one big coin per 5 coins (up to 40, each hits for 4.5× Coin Spray, counts as T1 without a Coin Spray)all aimed at the nearest enemies; coins stick in enemies, kill them to get it back, misses land as pickups; Unique"
  },
  "pierceup": {
   "name": "Pierce Through",
   "desc": "Bullet pierce +1; Bullet weapon damage -10%"
  },
  "hopper": {
   "name": "Bounce Order",
   "desc": "Attack speed -8%; Bullets bounce 1 times on hit"
  },
  "matryo": {
   "name": "Matryoshka",
   "desc": "Bullets split into 2 on kill; Bullet weapon range -15%"
  },
  "fence": {
   "name": "Fence Sitter",
   "desc": "Bullets bounce off walls 1 times; Bullet speed -15%"
  },
  "multisig": {
   "name": "Multisig",
   "desc": "Bullet weapons fire 1 extra; Bullet weapon damage -25%"
  },
  "router": {
   "name": "Cross-Chain Router",
   "desc": "turret bullets pierce too, bounce, split; Turret damage -10%"
  },
  "arbchain": {
   "name": "Arbitrage Chain",
   "desc": "Bullets bounce 2 times on hit; bounces don't lose damage, damage per jump +10%; all bullet pierce set to 0; Unique"
  },
  "alert": {
   "name": "Payment Ping",
   "desc": "Picking up a coin has a 15% chance to zap a random enemy 1 (+20% luck) gimmick damage"
  },
  "firecracker": {
   "name": "Lucky Firecrackers",
   "desc": "Grabbing a Red Envelope blasts a circle around you 4 (+25% max HP) gimmick damage, radius 80; the catch: Red Envelope healing -50%"
  },
  "goji": {
   "name": "Boomer Thermos",
   "desc": "Speed -3%; Each 3 HP healed (overhealing at full HP counts too), zaps a random enemy 2 (+5% max HP) gimmick damage"
  },
  "airnav": {
   "name": "Airdrop GPS",
   "desc": "Picking up an Airdrop Crate drops a strike on a random enemy 8 (+100% engineering) gimmick damage (lands after 1 s, radius 70)"
  },
  "feeup": {
   "name": "Fee Hike",
   "desc": "Damage -10%; Gimmick damage +25% (pickups, Heal, piggy bank damage)"
  },
  "pigplus": {
   "name": "Bigger Piggy",
   "desc": "Piggy bank capacity +10; Piggy smash damage ×1.5; the catch: 10% more of picked-up coins go into the piggy, less in your wallet; Only appears for Piggy Bank Kid; Unique"
  },
  "installment": {
   "name": "Piggy Installments",
   "desc": "1 more piggy banks fill in turn; Piggy bank capacity -5; Only appears for Piggy Bank Kid; Limit 1"
  },
  "club": {
   "name": "Paid Alpha Group",
   "desc": "XP +35%; Pay a 1-coin membership fee at the end of each wave"
  },
  "allnight": {
   "name": "All-Night Review",
   "desc": "XP +40%, Regen -2"
  },
  "crash": {
   "name": "Crash Course",
   "desc": "XP +100%; the catch: From wave 10, XP another -125%"
  },
  "tenure": {
   "name": "Years in the Game",
   "desc": "Every 1 levels: Damage +1% (Lv 10 +10, Lv 20 +20); the catch: Level-ups no longer give 1 max HP"
  },
  "tuition": {
   "name": "Market Tuition",
   "desc": "Coins left on the ground at wave end don't go to pending, 1 coins become 1 XP; Unique"
  },
  "research": {
   "name": "DYOR",
   "desc": "XP -10%; 1 more choices on level-up; Limit 2"
  },
  "buyfans": {
   "name": "Buy Followers",
   "desc": "Minion cap per summon weapon +1; the catch: Lose 1 coins whenever a minion dies"
  },
  "groupowner": {
   "name": "Chat Owner",
   "desc": "Summon damage +40%; the catch: Non-summon weapon damage -30%"
  },
  "fanecon": {
   "name": "Fan Economy",
   "desc": "Minions use your full crit chance; Minion hits heal you with your lifesteal; the catch: Non-summon weapon damage -20%; Unique"
  },
  "dimred": {
   "name": "Outclassed",
   "desc": "For every 1 levels above the current wave, Damage +4%; negative if you're below it"
  }
 },
 "stats": {
  "maxhp": "Max HP",
  "dmg": "Damage %",
  "atkspd": "Attack speed %",
  "crit": "Crit %",
  "range": "Range",
  "armor": "Armor",
  "dodge": "Dodge %",
  "regen": "Heal",
  "lifesteal": "Lifesteal %",
  "speed": "Speed %",
  "harvest": "Harvest",
  "melee": "Melee damage",
  "ranged": "Ranged damage",
  "element": "Elemental damage",
  "eng": "Engineering",
  "luck": "Luck",
  "pickup": "Pickup %",
  "summon": "Summon damage %",
  "blast": "Blast radius %",
  "xp": "XP %"
 },
 "tags": {
  "melee": "Melee",
  "ranged": "Ranged",
  "precise": "Precise",
  "tech": "Tech",
  "econ": "Economy",
  "element": "Elemental",
  "eng": "Engineering",
  "summon": "Summon",
  "blast": "Blast"
 },
 "schools": {
  "scavenge": "Scavenger",
  "hoard": "Hoarder",
  "lp": "Liquidity Provider",
  "mining": "Miner",
  "speed": "Speedrunner",
  "lucky": "Lottery",
  "risk": "On The Edge",
  "summon": "Shill Army",
  "camp": "Turtle Up",
  "element": "Emotional Damage",
  "blast": "Chain Liquidation",
  "trader": "Trader",
  "spend": "Big Spender",
  "ballistic": "Ballistics",
  "xp": "Paid Courses"
 },
 "enemies": {
  "chaser": "Red Candle",
  "runner": "Panic Seller",
  "brute": "Bear",
  "spitter": "Shill Guy",
  "charger": "Wick",
  "boss": "Liquidation Bear",
  "splitter": "Splitting Candle",
  "healer": "Pump Buddy",
  "bomber": "Kamikaze Short",
  "summoner": "Pump Group Admin",
  "shield": "Plunge Protection Team",
  "puddler": "Liquidity Trap",
  "btc": "Orange Coin",
  "air": "Vaporcoin",
  "limit": "Limit Order",
  "market": "Market Order",
  "sol": "Downtime Racer",
  "uni": "Swap Unicorn",
  "doge": "Shiba Pup",
  "luna": "Moon Crescent",
  "usdt": "Uncle Stable",
  "avax": "Avalanche Ball",
  "pepe": "Smug Frog",
  "tudog": "Rug Mutt",
  "fan": "Signal Guru",
  "ponzi": "Ponzi Scheme",
  "kol": "Crypto Influencer",
  "maker": "Market Maker",
  "miner": "Mining Rig",
  "block": "Block",
  "liq": "Liquidation Bot",
  "smash": "Dump Hammer",
  "sniper": "Insider Sniper",
  "reaper": "Rekt Reaper",
  "margin": "Margin Call",
  "wallet": "Sleeping Whale"
 },
 "scenes": {
  "villa": {
   "name": "WAGMI · Villa Party",
   "desc": "The arena becomes a private villa pool party: harvest +10 and luck +20 each wave, guests make it rain 2–3 times per wave; it's packed, speed −10%"
  },
  "safari": {
   "name": "WAGMI · Safari Migration",
   "desc": "Charter flight to the great migration: every 6 s a wildebeest herd crosses the arena, enemies hit lose 30% HP; if it blocks you, your speed halves"
  },
  "yacht": {
   "name": "WAGMI · Yacht Party",
   "desc": "Rent a yacht and party: the outer ring is sea, enemies in water −40% speed; every 8 s a champagne bottle pops and blasts nearby enemies away"
  },
  "casino": {
   "name": "WAGMI · Private Casino",
   "desc": "Buy out the casino: every kill spins a slot machine, 8% for +1 coin, 2% to heal 1, 0.5% for a 777 jackpot worth 5 coins"
  },
  "concert": {
   "name": "WAGMI · Private Concert",
   "desc": "Book a stadium for a concert: fans throw 2 Red Envelopes per wave; 10 kills within 3 s gets the crowd roaring, +15% attack speed for 3 s"
  },
  "moon": {
   "name": "WAGMI · To The Moon",
   "desc": "Private rocket to the Moon: low gravity, enemies fly further when hit; a meteor lands every 10 s, enemies hit lose 40% HP, never you"
  },
  "exchange": {
   "name": "WAGMI · Ring The Bell",
   "desc": "Buy the exchange and ring the bell yourself: at each wave start and every 12 s after, all enemies freeze for 1.5 s (bosses 0.5 s); harvest +5 per wave"
  },
  "ski": {
   "name": "WAGMI · Ski Resort",
   "desc": "Book the whole mountain: an avalanche sweeps the arena every 12 s, enemies caught lose 25% HP and freeze for 1 s; slippery snow, enemies fly further"
  }
 }
};
