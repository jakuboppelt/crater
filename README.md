# Kráter 🐰💥

Tahová 2D dělostřelecká hra v prohlížeči. Roztomilí zajíčci s čelenkou v barvě týmu
se střídají na náhodně vygenerovaném ostrově a ničí terén. Vyhrává poslední tým, který přežije.
Hraje se na jednom počítači (hot-seat).

**Stav: první hratelný prototyp.**

▶ **Hrát v prohlížeči:** https://jakuboppelt.github.io/crater/

## Spuštění

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # statická verze do dist/
```

Po každém pushi do výchozí větve se hra sama sestaví a nasadí na GitHub Pages
(`.github/workflows/pages.yml`).

## Co umí prototyp

- Náhodný ostrov nad vodou ze seedu (seed je vidět vpravo dole, dá se zadat v nastavení).
- Zničitelný terén: mřížka hustoty po chuncích + marching squares (hladké okraje), WebGL vykreslování (PixiJS), plynulý zoom a posun.
- Fyzika Rapier: každý chunk má vlastní polyline collider, po výbuchu se přestaví jen zasažené chunky.
- Tahy: týmy se střídají, zajíčci v týmu rotují, 90 s na tah, 3 s na útěk po výstřelu,
  pád s poškozením ukončí tah, voda / mimo mapu = smrt, volitelná náhlá smrt (stoupající voda).
- 11 zbraní: bazuka, granát (časovač 1–5 s klávesou F), kazetová mrkev, sršeň (naváděná), lepkavá bomba,
  dynamit, brokovnice (2 rány), hrachovka, baseballová pálka, mina, mrkvový déšť.
- 5 nástrojů: lano, teleport, raketový batoh, padák, vrták.
- Menu zbraní po kategoriích s info panelem (poškození, poloměr, munice, ovládání).
  Poškození slábne se vzdáleností od výbuchu, výbuch odhazuje.

## Ovládání

| Klávesa | Akce |
| --- | --- |
| ← → | chůze / houpání na laně |
| ↑ ↓ | míření / šplhání po laně / let s batohem |
| Enter | skok (pustí lano) |
| Backspace | salto dozadu |
| Mezerník | drž = síla, pusť = výstřel |
| 1–0, Q / E nebo pravé tlačítko | výběr zbraně (menu s info) |
| F | časovač granátu |
| Klik | cíl lana / teleportu |
| Kolečko / tažení | zoom / posun kamery |
| C | kamera zpět na zajíčka |
| Esc | menu |

## Nastavení

Všechny herní hodnoty jsou v [`src/config.ts`](src/config.ts). Ve hře je jde měnit
v menu (základní pole + „Pokročilé nastavení (JSON)“ se všemi hodnotami včetně kláves).
Nastavení se ukládá do prohlížeče.

## Struktura

- `src/config.ts` – všechny herní hodnoty
- `src/terrain.ts` – generování ostrova, ničení, marching squares
- `src/game.ts` – fyzika, tahy, kamera, výbuchy
- `src/weapons.ts` – zbraně a nástroje (nová zbraň = nová položka v seznamu)
- `src/art.ts` – zástupná vektorová grafika (zajíčci, projektily)
- `src/hud.ts`, `src/input.ts`, `src/main.ts` – UI, vstup, menu
