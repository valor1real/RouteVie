## Couche Traitement

## 🧠 Orchestration Temps Réel — Node-RED (`RouteVie - Pro V5`)

Le composant **Node-RED** agit comme le cerveau décisionnel temps réel du système **RouteVie**. Déployé sur le poste d'orchestration (PC2), il assure le pont entre les ambulances connectées, les contrôleurs de feux tricolores (ESP32) et l'API Backend REST.

---

### 🔄 Architecture & Flux de Données

1. **Chargement de la topologie (`GET /api/feux-tricolores`) :**
   * Exécuté au démarrage puis toutes les **5 minutes** pour récupérer la liste des feux, carrefours, orientations (`sens`) et zones géospatiales (`zone_700m`, `zone_300m`).
   * Indexation en mémoire globale (`global.feux_zones`, `global.carrefours_feux`) pour garantir un traitement ultra-rapide sans latence réseau.
2. **Réception & Sécurité Entrante (`routevie/ambulances/+/telemetry`) :**
   * Déchiffrement **AES-128-CBC**, vérification d'intégrité **HMAC-SHA256** et contrôle anti-rejeu par numéro de séquence (`seq`).
   * Normalisation des coordonnées GPS, calcul de distance (**Haversine**), estimation de la vitesse (`km/h`) et du vecteur de déplacement $(\Delta\text{lat}, \Delta\text{lon})$.
3. **Détection Géospatiale & Filtrage Directionnel :**
   * Détection sur double périmètre : **Zone 700 m** (anticipation) et **Zone 300 m** (approche critique).
   * Validation du sens de circulation (`sensCompatible`) croisant $(\Delta\text{lat}, \Delta\text{lon})$ avec l'orientation du feu (`NORD`, `SUD`, `EST`, `OUEST`) afin d'éviter les faux déclenchements sur les voies adjacentes.
4. **Arbitrage Multi-Ambulances par Carrefour :**
   * Lorsqu'un carrefour est sollicité simultanément par plusieurs véhicules, un tri déterministe sélectionne l'ambulance gagnante selon 4 critères hiérarchiques :
     1. **Urgence** (`CRITIQUE` > `NORMALE`)
     2. **Distance au feu** (plus proche prioritaire)
     3. **Vitesse** (plus rapide prioritaire)
     4. **Ancienneté** (première entrée en zone)
   * Émission d'un ordre unique par changement d'état sur `routevie/feux/{id_feu}/commande` (chiffré AES-128-CBC + HMAC + `seq`) : `PRIORITE_VERT` pour le feu ciblé, `BLOQUER_ROUGE` pour les feux conflictuels, et `RETOUR_NORMAL` dès la sortie de zone.
5. **Gestion des Missions & Résilience :**
   * Synchronisation du cycle de vie via `POST /api/mission` (`DEMARRER`, `EN_COURS`, `FIN`).
   * Enregistrement unique des passages dans l'historique via `POST /api/mission/historique` à la sortie de zone (sans doublon).
   * **Watchdog (1 s) :** libération automatique du carrefour et retour à l'état normal si une ambulance ne transmet plus pendant `EXPIRATION_MS` (`15 s`).

---

### ⚙️ Prérequis & Configuration (`settings.js`)

Avant de démarrer Node-RED, activez l'authentification de l'éditeur et exposez le module Node.js `crypto` dans `settings.js` :

```javascript
module.exports = {
    adminAuth: {
        type: "credentials",
        users: [{
            username: "admin",
            password: "<HASH_BCRYPT>",
            permissions: "*"
        }]
    },
    functionGlobalContext: {
        crypto: require("crypto")
    }
};
```

---

### 🔐 Variables d'Environnement du Flux

Configurer les variables suivantes dans les propriétés de l'onglet **`RouteVie - Pro V5`** :

| Variable | Exemple / Valeur par défaut | Description |
| :--- | :--- | :--- |
| `BACKEND_URL` | `http://100.95.121.62:3000` | URL de base de l'API Backend REST |
| `NODE_RED_API_KEY` | `<CLE_API_IOT>` | Clé transmise via l'en-tête `x-routevie-iot-key` |
| `AES_KEY` | `RouteVieAES128!!` | Clé symétrique AES-128 (16 octets exacts) |
| `HMAC_SECRET` | `RouteVie_HMAC_2026` | Secret partagé pour la signature HMAC-SHA256 |
| `ALLOW_PLAIN_TEST` | `false` | `false` en production (`true` autorise le JSON non chiffré en test local) |
| `EXPIRATION_MS` | `15000` | Délai d'inactivité (ms) avant expiration d'une demande par le watchdog |
| `DISTANCE_SUIVI_M` | `900` | Distance maximale (m) de maintien du suivi entre les zones |
| `COMMANDE_NORMAL` | `RETOUR_NORMAL` | Libellé de la commande de retour au cycle normal des feux |

---

### 🚀 Installation & Utilisation

1. Importer le fichier `flows.json` dans l'éditeur Node-RED (`Menu` $\rightarrow$ `Import`).
2. Renseigner les paramètres du nœud broker MQTT (`100.70.204.63:8883` avec TLS) et les variables d'environnement de l'onglet.
3. Cliquer sur **Deploy** : la topologie est chargée automatiquement et le watchdog 1 s démarre.
4. **Outils de maintenance intégrés au flux :**
   * **Forcer NORMAL sur tous les feux :** réinitialise les priorités actives et renvoie `RETOUR_NORMAL` à chaque feu.
   * **Reset des suivis / Reset seq :** remet à zéro les compteurs anti-rejeu (`seq_amb_*`) après le redémarrage d'un boîtier ESP32.