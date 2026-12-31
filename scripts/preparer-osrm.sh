#!/usr/bin/env sh
# Prépare le graphe de routage du Cameroun pour OSRM (profil voiture, algorithme MLD).
#   sh scripts/preparer-osrm.sh          puis :  docker compose --profile routage up -d
# Télécharge l'extrait OpenStreetMap de Geofabrik (licence ODbL) ; à relancer pour le mettre à jour.
set -eu

cd "$(dirname "$0")/.."
IMAGE="ghcr.io/project-osrm/osrm-backend:v5.27.1"
DOSSIER="infra/osrm"
SOURCE="https://download.geofabrik.de/africa/cameroon-latest.osm.pbf"

mkdir -p "$DOSSIER"
curl -fL --retry 3 -o "$DOSSIER/cameroon.osm.pbf.partiel" "$SOURCE"
mv "$DOSSIER/cameroon.osm.pbf.partiel" "$DOSSIER/cameroon.osm.pbf"

# MSYS_NO_PATHCONV : Git Bash (Windows) ne doit pas convertir les chemins du conteneur.
osrm() { MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W 2>/dev/null || pwd)/$DOSSIER:/data" "$IMAGE" "$@"; }
osrm osrm-extract -p /opt/car.lua /data/cameroon.osm.pbf
osrm osrm-partition /data/cameroon.osrm
osrm osrm-customize /data/cameroon.osrm
