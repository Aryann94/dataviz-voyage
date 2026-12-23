"""
build_photos.py
---------------
Photos de la page Pays : une par pays (data/photos_pays.csv) et celles des duels
(data/quiz_photos.csv, écrit par build_quiz_photos.py). Les images sont dans img/photos/.

Pourquoi des copies dans le dépôt : l'original est souvent très grand (jusqu'à 38 Mo), et la
version réduite de Wikimedia était trop petite pour un écran large. Chaque photo est donc
ramenée à 2560 et 1280 pixels de large, en AVIF.

Origine : Wikimedia Commons, surtout les images remarquables, choisies par un vote des
contributeurs. Unsplash, Pexels et Pixabay interdisent la récupération par script.

Contrôles bloquants (rien n'est écrit si l'un échoue) :
  - les 41 pays ont une photo, et aucune photo ne sert deux fois ;
  - chaque photo a une description d'une phrase, un lieu, un auteur et une licence libre ;
  - l'original fait au moins 2400 pixels de large, en format paysage ;
  - sa page ne porte aucun avertissement de droits ni demande de suppression.

Lancement depuis la racine (Pillow est nécessaire) :
    py scripts/build_photos.py            photos absentes seulement
    py scripts/build_photos.py --tout     toutes les photos
"""

import csv
import datetime
import io
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps

from build_pays_wikidata import CONTEXTE_SSL, html_vers_texte
from build_quiz_photos import USER_AGENT, appeler

RACINE = Path(__file__).resolve().parent.parent
DONNEES = RACINE / "data"
SORTIE = DONNEES / "photos_pays.csv"
IMAGES = RACINE / "img" / "photos"
LARGEURS = {2560: 58, 1280: 60}            # largeur : qualité AVIF
CARTE = (420, 560)                         # la roue du départ de la page Pays : une petite carte en hauteur par pays
RATIO_MIN, RATIO_MAX = 1.5, 2.0            # au-delà, les bords sont coupés : l'écran ne les montre jamais
LICENCES = re.compile(r"CC BY(-SA)? [1-4]\.0( [a-z]{2})?|CC0|Public domain", re.I)
COLONNES = ["iso3", "lieu", "description", "fichier", "auteur", "licence", "page", "image", "largeur", "hauteur",
            "cadrage", "date_verification"]

