"""Canonical make and model names, shared by training and the API.

Datasets and people write the same car many ways: "Swift Dzire VDI", "Dzire LXI",
"swift-dzire"; "XUV 700", "XUV700 AX7"; "Grand i10 Nios" vs "Grand Vitara". Keeping only
the first word (the old rule) merged Grand i10 with Grand Vitara and split Dzire in two.

Every make/model becomes a compact key: lower-case letters and digits only
("Grand i10 Nios" -> "grandi10nios"). For a model we take the longest of its first
1-3 words that is a known multi-word model, then apply aliases.

The tables are saved inside the trained model (meta["names"]) and the API applies
the same rules to what users type (backend/app/services/price_service.py), so the two
can never drift apart. Change them here, retrain, and the API follows.
"""
from __future__ import annotations

import re

UNKNOWN = "unknown"
NAME_SCHEME = "key-v1"

MAKE_ALIASES = {
    "maruti": "marutisuzuki", "suzuki": "marutisuzuki",
    "mercedes": "mercedesbenz", "benz": "mercedesbenz",
    "land": "landrover", "rover": "landrover",
    "vw": "volkswagen", "mgmotor": "mg", "morrisgarages": "mg",
    "mahindrassangyong": "mahindra", "mahindraandmahindra": "mahindra",
    "rolls": "rollsroyce", "opelcorsa": "opel", "ashok": "ashokleyland",
}

# Multi-word models (as keys). Single-word models need no entry.
MULTI_WORD_MODELS = sorted({
    "grandi10", "grandi10nios", "grandvitara", "wagonr", "altok10", "alto800", "swiftdzire",
    "innovacrysta", "scross", "spresso", "vitarabrezza", "elitei20", "i20active", "i20nline",
    "redigo", "kuv100", "tuv300", "xuv300", "xuv500", "xuv700", "xuv3xo", "xuv400", "scorpion",
    "scorpioclassic", "boleroneo", "nexonev", "tiagoev", "tigorev", "punchev", "hectorplus", "zsev",
    "cometev", "rangerover", "rangeroverevoque", "rangeroversport", "rangerovervelar",
    "discoverysport", "3series", "5series", "7series", "3seriesgt", "6seriesgt", "x1", "cclass",
    "eclass", "sclass", "glaclass", "glcclass", "gleclass", "aclass", "bclass", "cityhybrid",
    "fortunerlegender", "urbancruiser", "urbancruiserhyryder", "innovahycross", "kwidclimber",
    "newsafari", "safaristorme", "santafe", "grandepunto", "nuvosport", "sumogold", "indigoecs", "zestquadrajet",
})

MODEL_ALIASES = {
    "swiftdzire": "dzire", "alto800": "alto", "vitarabrezza": "brezza", "elitei20": "i20",
    "i20active": "i20", "kwidclimber": "kwid", "newsafari": "safari", "safaristorme": "safari",
    "scorpioclassic": "scorpio", "xuv3oo": "xuv300", "xuv5oo": "xuv500", "xuv7oo": "xuv700",
    "urbancruiserhyryder": "hyryder", "fortunerlegender": "fortuner", "sumogold": "sumo",
    "indigoecs": "indigo", "zestquadrajet": "zest", "cityhybrid": "city", "wagon": "wagonr",
    "glaclass": "gla", "glcclass": "glc", "gleclass": "gle", "3seriesgt": "3series",
}

# Short or ambiguous names some datasets use, resolved per make ("make|model" keys).
MAKE_MODEL_ALIASES = {
    "hyundai|grand": "grandi10", "hyundai|elite": "i20",
    "marutisuzuki|grand": "grandvitara", "marutisuzuki|vitara": "brezza", "marutisuzuki|s": "spresso",
    "landrover|rover": "rangerover", "landrover|evoque": "rangeroverevoque", "landrover|range": "rangerover",
    "honda|cr": "crv", "honda|wr": "wrv", "honda|br": "brv",
    "mercedesbenz|c": "cclass", "mercedesbenz|e": "eclass", "mercedesbenz|s": "sclass",
    "mercedesbenz|a": "aclass", "mercedesbenz|b": "bclass",
    "bmw|3": "3series", "bmw|5": "5series", "bmw|6": "6seriesgt", "bmw|7": "7series",
    "mahindra|kuv": "kuv100", "mahindra|tuv": "tuv300",
    "toyota|urban": "urbancruiser", "datsun|redi": "redigo",
}

LEADING_FILLER = {"new", "the", "all"}

