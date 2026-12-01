<p align="right">🇫🇷 Français · <b>🇬🇧 <a href="README.md">Read in English</a></b></p>

<h1 align="center">Carte poêle à granulés Invicta</h1>

<p align="center">
  Une carte Lovelace pour Home Assistant qui montre votre poêle à granulés Invicta avec sa flamme en direct, ses
  valeurs et ses commandes, aux couleurs de votre thème.
</p>

<p align="center">
  <a href="#-installation"><img src="https://img.shields.io/badge/Marketplace-tableau_de_bord-41BDF5.svg?style=for-the-badge" alt="Marketplace, tableau de bord"></a>
  <img src="https://img.shields.io/badge/Home%20Assistant-2026.11%2B-18BCF2.svg?style=for-the-badge&logo=homeassistant&logoColor=white" alt="Home Assistant 2026.11+">
  <a href="https://github.com/docteurzoidberg/ha-lovelace-invicta/releases/latest"><img src="https://img.shields.io/github/v/release/docteurzoidberg/ha-lovelace-invicta.svg?style=for-the-badge" alt="Dernière version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/docteurzoidberg/ha-lovelace-invicta.svg?style=for-the-badge" alt="Licence"></a>
</p>

<p align="center">
  <a href="https://my.home-assistant.io/redirect/hacs_repository/?owner=docteurzoidberg&repository=ha-lovelace-invicta&category=plugin"><img src="https://my.home-assistant.io/badges/hacs_repository.svg" alt="Ouvrir dans le Marketplace"></a>
</p>

<p align="center">
  <img src="docs/images/fr/card-2.1.png" alt="La carte d'un poêle en chauffe" width="460">
</p>

Elle lit les entités de l'[intégration Invicta WiNET](https://github.com/docteurzoidberg/ha-invicta/blob/master/README.fr.md),
qui dialogue avec le module Wi-Fi WiNET Control du poêle.

> [!NOTE]
> Conçue pour l'Invicta Fontica 8 (module WiNET Control, firmware 0.42), le seul poêle sur lequel elle a été essayée.

## ✨ Fonctions

- 🔥 **Le poêle, vivant** : un dessin du Fontica 8 en rouge, noir ou gris, avec une flamme animée derrière la vitre
  et un halo qui suivent l'état du poêle. Les changements sont progressifs ; l'animation s'arrête quand la carte est
  hors de l'écran, retirée, ou quand rien ne brûle.
