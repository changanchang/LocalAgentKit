# LocalAgentKit

[English](../../README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · **Français** · [Deutsch](README.de.md)

**Testez votre application d’IA sur votre ordinateur, sans compte ni clé de fournisseur.** LocalAgentKit expose une API texte compatible avec OpenAI. Envoyez d’abord un message à `demo:echo`. Si vous disposez ensuite d’un modèle local de confiance, vous pourrez garder la même URL et sélectionner l’identifiant de ce modèle.

> Version alpha `v0.6.0-alpha.1`. `demo:echo` renvoie votre texte pour tester la connexion ; il ne génère pas de réponse avec un modèle d’IA. Le tableau de bord est disponible en anglais et en chinois.

## Deux modes d’intégration

Les applications existantes peuvent utiliser la passerelle HTTP autonome. Si vous développez votre propre backend Node.js / TypeScript, vous pouvez importer le SDK et appeler `generate` ou `stream` dans le même processus, sans serveur LocalAgentKit séparé. Les deux modes partagent les politiques de modèles et les adaptateurs ; les comptes d’abonnement restent désactivés. Votre application doit authentifier et autoriser ses utilisateurs.

[Installation et exemples du SDK](../sdk.md)

Installez le paquet publié dans le répertoire de votre backend (sans installation globale) :

```sh
npm install --ignore-scripts https://github.com/changanchang/LocalAgentKit/releases/download/v0.6.0-alpha.1/localagentkit-0.6.0-alpha.1.tgz
```

```js
import { createLocalAgentKit } from "localagentkit";
const kit = await createLocalAgentKit();
try {
  const out = await kit.generate({ model: "demo:echo", messages: [{ role: "user", content: "Hello" }] });
  console.log(out.text); // [Demo: demo] Echo: Hello
} finally { await kit.close(); }
```

## Premier essai

Prérequis : Git et Node.js 22.18 ou version ultérieure. Aucune compilation ni installation de dépendances avec `npm install` n’est nécessaire pour démarrer.

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

1. Laissez le terminal ouvert. Ouvrez le [tableau de bord local](http://127.0.0.1:8318/), puis collez la **clé d’administration locale** affichée dans le terminal. Dans l’interface en anglais, cliquez sur **Connect & discover**.
2. Sélectionnez `demo:echo` et envoyez `Bonjour`. Le résultat attendu est `[Demo: demo] Echo: Bonjour`. Cet essai ne consomme aucun crédit.
3. Dans **Application keys**, sélectionnez `demo:echo` et créez une clé d’application. Copiez-la lorsqu’elle s’affiche. Elle n’autorise que ce modèle et devient inutilisable à son expiration, après révocation ou au redémarrage du service.

<details>
<summary>Voir le tableau de bord avec des données simulées</summary>

![Voir le tableau de bord avec des données simulées](../images/dashboard-preview.png)

</details>

## Connecter votre application

| Champ dans l’application | Valeur |
| --- | --- |
| URL de base de l’API OpenAI | `http://127.0.0.1:8318/v1` |
| Clé API | La **clé d’application** de l’étape 3, et non la clé d’administration |
| Modèle | `demo:echo` |

Pour essayer avec `curl`, ouvrez un second terminal Bash ou zsh. Lorsque `read` attend votre saisie, collez la clé d’application et appuyez sur Entrée : la clé ne s’affiche pas.

```sh
read -rs LAK_KEY
printf '\n'
printf 'Authorization: Bearer %s\n' "$LAK_KEY" | curl -fsS -H @- \
  -H 'Content-Type: application/json' \
  -d '{"model":"demo:echo","messages":[{"role":"user","content":"Bonjour"}]}' \
  http://127.0.0.1:8318/v1/chat/completions
unset LAK_KEY
```

Dans la réponse JSON, `choices[0].message.content` doit contenir `[Demo: demo] Echo: Bonjour`. Si vous obtenez `401` après avoir redémarré le service, créez une nouvelle clé. Pour arrêter le serveur, appuyez sur `Ctrl+C` dans le premier terminal.

## Ce que permet cette version

- **Détection :** LocalAgentKit recherche dans `PATH` les commandes de 23 fournisseurs potentiels sans les exécuter. La présence d’une commande ne prouve ni l’authentification, ni le crédit disponible, ni les droits d’utilisation. Il ne s’agit pas de 23 intégrations actives.
- **Inférence locale facultative :** [Ollama](../usage.md) nécessite la désactivation du cloud. [llama.cpp](../evidence-llamacpp.md) et [MLX-LM server v2 (expérimental)](../evidence-mlx.md) nécessitent un seul modèle et la confirmation de la configuration locale par l’opérateur. Les trois adaptateurs ont été testés avec des serveurs simulés, pas avec des modèles réels sur matériel. Aucun modèle n’est téléchargé automatiquement.
- **API :** Chat Completions et Responses sans état prennent en charge le texte et le streaming. Les outils, images, embeddings et sorties structurées ne sont pas pris en charge. Les appels via les comptes et abonnements WorkBuddy, Codex et autres restent désactivés, sans bascule automatique vers un service payant.

Le serveur n’écoute que sur `127.0.0.1`. N’exposez pas ce port à Internet et ne partagez pas la clé d’administration. [Sécurité](../../SECURITY.md) · [État des fournisseurs](../provider-matrix.md) · [Prochaines étapes](../roadmap.md) · [Contribuer](../../CONTRIBUTING.md) · [Guide d’utilisation](../usage.md) · [Licence Apache-2.0](../../LICENSE)