BODY_BY_MODEL = {
    # hatchbacks
    **dict.fromkeys([
        "alto", "altok10", "wagonr", "swift", "baleno", "celerio", "ritz", "ignis", "spresso", "zen", "estilo",
        "astar", "800", "i10", "grandi10", "grandi10nios", "i20", "i20nline", "santro", "eon", "getz",
        "indica", "tiago", "tiagoev", "bolt", "nano", "altroz", "jazz", "brio", "glanza", "polo", "fabia", "kwid",
        "pulse", "grandepunto", "micra", "figo", "freestyle", "beat", "spark", "punto", "redigo", "go", "cooper", "c3",
        "cometev", "aclass", "bclass", "palio", "uva", "a2",
    ], "hatchback"),
    # sedans
    **dict.fromkeys([
        "dzire", "ciaz", "sx4", "esteem", "verna", "accent", "elantra", "xcent", "aura", "zest", "tigor", "tigorev",
        "indigo", "verito", "city", "amaze", "civic", "accord", "corolla", "etios", "camry", "yaris", "vento",
        "ameo", "jetta", "passat", "rapid", "octavia", "superb", "laura", "scala", "sunny", "aspire", "fiesta",
        "ikon", "cruze", "sail", "linea", "virtus", "slavia", "3series", "5series", "7series", "6seriesgt",
        "a4", "a6", "a8", "cclass", "eclass", "sclass", "s60", "s90", "xf", "xe", "lancer", "es", "ls",
        "quattroporte", "ghibli", "panamera", "cla", "a3", "aveo", "optra", "manza", "fluence", "teana", "sonata",
    ], "sedan"),
    # SUVs
    **dict.fromkeys([
        "brezza", "grandvitara", "gypsy", "scross", "jimny", "fronx", "creta", "venue", "tucson", "santafe",
        "kona", "alcazar", "exter", "nexon", "nexonev", "harrier", "hexa", "safari", "sumo", "punch", "punchev",
        "scorpio", "scorpion", "xuv300", "xuv3xo", "xuv400", "xuv500", "xuv700", "bolero", "boleroneo", "thar",
        "tuv300", "kuv100", "quanto", "wrv", "brv", "crv", "elevate", "fortuner", "landcruiser", "hyryder",
        "urbancruiser", "tiguan", "taigun", "kodiaq", "kushaq", "yeti", "duster", "kiger", "terrano", "kicks",
        "magnite", "xtrail", "ecosport", "endeavour", "seltos", "sonet", "hector", "hectorplus", "astor",
        "gloster", "zsev", "compass", "meridian", "wrangler", "captiva", "trailblazer", "x1", "x3", "x4", "x5",
        "x6", "x7", "q3", "q5", "q7", "q8", "gla", "glc", "gle", "gls", "glclass", "xc40", "xc60", "xc90",
        "rangerover", "rangeroverevoque", "rangeroversport", "rangerovervelar", "discovery", "discoverysport",
        "defender", "freelander", "fpace", "epace", "mux", "pajero", "outlander", "cayenne", "macan", "gurkha",
        "nx", "rx", "nuvosport", "c5aircross", "alturas", "rexton", "aircross",
    ], "suv"),
    # MPVs / vans / pickups
    **dict.fromkeys([
        "ertiga", "xl6", "innova", "innovacrysta", "innovahycross", "invicto", "marazzo", "xylo", "triber",
        "lodgy", "carnival", "carens", "mobilio", "enjoy", "tavera", "qualis", "evalia", "rumion",
    ], "minivan"),
    **dict.fromkeys(["omni", "eeco", "versa", "venture", "winger"], "van"),
    **dict.fromkeys(["dmax", "hilux", "yodha", "xenon", "bolerocamper"], "pickup"),
    **dict.fromkeys(["z4", "boxster", "tt", "mustang"], "convertible"),
    **dict.fromkeys(["gtc4lusso", "911", "cayman", "z4roadster"], "coupe"),
}


def key(value: object) -> str:
    """'Grand i10 Nios' -> 'grandi10nios'; empty or missing -> 'unknown'."""
    if value is None or (isinstance(value, float) and value != value):
        return UNKNOWN
    k = re.sub(r"[^a-z0-9]", "", str(value).lower())
    return k or UNKNOWN


def canonical_make(value: object) -> str:
    k = key(value)
    return MAKE_ALIASES.get(k, k)


def canonical_model(make: str, value: object) -> str:
    """Model name (possibly with trim, e.g. 'Swift Dzire VDI') -> canonical model key."""
    if value is None or (isinstance(value, float) and value != value):
        return UNKNOWN
    words = [w for w in re.split(r"[\s/]+", str(value).strip()) if w]
    while len(words) > 1 and key(words[0]) in LEADING_FILLER:
        words = words[1:]
    if not words:
        return UNKNOWN
    picked = key(words[0])
    for n in (3, 2):
        if len(words) >= n and key("".join(words[:n])) in MULTI_WORD_MODELS:
            picked = key("".join(words[:n]))
            break
    picked = MODEL_ALIASES.get(picked, picked)
    return MAKE_MODEL_ALIASES.get(f"{make}|{picked}", picked)


def body_type(model_key: str) -> str:
    return BODY_BY_MODEL.get(model_key, UNKNOWN)


def tables() -> dict:
    """Saved in the model so the API applies identical rules (see module docstring)."""
    return {
        "scheme": NAME_SCHEME,
        "make_aliases": MAKE_ALIASES,
        "multi_word_models": MULTI_WORD_MODELS,
        "model_aliases": MODEL_ALIASES,
        "make_model_aliases": MAKE_MODEL_ALIASES,
        "leading_filler": sorted(LEADING_FILLER),
    }
