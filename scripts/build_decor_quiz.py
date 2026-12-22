"""Décor du quiz : la Terre dessinée par quiz-decor.js.

data/carte/pays_carte.topojson très simplifié, les 41 pays du quiz à part, le reste fondu en une seule
forme. C'est un décor (petites îles retirées), pas une carte à lire.
Sortie : img/quiz/terre.json. Demande Node.js (mapshaper par npx, même version que build_carte.py).
"""
import csv
import json
import shutil
import subprocess
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SORTIE = RACINE / "img" / "quiz"


def terre():
    with open(RACINE / "data" / "pays_liste.csv", encoding="utf-8") as f:
        quiz = [l["iso3"] for l in csv.DictReader(f)]
    npx = shutil.which("npx")
    if not npx:
        sys.exit("npx introuvable : installe Node.js puis relance.")
    cible = SORTIE / "terre.json"
    resultat = subprocess.run(
        [npx, "--yes", "mapshaper@0.7.101", "-i", str(RACINE / "data/carte/pays_carte.topojson"),
         "-each", f"iso3 = {json.dumps(quiz)}.indexOf(iso3) > -1 ? iso3 : ''", "-dissolve", "iso3",
         "-filter-islands", "min-area=2500km2", "-simplify", "visvalingam", "weighted", "3.5%", "keep-shapes",
         "-o", "format=geojson", "gj2008", "precision=0.05",   # gj2008 : contours dans le sens attendu par D3
         str(cible)],
        capture_output=True, text=True, encoding="utf-8")
    if resultat.returncode:
        sys.exit("mapshaper a échoué :\n" + resultat.stderr)
    formes = {f["properties"]["iso3"] for f in json.loads(cible.read_text(encoding="utf-8"))["features"]}
    if formes != set(quiz) | {""}:
        sys.exit(f"Terre incomplète : {sorted((set(quiz) | {''}) ^ formes)}")
    print(cible.relative_to(RACINE), f"{cible.stat().st_size / 1024:.0f} Ko, {len(quiz)} pays du quiz")


if __name__ == "__main__":
    SORTIE.mkdir(parents=True, exist_ok=True)
    terre()
