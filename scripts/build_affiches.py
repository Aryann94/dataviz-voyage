"""
build_affiches.py
-----------------
Les images de la page Pays, dessinées comme des affiches de voyage. Chaque photo de img/photos/
devient une douzaine d'aplats de couleur aux bords arrondis, avec un trait d'encre sur les contours.

Entrée : les photos de build_photos.py (img/photos/<nom>-2560.avif).
Sortie :
  - img/photos/<nom>-affiche.avif, 480 x 640 pour un pays (la roue du départ), 1600 x 1067 pour une
    photo de duel ;
  - img/photos/<pays>-affiche-large.avif, 1600 de large, la photo entière : au résultat, elle
    apparaît sous la souris, à la place de la photo.

Pour chaque photo :
  1. filtre de Kuwahara : la texture disparaît, les bords restent nets ;
  2. k-moyennes dans l'espace OKLab : la photo est ramenée à une douzaine de couleurs ;
  3. chaque couleur vote autour d'elle : les petites taches s'en vont, les bords s'arrondissent ;
  4. la couleur la plus sombre va vers l'encre du site, la plus claire vers son crème ;
  5. un trait d'encre se pose du côté sombre des contours, sans les points isolés.

Le calcul se fait en petit, puis les votes sont agrandis avant de choisir la couleur : le bord d'un
aplat reste lisse. Aucun tirage au hasard ne change d'un lancement à l'autre.

Lancement depuis la racine (numpy et Pillow sont nécessaires), environ trois minutes :
    py scripts/build_affiches.py            toutes les affiches
    py scripts/build_affiches.py GHA USA    seulement celles-là
"""

import csv
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageOps

RACINE = Path(__file__).resolve().parent.parent
IMAGES = RACINE / "img" / "photos"
TAILLES = {"pays": ((420, 560), (480, 640)), "duel": ((960, 640), (1600, 1067)), "large": ((960, None), (1600, None))}     # taille du calcul, taille écrite. None : la hauteur suit la photo
COULEURS = 12
QUALITE = 66
# Quatre cartes montrent un morceau de leur photo : entière, elle a trop de détails pour une si petite image.
# cadre : centre (x, y) et hauteur du morceau, en parts de la photo. rayon : la taille du pinceau. lisse : celle des aplats. mini : le plus petit trait gardé
REGLAGES = {
    "GHA": {"cadre": (.455, .58, .62)},                                                    # la pirogue du milieu
    "HRV": {"cadre": (.33, .56, .66)},                                                     # la tour du port
    "ESP": {"cadre": (.70, .40, .36), "rayon": 6, "lisse": 1.9, "mini": 140},              # l'Alcázar
    "ZAF": {"cadre": (.72, .37, .70), "rayon": 6, "lisse": 1.9, "mini": 140},              # le nuage sur la montagne, sans le lampadaire
}

LUM = np.array([0.299, 0.587, 0.114])
M1 = np.array([[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566], [.0883024619, .2817188376, .6299787005]])
M2 = np.array([[.2104542553, .7936177850, -.0040720468], [1.9779984951, -2.4285922050, .4505937099], [.0259040371, .7827717662, -.8086757660]])


def oklab(c):
    lineaire = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    return np.cbrt(lineaire @ M1.T) @ M2.T


def rvb(o):
    lineaire = np.clip(((o @ np.linalg.inv(M2).T) ** 3) @ np.linalg.inv(M1).T, 0, 1)
    return np.where(lineaire <= .0031308, lineaire * 12.92, 1.055 * lineaire ** (1 / 2.4) - .055)


ENCRE, CREME = oklab(np.array([13, 13, 51]) / 255), oklab(np.array([255, 244, 222]) / 255)


def image(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))


def flou(a, s):
    return np.asarray(image(a).filter(ImageFilter.GaussianBlur(s)), np.float32) / 255


def agrandir(a, taille):
    return np.asarray(image(a).resize(taille, Image.Resampling.BICUBIC), np.float32) / 255


