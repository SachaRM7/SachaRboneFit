#!/bin/sh
# Reconstruit le mannequin depuis la racine du dépôt :
#   MANNEQUIN_TRAVAIL=/chemin/de/travail sh src/scripts/mannequin/construire.sh
# Il faut : python3 avec numpy, scipy et pillow ; Baku (https://github.com/anomalyco/baku), le
# Blender sans écran qui cuit les textures ; et dans $MANNEQUIN_TRAVAIL/assets, les fichiers MHR
# de Meta : pip install mhr && mhr-download-assets --lod 0 --dest $MANNEQUIN_TRAVAIL (puis --lod 1).
set -e
: "${MANNEQUIN_TRAVAIL:?dossier de travail}"
ici=$(cd "$(dirname "$0")" && pwd)
T=$MANNEQUIN_TRAVAIL
export PYTHONPATH="$ici" PYTHONDONTWRITEBYTECODE=1
py=${PYTHON:-python3}
$py "$ici/ajuster.py"
$py "$ici/corps.py"
scene() { ba --session "$1" script.run --path "$ici/$2" --root "$T" --params "$3" > "$T/$1.log"; }
(scene mannequin-relief cuire.js "{\"root\":\"$T\",\"taille\":2048}" && ba --session mannequin-relief image.save --image normale --path "$T/normale.png" --raw true) &
relief=$!
(scene mannequin-ombre cuire.js "{\"root\":\"$T\",\"ao\":32}" && ba --session mannequin-ombre image.save --image ao --path "$T/ao.png" --raw true) &
ombre=$!
scene mannequin-grille grille.js "{\"root\":\"$T\"}"
$py "$ici/zones.py"
wait "$relief"
wait "$ombre"
for s in relief ombre grille; do ba --session "mannequin-$s" session.shutdown > /dev/null; done
$py "$ici/exporter.py"
