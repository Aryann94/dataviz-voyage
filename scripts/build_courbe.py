"""
build_courbe.py
---------------
Prépare la courbe de la page Passeports : « Tu pars directement » de 2019 à 2026, pour les 199 passeports.
Les données viennent de visas_historique_comptes.csv (880 Ko). La page n'a besoin que d'une colonne,
sans_demarche (sans visa + visa à l'arrivée), donc ce script écrit un petit fichier avec elle seule.

Sortie : data/visas_courbe.json
  dates   : les 57 versions, de la plus ancienne à la plus récente
  trous   : rang des versions qui suivent plus de 100 jours sans relevé (la courbe y est en pointillés)
  photos  : rang des 8 photos annuelles que montre le globe
  comptes : passeport -> 57 nombres de pays

Contrôles bloquants :
  - 199 passeports et 57 dates, sans case vide ;
  - chaque nombre est bien la somme de sans_visa et visa_arrivee, sur 198 destinations ;
  - aux 8 dates du globe, il est égal au nombre recompté dans visas_historique.json ;
  - les trous sont exactement les écarts de plus de 100 jours.

Lancement depuis la racine :
    py scripts/build_courbe.py
"""

import csv
import datetime
import json
import sys
from pathlib import Path

DONNEES = Path(__file__).resolve().parent.parent / "data"
SOURCE = DONNEES / "visas_historique_comptes.csv"
PHOTOS = DONNEES / "visas_historique.json"
SORTIE = DONNEES / "visas_courbe.json"
TROU_JOURS = 100                       # le même seuil que build_visas_historique.py
PASSEPORTS, VERSIONS, DESTINATIONS = 199, 57, 198


def main():
    with SOURCE.open(encoding="utf-8", newline="") as f:
        lignes = list(csv.DictReader(f))
    historique = json.loads(PHOTOS.read_text(encoding="utf-8"))
    codes = historique["codes"]
    dates = sorted({l["date"] for l in lignes})
    rang = {d: i for i, d in enumerate(dates)}
    erreurs = []

    if len(dates) != VERSIONS or len(codes) != PASSEPORTS or len(lignes) != VERSIONS * PASSEPORTS:
        sys.exit(f"{len(codes)} passeports, {len(dates)} dates, {len(lignes)} lignes : "
                 f"{PASSEPORTS} x {VERSIONS} attendus")

    comptes = {c: [None] * len(dates) for c in codes}
    trous = set()
    for l in lignes:
        cle, n = f"{l['passeport_iso3']} {l['date']}", int(l["sans_demarche"])
        if n != int(l["sans_visa"]) + int(l["visa_arrivee"]) or int(l["total"]) != DESTINATIONS:
            erreurs.append(f"{cle} : sans_demarche ou total incohérent")
        comptes[l["passeport_iso3"]][rang[l["date"]]] = n
        if l["trou_avant"] == "true":
            trous.add(rang[l["date"]])
    if any(None in v for v in comptes.values()):
        erreurs.append("il manque des dates pour un passeport")

    jours = [datetime.date.fromisoformat(d) for d in dates]
    attendus = {i for i in range(1, len(jours)) if (jours[i] - jours[i - 1]).days > TROU_JOURS}
    if trous != attendus:
        erreurs.append(f"trous {sorted(trous)} au lieu de {sorted(attendus)}")

    # La courbe et le globe doivent donner le même nombre à la même date
    photos, directs = [], {l for l, s in historique["statuts"].items() if s["statut"] in historique["sans_demarche"]}
    for photo in historique["photos"]:
        k = rang[photo["date"]]
        photos.append(k)
        for i, c in enumerate(codes):
            n = sum(x in directs for x in photo["matrice"][i * len(codes):(i + 1) * len(codes)])
            if n != comptes[c][k]:
                erreurs.append(f"{c} {photo['date']} : {n} sur le globe, {comptes[c][k]} sur la courbe")
    if photos != sorted(photos) or photos[0] != 0 or photos[-1] != len(dates) - 1:
        erreurs.append("les photos annuelles doivent aller de la première à la dernière version")

    if erreurs:
        sys.exit("Fichier non écrit :\n  - " + "\n  - ".join(erreurs[:20]))

    SORTIE.write_text(json.dumps({
        "description": "Nombre de pays où l'on part sans démarche avant le départ (sans visa ou visa à l'arrivée), "
                       "par passeport et par version de Passport Index. Extrait de visas_historique_comptes.csv.",
        "dates": dates, "trous": sorted(trous), "photos": photos, "comptes": comptes,
    }, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    f = comptes["FRA"]
    print(f"{SORTIE.name} : {SORTIE.stat().st_size / 1024:.0f} Ko, {len(codes)} passeports, {len(dates)} dates, "
          f"{len(trous)} trous")
    print(f"France : {f[rang['2020-01-13']]} en janvier 2020, {f[rang['2020-11-19']]} en novembre 2020, {f[-1]} en février 2026")


if __name__ == "__main__":
    main()