- 🎨 **Suit votre thème** : clair, sombre ou personnalisé. La carte n'utilise que les variables de thème de Home
  Assistant (textes, fond des cartes, séparateurs, couleurs de chauffe et d'erreur) et les icônes de Home Assistant.
- 🌡️ **Valeurs** : état, alarmes actives, température de la pièce, consigne, puissance, ventilation. « Poêle
  indisponible » quand le module ne répond pas.
- 🎛️ **Commandes** :
  - consigne de 5 à 40 °C par pas de 0,5 °C, puissance de 2 à 5, ventilation de 50 à 100 % par pas de 5 %, avec des
    boutons − et +. Comme l'interface web du module, la valeur est écrite 1,25 s après le dernier clic : une rafale
    de clics ne donne qu'une écriture. La valeur choisie reste en évidence jusqu'à ce que le poêle la confirme.
  - marche/arrêt, après confirmation. Le bouton attend pendant le nettoyage final : le poêle s'éteint, et un nouvel
    ordre marche/arrêt pourrait le rallumer.
  - en alarme, le bouton devient **Effacer l'alarme** (après confirmation) : le poêle fait son nettoyage final, puis
    s'éteint. Il ne peut pas être rallumé avant.
  - une commande qui échoue est signalée dans la carte.
- 🧩 **Éditeur visuel** : le poêle se choisit dans une liste, aucune entité à saisir ; la carte les trouve seule.
- 📐 **Tous les tableaux de bord** : pleine largeur ou demi-section dans les tableaux en sections, un bloc par ligne
  dans les colonnes étroites.
- 🌍 Anglais et français, selon la langue de Home Assistant.

## 📸 Tous les états du poêle

![La carte dans chaque état : éteint, allumage, chauffe, nettoyage final, veille, alarme](docs/images/fr/states.png)

| État | Carte | Flamme |
|---|---|---|
| Éteint | neutre, bouton **Allumer** | aucune |
| Attente de flamme | orange, halo | aucune : les granulés ne sont pas encore allumés |
| Allumage | orange, halo | petite flamme qui grandit |
| Chauffe | orange, halo | grande flamme, plus haute avec la puissance (déjà bien visible aux plus faibles puissances) |
| Nettoyage du brasier | orange, halo | flamme basse |
| Nettoyage final | orange, halo ; **Éteindre** attend | aucune : le ventilateur ne fait que souffler le brasier |
| Veille | neutre | braises |
| Alarme, mémoire d'alarme | rouge, halo, alarmes actives, bouton **Effacer l'alarme** | aucune : le poêle ne brûle plus |
| Inconnu ou module injoignable | « Poêle indisponible » | vitre éteinte |

| Trois couleurs | Éditeur visuel |
|:---:|:---:|
| <img src="docs/images/fr/colours-2.1.png" alt="La carte en rouge, noir et gris" width="420"> | <img src="docs/images/fr/editor-2.1.png" alt="L'éditeur visuel" width="420"> |

## 📦 Installation

Il faut Home Assistant 2026.11 ou plus récent, avec l'[intégration Invicta WiNET](https://github.com/docteurzoidberg/ha-invicta/blob/master/README.fr.md)
configurée.

### Marketplace (recommandé)

Le Marketplace est intégré à Home Assistant depuis la version 2026.11 (il remplace HACS) et s'ouvre depuis
**Paramètres**.

1. Cliquez sur le bouton **Open your Home Assistant instance** ci-dessus : il ouvre le Marketplace et propose
   d'ajouter le dépôt. Ou, dans le Marketplace, ajoutez `https://github.com/docteurzoidberg/ha-lovelace-invicta` avec
   le bouton de lien en haut (type : tableau de bord).
2. Installez **Invicta Fontica Card**. Le Marketplace ajoute lui-même la ressource du tableau de bord.
3. Rechargez la page du navigateur (ou relancez l'application).

<details>
<summary>Installation manuelle</summary>

1. Téléchargez `invicta-fontica-card.js` depuis la [dernière version](https://github.com/docteurzoidberg/ha-lovelace-invicta/releases/latest).
2. Copiez-le dans `/config/www/invicta/invicta-fontica-card.js` sur Home Assistant (par exemple par le partage Samba
   ou l'application File editor).
3. Ajoutez la ressource : **Paramètres → Tableaux de bord → ⋮ → Ressources → Ajouter une ressource**, URL
   `/local/invicta/invicta-fontica-card.js`, type **Module JavaScript**. Après une mise à jour, changez l'URL (par
   exemple `/local/invicta/invicta-fontica-card.js?v=2`) pour que les navigateurs chargent le nouveau fichier.

</details>

## ⚙️ Utilisation

Modifiez un tableau de bord, **Ajouter une carte**, et choisissez **Invicta pellet stove** parmi les cartes de la
communauté. Avec un seul poêle Invicta dans Home Assistant, il n'y a rien à régler. La même carte en YAML :

```yaml
type: custom:invicta-fontica-card
```

### Options

| Option | Par défaut | Description |
|---|---|---|
| `device_id` | le seul poêle Invicta | Appareil du poêle. Nécessaire seulement avec plusieurs poêles Invicta. |
| `name` | nom de l'appareil | Titre de la carte. Tant que le module garde son nom par défaut « NO NAME », le titre est le modèle du poêle, par exemple « Invicta Fontica 8 ». |
| `color` | `red` | Couleur du poêle : `red` (rouge), `black` (noir) ou `grey` (gris). |
| `flame_resolution` | `2` | Détail de la flamme, de `1` à `4` (grille de 10 × 16 pixels multipliée par ce facteur). Plus de détail demande un peu plus de processeur. |
| `read_only` | `false` | `true` n'affiche que les valeurs, sans aucune commande (par exemple sur une tablette murale). |
| `entities` | trouvées à partir de l'appareil | Remplace une entité trouvée automatiquement, par rôle : `thermostat`, `power_switch`, `clear_alarm`, `power`, `fan`, `status`, `alarms`, `offline`. |

<details>
<summary>Exemple avec toutes les options</summary>

```yaml
type: custom:invicta-fontica-card
device_id: 20e52b7d5b9cd0543d6371c3172e515a
name: Salon
color: grey
flame_resolution: 3
read_only: false
entities:
  fan: fan.poele_salon_ventilation
```

</details>

Les entités sont reconnues par l'identifiant unique que leur donne l'intégration : renommer une entité ou changer son
identifiant d'entité ne casse pas la carte.

<details>
<summary>Variable de thème</summary>

Le texte du bouton orange **Allumer** est sombre, lisible sur la couleur de chauffe de tous les thèmes. Un thème peut
le changer avec `invicta-on-heat-color`.

</details>

## 🧪 Développement

<details>
<summary>Compilation, tests et versions</summary>

La carte est écrite en TypeScript avec [Lit](https://lit.dev) et compilée avec Rollup. Node 22 ou plus récent ; les
paquets sont gérés avec Yarn 1, lancé par `npx` (aucune installation globale) :

```bash
npx --yes yarn@1 install --frozen-lockfile
npx --yes yarn@1 build    # lint, types, tests unitaires, puis dist/invicta-fontica-card.js
npx --yes yarn@1 start    # recompile à chaque changement et sert dist/ sur le port 5000
```

Avec `start` lancé, ajoutez `http://<machine de développement>:5000/invicta-fontica-card.js` comme ressource d'un
tableau de bord pour essayer la carte sur une instance de Home Assistant : elle est recompilée à chaque changement
(rechargez la page).

Les tests unitaires utilisent [Vitest](https://vitest.dev) avec happy-dom (`npx --yes yarn@1 test`). Les commandes
s'essaient de préférence contre le faux module WiNET de l'intégration (`tests/fake_winet.py` dans
[ha-invicta](https://github.com/docteurzoidberg/ha-invicta)) plutôt que contre un vrai poêle.

Publier une version GitHub y joint la carte compilée (`.github/workflows/release.yml`) ; c'est ce fichier que le
Marketplace installe. Le workflow de compilation lance aussi la validation du Marketplace (HACS).

</details>

## 🙏 Remerciements

Commencée en 2022 à partir de la [boilerplate card](https://github.com/custom-cards/boilerplate-card) de la
communauté des cartes personnalisées de Home Assistant ; la compilation, la carte et l'éditeur ont depuis été
réécrits. La flamme est dessinée par un algorithme de bruit sur une petite grille de pixels.

## 📄 Licence

[MIT](LICENSE)