# iso3 : (fichier Commons, lieu affiché, ce qu'on voit sur la photo)
PAYS = {
    "FRA": ("La chapelle Notre-Dame-de-la-Garde et les falaises d'Etretat.jpg",
            "Étretat", "Une chapelle domine les falaises blanches et une baie bleue."),
    "ESP": ("1 toledo spain evening sunset 2014 DXR edit.jpg",
            "Tolède", "La vieille ville s'illumine sur sa colline, à la tombée du jour."),
    "ITA": ("Atrani (Costiera Amalfitana, 23-8-2011).jpg",
            "Atrani, côte amalfitaine", "Un village aux façades claires s'accroche à la falaise, au-dessus de la mer."),
    "PRT": ("Puente de Don Luis I, Oporto, Portugal, 2019-06-02, DD 29-31 HDR.jpg",
            "Porto", "Le pont Dom-Luís et les quais éclairés se reflètent dans le Douro, la nuit."),
    "GRC": ("1000 Three domes of Oia in Santorini Photo by Giles Laurent.jpg",
            "Oia, Santorin", "Trois coupoles bleues et des murs blancs au-dessus de la mer."),
    "GBR": ("Eilean Donan at Dusk.jpg",
            "Eilean Donan, Écosse", "Un château de pierre se reflète dans un loch au soleil couchant."),
    "ISL": ("Black Church and Mountains 2021-10-04.jpg",
            "Búðir", "Une petite église noire se dresse devant des montagnes sombres."),
    "HRV": ("Casco viejo de Dubrovnik, Croacia, 2014-04-14, DD 04.JPG",
            "Dubrovnik", "La vieille ville aux toits orange s'avance dans la mer, entourée de remparts."),
    "CHE": ("Matterhorn sunset 2016 (Unsplash).jpg",
            "Le Cervin", "Le sommet du Cervin se découpe dans un ciel rose."),
    "HUN": ("HUN-2015-Budapest-Hungarian Parliament (Budapest) 2015-02.jpg",
            "Budapest", "Le Parlement illuminé se reflète dans le Danube au crépuscule."),
    "JPN": ("Mount Fuji at sunset, March 2025.jpg",
            "Le mont Fuji", "Le sommet enneigé du mont Fuji au-dessus d'un lac, au coucher du soleil."),
    "KOR": ("Gyeonghoeru (Royal Banquet Hall) at Gyeongbokgung Palace, Seoul.jpg",
            "Palais Gyeongbokgung, Séoul", "Un grand pavillon de bois sur pilotis de pierre se reflète dans un bassin."),
    "CHN": ("1 tianzishan wulingyuan zhangjiajie 2012.jpg",
            "Wulingyuan", "Des piliers de roche couverts d'arbres sortent de la brume."),
    "THA": ("Temple of the Emerald Buddha.jpg",
            "Bangkok", "Un moine en orange marche devant les toits dorés d'un temple, qui se reflètent au sol."),
    "VNM": ("Incense in Vietnam.jpg",
            "Séchage de l'encens", "Une personne en chapeau conique au milieu de centaines de bottes d'encens rose vif."),
    "IDN": ("Batok, view from Bromo volcano, Java, Indonesia, 20220820 0539 9409.jpg",
            "Volcan Batok, Java", "Les flancs striés d'un volcan prennent la lumière du matin."),
    "IND": ("Aks The Reflection Taj Mahal.jpg",
            "Taj Mahal, Agra", "Le Taj Mahal et ses minarets se reflètent dans l'eau."),
    "NPL": ("Himalayas, Ama Dablam, Nepal.jpg",
            "Ama Dablam", "Un pic enneigé domine une vallée brune, sous les nuages."),
    "LKA": ("Sigiriya Fortress, Sri Lanka.jpg",
            "Sigiriya", "Un énorme rocher aux parois droites dépasse de la forêt."),
    "LAO": ("Kuang Si Falls and its emerald water pools in Luang Prabang province Laos.jpg",
            "Chutes de Kuang Si", "L'eau descend de bassin en bassin, entre des bords de calcaire et la forêt."),
    "TUR": ("Hot air balloon ride at sunrise in Cappadocia.JPG",
            "Cappadoce", "Des montgolfières flottent au-dessus de rochers pointus, tôt le matin."),
    "ARE": ("Desert Exploration.jpg",
            "Désert de sable", "Une silhouette en noir marche sur la crête d'une dune."),
    "JOR": ("The Monastery, Petra, Jordan8.jpg",
            "Le Monastère, Pétra", "Une façade à colonnes est taillée dans la falaise."),
    "MAR": ("Caravan in the desert.jpg",
            "Sahara", "Une caravane de dromadaires traverse de grandes dunes orange."),
    "EGY": ("Great Sphinx of Giza (أبو الهول).jpg",
            "Gizeh", "La tête du Sphinx devant une pyramide."),
    "ZAF": ("Cape Town (ZA), Table Mountain -- 2024 -- 3437.jpg",
            "Montagne de la Table, Le Cap", "Une nappe de nuages coule sur le sommet plat de la montagne."),
    "KEN": ("Kilimanjaro from Amboseli.jpg",
            "Amboseli", "La savane et ses acacias, avec le sommet enneigé du Kilimandjaro au fond."),
    "TZA": ("Sail Boat Sunset Stone Town Zanzibar Oct26 OM3 1123.jpg",
            "Stone Town, Zanzibar", "La voile d'un bateau se découpe sur un ciel orange."),
    "SEN": ("Fishing boat st louis senegal.JPG",
            "Saint-Louis", "Trois personnes se tiennent sur une grande pirogue peinte de couleurs vives."),
    "GHA": ("Canoes lying at dock @ Elmina castle.jpg",
            "Elmina", "Des pirogues de pêche sont amarrées près du fort."),
    "USA": ("Sunrise from Grand Canyon Village - 8349 (55121088440).jpg",
            "Grand Canyon", "Le lever du soleil éclaire les parois rouges du canyon."),
    "CAN": ("Peyto Lake-Banff NP-Canada.jpg",
            "Lac Peyto, Banff", "Un lac turquoise au pied d'une montagne, entouré de sapins."),
    "MEX": ("Chichen Itza 3.jpg",
            "Chichén Itzá", "Une pyramide de pierre à grands escaliers sous un ciel bleu."),
    "CRI": ("Arenal volcano (70785p).jpg",
            "Volcan Arenal", "Un volcan en cône parfait domine la forêt."),
    "COL": ("Santuario de Las Lajas, Ipiales, Colombia, 2015-07-21, DD 21-23 HDR.jpg",
            "Sanctuaire de Las Lajas", "Une église de pierre construite sur un pont, au-dessus d'une gorge."),
    "PER": ("Machu Picchu, Perú, 2015-07-30, DD 47.JPG",
            "Machu Picchu", "Des murs incas et des terrasses vertes au pied d'un pic."),
    "BRA": ("Cataratas do Iguaçu - Vista de cima alt.jpg",
            "Chutes d'Iguaçu", "L'eau dorée par le soleil tombe dans une grande gorge pleine d'embruns."),
    "ARG": ("Trekking at Perito Moreno Glacier.jpg",
            "Glacier Perito Moreno", "Un mur de glace bleue descend jusqu'au lac."),
    "CHL": ("Cuernos del Paine in Torres del Paine National Park.jpg",
            "Torres del Paine", "Des pics de granit rougis par la lumière, sous un ciel rose."),
    "AUS": ("Princetown (AU), Port Campbell National Park, Twelve Apostles -- 2019 -- 0969.jpg",
            "Les Douze Apôtres", "De grands rochers dorés se dressent dans les vagues, le long d'une falaise."),
    "NZL": ("Lake Tekapo 01.jpg",
            "Lac Tekapo", "Des lupins violets poussent au bord d'un lac bleu clair."),
}
# Où est le sujet, en % depuis la gauche : le téléphone ne montre qu'un tiers de la photo. 50 par défaut
CADRAGES = {"ARE": 80, "GBR": 66, "ISL": 68, "ITA": 28, "HRV": 65, "CHE": 38, "PRT": 70, "GRC": 72, "PER": 22,
            "THA": 58, "TUR": 58, "NPL": 52, "SEN": 60, "USA": 20, "EGY": 64, "CAN": 40, "FRA": 78}