def kuwahara(a, r, secteurs=8, durete=8.):
    """Chaque point prend la couleur du secteur le plus uni autour de lui (Papari, 2007)"""
    y, x = np.mgrid[-r:r + 1, -r:r + 1]
    angle, d = np.arctan2(y, x), np.hypot(x, y)
    grand = np.pad(a, ((r, r), (r, r), (0, 0)), "reflect")
    clarte = grand @ LUM
    f = np.fft.rfft2(np.concatenate([grand, (clarte * clarte)[..., None]], 2).transpose(2, 0, 1))
    somme = poids = 0
    for i in range(secteurs):
        c = (angle - 2 * np.pi * i / secteurs + np.pi) % (2 * np.pi) - np.pi
        k = np.exp(-(c * secteurs / 5.2) ** 2 * 2) * np.exp(-(d / (r * .62)) ** 2) * (d <= r + .3)
        k[r, r] = 1
        noyau = np.zeros(clarte.shape)
        noyau[:2 * r + 1, :2 * r + 1] = k / k.sum()
        m = np.fft.irfft2(f * np.conj(np.fft.rfft2(np.roll(noyau, (-r, -r), (0, 1)))), s=clarte.shape)[:, r:-r, r:-r]
        moyenne = m[:3].transpose(1, 2, 0)
        w = 1 / (1 + (255 * np.sqrt(np.maximum(m[3] - (moyenne @ LUM) ** 2, 0))) ** durete)
        somme, poids = somme + moyenne * w[..., None], poids + w
    return np.clip(somme / (poids[..., None] + 1e-12), 0, 1)


def groupes(x, k, g):
    """k-moyennes, avec des départs bien écartés"""
    c = [x[g.integers(len(x))]]
    for _ in range(k - 1):
        d = np.min([((x - q) ** 2).sum(1) for q in c], 0)
        c.append(x[g.choice(len(x), p=d / d.sum())])
    c = np.array(c)
    for _ in range(18):
        n = ((x[:, None] - c[None]) ** 2).sum(2).argmin(1)
        c = np.array([x[n == i].mean(0) if (n == i).any() else c[i] for i in range(k)])
    return c


