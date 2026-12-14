# Kráter — herní design dokument

> Pracovní název: **Kráter** (finální jméno zatím není rozhodnuté).
> Stav: živý dokument, shrnuje vše, na čem jsme se dohodli k 14. 12. 2026.

## 1. Koncept

- Originální 2D tahová dělostřelecká hra (artillery) s ničitelným terénem, běžící ve webovém prohlížeči na desktopu.
- Inspirovaná žánrem, ale s vlastním jménem, postavami a grafikou. Nejde o kopii žádné existující hry.
- Týmy postaviček se střídají v tazích, střílí po sobě a ničí terén. Vyhrává poslední přeživší tým.

## 2. Platforma a režim hry

- Desktopové prohlížeče (mobil zatím ne).
- v1: **hot-seat** – všichni hráči na jednom PC, střídají se u klávesnice a myši.

## 3. Postavy a vizuální styl

- Malí roztomilí kreslení **zajíčci s čelenkou ve stylu Ramba**.
- Týmy se rozlišují **barvou čelenky**.
- Styl: kreslený (cartoon), spíš dětský a roztomilý.

## 4. Terén a technologie

- **Terén:** dělená mřížka (chunks) + **marching squares** → hladké okraje terénu.
- **Vykreslování:** WebGL, plynulý zoom (pro uživatele důležité).
- **Fyzika:** **Rapier**. Každý chunk má vlastní řetězový kolizní tvar (chain collider); po výbuchu se přestaví jen zasažené chunky.
- Zvažované alternativy:
  - bitmapová maska (jednoduchá, ale hranaté okraje a horší fyzika),
  - vektorové polygony (přesné, ale složité booleovské operace),
  - **Planck.js** jako záložní fyzikální engine.

## 5. Mapy

- v1: **pouze náhodně generované mapy** – ostrov nad vodou, generovaný ze **seedu** (stejný seed = stejná mapa).
- Později: tematické mapy (motivy), nahrání vlastního obrázku jako mapy.

## 6. Průběh tahu a pravidla

| Pravidlo | Výchozí hodnota |
|---|---|
| Pořadí | týmy se střídají, zajíčci v rámci týmu se rotují |
| Délka tahu | 90 s |
| Čas na ústup po výstřelu | 3 s |
| Životy zajíčka | 100 HP |
| Vítr | v1 není (přijde později) |

- Pád do vody nebo mimo mapu = smrt.
- Poškození pádem ukončí tah.
- Vyhrává poslední tým, kterému zůstal živý zajíček.
- Volitelně **sudden death**: po určité době stoupá voda.

## 7. Zbraně a nástroje

Zbraně i nástroje stojí na **rozšiřitelném objektovém modelu**, aby šly snadno přidávat další.

### Zbraně

| Zbraň | Chování | Poškození (max) | Poloměr | Munice |
|---|---|---|---|---|
| Bazuka | let po oblouku, výbuch při dopadu | 50 | 60 px | ∞ |
| Granát | odráží se, časovač 3 s (ve hře nastavitelný 1–5 s) | 50 | 60 px | ∞ |
| Brokovnice | 2 přímé výstřely za tah, malý kráter, odhození | 25 za výstřel | malý | ∞ |

- Poškození výbuchu **klesá se vzdáleností** od středu.
- Výbuchy **odhazují** zajíčky (knockback).

### Nástroje

| Nástroj | Chování | Použití |
|---|---|---|
| Lano | houpání, šplhání, nové hození | 5 |
| Teleport | klik na volné místo, ukončí tah | 2 |

## 8. Ovládání

Všechny klávesy půjdou **přemapovat**.

| Akce | Ovládání |
|---|---|
| Chůze / míření | šipky |
| Skok | Enter |
| Salto vzad | Backspace |
| Síla a výstřel | držet / pustit mezerník |
| Výběr zbraně | 1–5 nebo menu na pravé tlačítko myši |
| Cíl teleportu / lana | klik myší |
| Zoom | kolečko myši |
| Posun kamery | tažení myší |
| Přepnutí zajíčka | Tab (volitelné nastavení) |

## 9. Pravidlo konfigurovatelnosti

**Každá herní hodnota musí jít snadno změnit** v konfiguraci nebo v nastavení: délka tahu, HP, poškození, poloměry, munice, časovače, velikost týmů, vítr atd. Žádná „magická čísla“ natvrdo v kódu.

## 10. Otevřené otázky (na později)

- Finální název hry
- Menu a UI
- Zvuky a hudba
- Nastavení týmů (počet, jména, barvy)
- Vítr
- Tematické mapy a vlastní mapy z obrázku