# Nom écrit sur la page Commons au milieu d'un texte plus long
AUTEURS_AFFICHES = {
    "Hot air balloon ride at sunrise in Cappadocia.JPG": "Wolfgang Moroder",
    "Sail Boat Sunset Stone Town Zanzibar Oct26 OM3 1123.jpg": "Timothy A. Gonsalves",
    "Cataratas do Iguaçu - Vista de cima alt.jpg": "Mayra Villas Boas Francisco Zamulko",
}
# « NoFoP » : architecture protégée. « FoP-Hungary » dit l'inverse, la photo est permise
AVERTISSEMENTS = re.compile(r"(?i)nofop|no-fop|delete|deletion|copyvio|speedy|no permission|no source")


def telecharger(url):
    requete = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    for attente in (0, 20, 60):
        time.sleep(attente)
        try:
            with urllib.request.urlopen(requete, context=CONTEXTE_SSL, timeout=120) as reponse:
                return reponse.read()
        except OSError as erreur:
            derniere = erreur
    sys.exit(f"Téléchargement impossible : {url}\n{derniere}")


def convertir(contenu, nom):
    """Écrit les deux largeurs et rend la taille de la grande."""
    Image.MAX_IMAGE_PIXELS = None
    image = ImageOps.exif_transpose(Image.open(io.BytesIO(contenu))).convert("RGB")
    ratio = min(RATIO_MAX, max(RATIO_MIN, image.width / image.height))
    taille = None
    for largeur, qualite in LARGEURS.items():
        l = min(largeur, image.width)
        reduite = ImageOps.fit(image, (l, round(l / ratio)), Image.Resampling.LANCZOS)
        reduite.save(IMAGES / f"{nom}-{largeur}.avif", quality=qualite, speed=4)
        taille = taille or reduite.size
    return taille


def carte(iso3):
    """La petite carte d'un pays, découpée au même cadrage que sa grande photo"""
    with Image.open(IMAGES / f"{iso3}-2560.avif") as image:
        reduite = ImageOps.fit(image.convert("RGB"), CARTE, Image.Resampling.LANCZOS, centering=(CADRAGES.get(iso3, 50) / 100, 0.5))
    reduite.save(IMAGES / f"{iso3}-carte.avif", quality=58, speed=4)


def fiches(fichiers):
    """{fichier : page Commons}, par paquets de 20"""
    pages, renommes = {}, {}
    for i in range(0, len(fichiers), 20):
        r = appeler(action="query", prop="imageinfo|revisions|templates", iiprop="extmetadata|size|url", iiurlwidth=3840,
                    rvprop="ids", tllimit="max", titles="|".join(f"File:{f}" for f in fichiers[i:i + 20]))
        for n in r["query"].get("normalized", []):
            renommes[n["from"]] = n["to"]
        pages.update({p["title"]: p for p in r["query"]["pages"]})
        time.sleep(2)
    return {f: pages.get(renommes.get(f"File:{f}", f"File:{f}"), {"missing": True}) for f in fichiers}