def sans_miettes(masque, mini):
    """Garde les taches d'au moins mini points. Une tache = des suites de points qui se touchent d'une ligne à l'autre"""
    suites, parent, avant = [], [], []
    def tete(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for y, ligne in enumerate(masque):
        bords = np.flatnonzero(np.diff(np.concatenate([[0], ligne.astype(np.int8), [0]])))
        ici = []
        for a, b in zip(bords[::2], bords[1::2]):
            i = len(suites)
            suites.append((y, a, b))
            parent.append(i)
            ici.append(i)
            for j in avant:
                if suites[j][1] <= b and suites[j][2] >= a:
                    parent[tete(j)] = tete(i)
        avant = ici
    aires = {}
    for i, (_, a, b) in enumerate(suites):
        aires[tete(i)] = aires.get(tete(i), 0) + b - a
    propre = np.zeros(masque.shape)
    for i, (y, a, b) in enumerate(suites):
        if aires[tete(i)] >= mini:
            propre[y, a:b] = 1
    return propre


def affiche(photo, taille, rayon=5, lisse=1.7, couleurs=COULEURS, trait=.045, mini=70):
    a = np.asarray(photo.convert("RGB"), float) / 255
    bas, haut = np.percentile(a @ LUM, [1, 99])
    a = np.clip((a - bas) / (haut - bas + 1e-6), 0, 1)
    o = oklab(kuwahara(a, rayon))
    poids, g = np.array([1., 2., 2.]), np.random.default_rng(3)
    x = (o * poids).reshape(-1, 3)
    c = groupes(x[g.integers(len(x), size=9000)], couleurs, g)
    n = np.concatenate([((m[:, None] - c[None]) ** 2).sum(2).argmin(1) for m in np.array_split(x, 16)]).reshape(o.shape[:2])
    for s in (lisse * 2.6, lisse * 1.6, lisse):
        votes = [flou(n == i, s) for i in range(couleurs)]
        n = np.argmax(votes, 0)
    teintes = np.array([o[n == i].mean(0) if (n == i).any() else c[i] / poids for i in range(couleurs)])

    # Les couleurs : plus claires que la photo, comme sur du papier. Les ternes montent, les vives restent sages
    clair = (teintes[:, 0] - teintes[:, 0].min()) / (np.ptp(teintes[:, 0]) + 1e-6)
    vif = np.hypot(teintes[:, 1], teintes[:, 2])
    teintes[:, 0] = .17 + .80 * clair ** .74
    teintes[:, 1:] *= (np.minimum(vif * 1.6, .07 + vif * .92) / (vif + 1e-6))[:, None]
    teintes += (ENCRE - teintes) * (np.clip(1 - clair / .24, 0, 1) * .85)[:, None]
    teintes += (CREME - teintes) * (np.clip((clair - .8) / .2, 0, 1) * .85 * np.clip(1.25 - vif / .05, 0, 1))[:, None]

    grand = (photo.width * 2, photo.height * 2)
    p = np.stack([agrandir(v, grand) for v in votes], 2) ** 14
    dessin = (p / (p.sum(2, keepdims=True) + 1e-30)) @ teintes

    clarte = np.clip(o[..., 0], 0, 1)
    encre = sans_miettes(flou(flou(clarte, 2.9) - flou(clarte, 1.15) > trait, .9) > .5, mini)
    encre = np.clip((agrandir(flou(encre, .9), grand) - .47) * 5 + .5, 0, 1)[..., None]
    dessin += (ENCRE - dessin) * encre
    return image(rvb(dessin)).resize(taille, Image.Resampling.LANCZOS)


def une(travail):
    nom, genre, centre = travail
    calcul, taille = TAILLES[genre]
    with Image.open(IMAGES / f"{nom}-2560.avif") as i:
        calcul, taille = ((l, h or round(l * i.height / i.width)) for l, h in (calcul, taille))
        photo, reglages = i.convert("RGB"), dict(REGLAGES.get(nom, {})) if genre == "pays" else {}
        if cadre := reglages.pop("cadre", None):
            x, y, haut = cadre[0] * i.width, cadre[1] * i.height, cadre[2] * i.height / 2
            large = haut * calcul[0] / calcul[1]
            photo = photo.crop([round(v) for v in (x - large, y - haut, x + large, y + haut)])
        photo = ImageOps.fit(photo, calcul, Image.Resampling.LANCZOS, centering=(centre, .5))
    sortie = IMAGES / f"{nom}-affiche{'-large' if genre == 'large' else ''}.avif"
    affiche(photo, taille, **reglages).save(sortie, quality=QUALITE, speed=4)
    return sortie.stat().st_size


def lire(nom):
    with (RACINE / "data" / nom).open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def main():
    debut = time.time()
    pays = lire("photos_pays.csv")
    travaux = [(p["iso3"], "pays", float(p["cadrage"] or 50) / 100) for p in pays] + [(p["iso3"], "large", .5) for p in pays]
    travaux += [(p["image"], "duel", .5) for p in lire("quiz_photos.csv")]
    if voulus := set(sys.argv[1:]):
        if inconnus := voulus - {t[0] for t in travaux}:
            sys.exit(f"Photo inconnue : {', '.join(sorted(inconnus))}")
        travaux = [t for t in travaux if t[0] in voulus]
    if manquantes := [t[0] for t in travaux if not (IMAGES / f"{t[0]}-2560.avif").exists()]:
        sys.exit(f"Photo absente, lancer build_photos.py : {', '.join(manquantes)}")
    with ProcessPoolExecutor(6) as ouvriers:
        poids = list(ouvriers.map(une, sorted(travaux, key=lambda t: t[1] == "pays")))      # les plus longues d'abord
    print(f"{len(poids)} affiches, {sum(poids) / 1e6:.1f} Mo, en {time.time() - debut:.0f} s")


if __name__ == "__main__":
    main()
