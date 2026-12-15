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

Výchozí hodnoty (vše se dá změnit v `src/config.ts` nebo ve hře v pokročilém nastavení).

| Zbraň | Kategorie | Chování | Poškození (max) | Poloměr | Munice |
|---|---|---|---|---|---|
| Bazuka | výbušniny | let po oblouku, výbuch při dopadu | 50 | 60 px | ∞ |
| Granát | výbušniny | odráží se, časovač 3 s (ve hře nastavitelný 1–5 s) | 50 | 60 px | ∞ |
| Kazetová mrkev | výbušniny | granát, který se po 3 s rozpadne na 5 mrkviček (vybuchnou při dopadu) | 35 + 5 × 20 | 45 / 32 px | 2 |
| Sršeň | výbušniny | naváděná střela, zatočí k místu kurzoru myši | 45 | 55 px | 2 |
| Lepkavá bomba | výbušniny | přilepí se na první povrch, vybuchne po 3 s | 45 | 55 px | 2 |
| Dynamit | výbušniny | položí se k nohám, vybuchne po 5 s | 75 | 85 px | 2 |
| Brokovnice | střelné | 2 přímé výstřely za tah, malý kráter, odhození | 25 za výstřel | malý | ∞ |
| Hrachovka | střelné | dávka 10 hrášků s rozptylem | 10 × 5 | malý | ∞ |
| Baseballová pálka | na blízko | úder zblízka, obrovské odhození | 30 | dosah 26 px | 2 |
| Mina | nástrahy | položí se, za 1,5 s se aktivuje, vybuchne, když se někdo přiblíží; zůstává mezi tahy, výbuch ji odpálí řetězově | 45 | 55 px | 3 |
| Mrkvový déšť | ze vzduchu | klik na cíl, z nebe spadne 5 mrkví | 5 × 30 | 45 px | 1 |

- Poškození výbuchu **klesá se vzdáleností** od středu.
- Výbuchy **odhazují** zajíčky (knockback).

### Nástroje

| Nástroj | Chování | Použití |
|---|---|---|
| Lano | houpání, šplhání, nové hození | 5 |
| Teleport | klik na volné místo, ukončí tah | 2 |
| Raketový batoh | let s palivem 4 s, chrání před pádem, tah nekončí | 2 |
| Padák | ve vzduchu zpomalí pád, dopad bez zranění | 3 |
| Vrták | vyvrtá tunel 140 px ve směru míření a protáhne zajíčka | 3 |

### Výběr zbraní

- Dole uprostřed je karta aktuální zbraně (ikona, název, nápověda, munice, u granátu časovač).
- Menu zbraní (pravé tlačítko nebo klik na kartu): zbraně rozdělené do kategorií, u každé
  info panel s popisem, poškozením, poloměrem, municí a způsobem použití.
- Klávesy 1–9 a 0 vyberou prvních 10 zbraní, Q / E přepínají na předchozí / další.

## 8. Ovládání

Všechny klávesy půjdou **přemapovat**.

| Akce | Ovládání |
|---|---|
| Chůze / míření | šipky |
| Skok | Enter |
| Salto vzad | Backspace |
| Síla a výstřel | držet / pustit mezerník |
| Výběr zbraně | 1–0, Q / E nebo menu na pravé tlačítko myši |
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