def lire(chemin):
    if not chemin.exists():
        return []
    with chemin.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def main():
    if "--cartes" in sys.argv:                 # seulement les petites cartes, sans rien télécharger
        for iso3 in PAYS:
            carte(iso3)
        print(f"{len(PAYS)} cartes, {sum(f.stat().st_size for f in IMAGES.glob('*-carte.avif')) / 1e6:.1f} Mo")
        return
    tout = "--tout" in sys.argv
    IMAGES.mkdir(parents=True, exist_ok=True)
    attendus = {p["iso3"] for p in lire(DONNEES / "pays.csv")}
    erreurs = []
    if attendus != set(PAYS):
        erreurs.append(f"pays sans photo ou en trop : {sorted(attendus ^ set(PAYS))}")
    if len({f for f, _, _ in PAYS.values()}) != len(PAYS):
        erreurs.append("une photo sert deux fois")
    for iso3, (_, lieu, description) in PAYS.items():
        if not lieu or not description.endswith(".") or description.count(".") != 1:
            erreurs.append(f"{iso3} : il faut un lieu et une description d'une phrase")

    duels = lire(DONNEES / "quiz_photos.csv")
    infos = fiches([f for f, _, _ in PAYS.values()] + [d["fichier"] for d in duels])
    lignes, a_faire = [], []
    aujourd_hui = datetime.date.today().isoformat()
    for iso3, (fichier, lieu, description) in PAYS.items():
        page = infos[fichier]
        if page.get("missing"):
            erreurs.append(f"{iso3} : page introuvable ({fichier})")
            continue
        info = page["imageinfo"][0]
        meta = info["extmetadata"]
        auteur = AUTEURS_AFFICHES.get(fichier) or html_vers_texte(meta.get("Artist", {}).get("value", ""))
        licence = meta.get("LicenseShortName", {}).get("value", "")
        if not auteur or auteur.startswith("http") or len(auteur) > 60:
            erreurs.append(f"{iso3} : auteur à écrire à la main ({auteur[:80]!r}, {fichier})")
        if not LICENCES.fullmatch(licence):
            erreurs.append(f"{iso3} : licence refusée ({licence})")
        if info["width"] < 2400 or info["width"] < info["height"] * 1.2:
            erreurs.append(f"{iso3} : format inadapté ({info['width']}x{info['height']})")
        modeles = [m["title"] for m in page.get("templates", []) if AVERTISSEMENTS.search(m["title"])]
        if modeles:
            erreurs.append(f"{iso3} : avertissements {modeles}")
        titre_url = urllib.parse.quote(page["title"].replace(" ", "_"), safe=":,()")
        lignes.append({"iso3": iso3, "lieu": lieu, "description": description, "fichier": page["title"][len("File:"):],
                       "auteur": auteur, "licence": licence,
                       "page": f"https://commons.wikimedia.org/w/index.php?title={titre_url}&oldid={page['revisions'][0]['revid']}",
                       "image": iso3, "cadrage": CADRAGES.get(iso3, 50), "date_verification": aujourd_hui})
        a_faire.append((lignes[-1], info))
    for d in duels:
        a_faire.append((d, infos[d["fichier"]]["imageinfo"][0]))
    if erreurs:
        sys.exit("Contrôles échoués, rien n'a été écrit :\n  - " + "\n  - ".join(erreurs))

    for ligne, info in a_faire:
        nom, temoin = ligne["image"], IMAGES / f"{ligne['image']}.txt"
        source = info["thumburl"] if info["width"] > 3840 else info["url"]
        # Le témoin dit de quel fichier vient l'image : changer de photo dans PAYS suffit à la refaire
        if tout or not temoin.exists() or temoin.read_text(encoding="utf-8") != ligne["fichier"]:
            convertir(telecharger(source), nom)
            temoin.write_text(ligne["fichier"], encoding="utf-8")
            if nom in PAYS:
                carte(nom)
            print(f"  {nom} : {ligne['fichier'][:70]}", flush=True)
            time.sleep(1)
        with Image.open(IMAGES / f"{nom}-2560.avif") as image:
            ligne["largeur"], ligne["hauteur"] = image.size

    for chemin, colonnes, contenu in ((SORTIE, COLONNES, lignes), (DONNEES / "quiz_photos.csv", list(duels[0]) if duels else [], duels)):
        if contenu:
            with chemin.open("w", encoding="utf-8", newline="") as f:
                ecrivain = csv.DictWriter(f, fieldnames=colonnes)
                ecrivain.writeheader()
                ecrivain.writerows(contenu)
    poids = sum(f.stat().st_size for f in IMAGES.glob("*.avif")) / 1e6
    print(f"{len(lignes)} pays et {len(duels)} photos de duels, {poids:.1f} Mo dans {IMAGES.relative_to(RACINE)}")


if __name__ == "__main__":
    main()
