"""Fond de carte du globe des passeports, dessiné par globe.js.

data/carte/pays_carte.topojson est fait pour être exact, il est trop lourd pour un globe : ses frontières
sont simplifiées et les îlots retirés. Chaque pays garde sa forme ou, s'il est tout petit, sa pastille.
Le script ajoute deux choses que la page n'a pas à recalculer :
  - centre  : le milieu du plus grand morceau du pays (la France sans la Guyane), où le globe se tourne ;
  - voisins : les pays que touche la pastille d'un petit pays, pour qu'elle ne soit jamais enfouie sous eux.
Sortie : img/globe/monde.json. Demande Node.js (mapshaper par npx, même version que build_carte.py).
"""
import csv
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SOURCE = RACINE / "data" / "carte" / "pays_carte.topojson"
SORTIE = RACINE / "img" / "globe" / "monde.json"
ILOT_KM2 = 400          # en dessous, une île ne serait qu'un bâtonnet sur le globe
PASTILLE = 0.75         # rayon d'une pastille en degrés, le même que dans globe.js


def anneaux(topo, geometrie):
    """Les morceaux du pays : une liste de polygones, chacun fait d'anneaux de points [lon, lat]."""
    (ex, ey), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]

    def arc(i):
        x = y = 0
        points = []
        for dx, dy in topo["arcs"][~i if i < 0 else i]:
            x, y = x + dx, y + dy
            points.append((x * ex + tx, y * ey + ty))
        return points[::-1] if i < 0 else points

    def anneau(ids):
        return [p for i in ids for p in arc(i)[:-1]]

    if not geometrie.get("type"):
        return []
    morceaux = [geometrie["arcs"]] if geometrie["type"] == "Polygon" else geometrie["arcs"]
    return [[anneau(ids) for ids in m] for m in morceaux]


def aire_et_centre(anneau):
    """Aire (corrigée de la latitude) et centre de gravité d'un anneau."""
    a = cx = cy = 0
    for (x1, y1), (x2, y2) in zip(anneau, anneau[1:] + anneau[:1]):
        f = x1 * y2 - x2 * y1
        a, cx, cy = a + f, cx + (x1 + x2) * f, cy + (y1 + y2) * f
    if not a:
        return 0, anneau[0]
    centre = (cx / (3 * a), cy / (3 * a))
    return abs(a) / 2 * math.cos(math.radians(centre[1])), centre


def contient(morceaux, x, y):
    for morceau in morceaux:
        dedans = False
        for anneau in morceau:                       # les trous inversent le résultat
            for (x1, y1), (x2, y2) in zip(anneau, anneau[1:] + anneau[:1]):
                if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                    dedans = not dedans
        if dedans:
            return True
    return False


def main():
    npx = shutil.which("npx")
    if not npx:
        sys.exit("npx introuvable : installe Node.js puis relance.")
    SORTIE.parent.mkdir(parents=True, exist_ok=True)
    r = subprocess.run(
        [npx, "--yes", "mapshaper@0.7.101", "-i", str(SOURCE),
         "-filter-islands", f"min-area={ILOT_KM2}km2",
         "-simplify", "visvalingam", "weighted", "22%", "keep-shapes",
         "-clean", "allow-empty", "-o", "format=topojson", "quantization=60000", str(SORTIE)],
        capture_output=True, text=True, encoding="utf-8")
    if r.returncode:
        sys.exit("mapshaper a échoué :\n" + r.stderr)

    topo = json.loads(SORTIE.read_text(encoding="utf-8"))
    geometries = topo["objects"]["pays"]["geometries"]
    source = json.loads(SOURCE.read_text(encoding="utf-8"))["objects"]["pays"]["geometries"]
    if {g["properties"]["adm0_a3"] for g in geometries} != {g["properties"]["adm0_a3"] for g in source}:
        sys.exit("Des pays ont disparu pendant la simplification.")
    formes = {g["properties"]["adm0_a3"]: anneaux(topo, g) for g in geometries}

    sans_rien = []
    for g in geometries:
        p = g["properties"]
        morceaux, repere = formes[p["adm0_a3"]], p.get("repere")
        if not morceaux and not repere:
            sans_rien.append(p["nom_fr"])
            if p["iso3"]:
                sys.exit(f"{p['nom_fr']} n'a plus ni forme ni pastille : baisse ILOT_KM2.")
        centre = repere or (max((aire_et_centre(m[0]) for m in morceaux))[1] if morceaux else None)
        neuf = {"code": p["adm0_a3"], "iso3": p["iso3"], "nom": p["nom_fr"]}
        if centre:
            neuf["centre"] = [round(c, 2) for c in centre]
        if repere:
            x, y = repere
            bord = [(x, y)] + [(x + PASTILLE * math.cos(a) / math.cos(math.radians(y)), y + PASTILLE * math.sin(a))
                               for a in (k * math.pi / 8 for k in range(16))]
            neuf["pastille"] = True
            neuf["voisins"] = sorted(c for c, f in formes.items() if c != p["adm0_a3"] and any(contient(f, *b) for b in bord))
        g["properties"] = neuf

    with open(RACINE / "data" / "pays_monde.csv", encoding="utf-8-sig") as f:
        attendus = {l["iso3"] for l in csv.DictReader(f)}
    presents = [g["properties"]["iso3"] for g in geometries if g["properties"]["iso3"]]
    if set(presents) != attendus or len(presents) != len(attendus):
        sys.exit(f"Passeports manquants ou en double : {sorted(set(presents) ^ attendus)}")

    SORTIE.write_text(json.dumps(topo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    points = sum(map(len, topo["arcs"]))
    print(f"{SORTIE.relative_to(RACINE)} : {SORTIE.stat().st_size / 1024:.0f} Ko, {points} points, "
          f"{len(presents)} passeports, {sum('voisins' in g['properties'] for g in geometries)} pastilles")
    print("Territoires sans passeport trop petits pour le globe :", ", ".join(sans_rien) or "aucun")


if __name__ == "__main__":
    main()
