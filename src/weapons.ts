// Weapons and tools. Each entry is a self-contained definition; add a new one
// by appending to WEAPONS (and its numbers to config.ts -> weapons).

import type { Config } from "./config";
import type { Game } from "./game";

/**
 * What happens after using a weapon:
 *  - "none"     nothing happened (e.g. invalid target), no ammo used
 *  - "continue" turn goes on (e.g. first shotgun shot, rope)
 *  - "retreat"  shot done, bunny gets retreat time
 *  - "endTurn"  turn ends right away (e.g. teleport)
 */
export type FireOutcome = "none" | "continue" | "retreat" | "endTurn";

export type Category = "explosive" | "gun" | "melee" | "air" | "tool";

export const CATEGORIES: { id: Category; name: string }[] = [
  { id: "explosive", name: "Výbušniny" },
  { id: "gun", name: "Střelné" },
  { id: "melee", name: "Na blízko a nástrahy" },
  { id: "air", name: "Ze vzduchu" },
  { id: "tool", name: "Nástroje" },
];

export interface WeaponDef {
  id: string;
  name: string;
  icon: string;
  category: Category;
  /** short how-to shown when selected */
  hint: string;
  /** longer description for the weapon menu */
  info: string;
  /** "charge" = hold/release Space, "press" = tap Space, "click" = click a target */
  input: "charge" | "press" | "click";
  crosshair: boolean;
  /** -1 = unlimited */
  ammo(cfg: Config): number;
  /** stats shown in the weapon menu */
  stats(cfg: Config): [string, string][];
  /** true = can be used repeatedly in one turn (shotgun, rope, tools) */
  multiUse?: boolean;
  fire?(g: Game, power: number): FireOutcome;
  click?(g: Game, x: number, y: number): FireOutcome;
}

const dmg = (d: number, r: number): [string, string][] => [
  ["Poškození", `${d}`],
  ["Poloměr", `${r} px`],
];

export const WEAPONS: WeaponDef[] = [
  // ------------------------------------------------------------ explosives
  {
    id: "bazooka",
    name: "Bazuka",
    icon: "🚀",
    category: "explosive",
    hint: "Drž mezerník pro sílu, pusť pro výstřel.",
    info: "Raketa letí po oblouku a vybuchne při prvním dotyku.",
    input: "charge",
    crosshair: true,
    ammo: (c) => c.weapons.bazooka.ammo,
    stats: (c) => dmg(c.weapons.bazooka.damage, c.weapons.bazooka.radius),
    fire(g, power) {
      const w = g.cfg.weapons.bazooka;
      g.spawnProjectile({
        kind: "rocket",
        speed: w.maxSpeed * Math.max(0.08, power),
        radius: w.projectileRadius,
        explodeOnImpact: true,
        damage: w.damage,
        blastRadius: w.radius,
      });
      return "retreat";
    },
  },
  {
    id: "grenade",
    name: "Granát",
    icon: "💣",
    category: "explosive",
    hint: "Drž mezerník pro sílu. F mění časovač.",
    info: "Odráží se od terénu a vybuchne po nastaveném čase (klávesa F, 1–5 s).",
    input: "charge",
    crosshair: true,
    ammo: (c) => c.weapons.grenade.ammo,
    stats: (c) => [...dmg(c.weapons.grenade.damage, c.weapons.grenade.radius), ["Časovač", "1–5 s (F)"]],
    fire(g, power) {
      const w = g.cfg.weapons.grenade;
      g.spawnProjectile({
        kind: "grenade",
        speed: w.maxSpeed * Math.max(0.08, power),
        radius: w.projectileRadius,
        fuse: g.fuse,
        damage: w.damage,
        blastRadius: w.radius,
        bounciness: w.bounciness,
      });
      return "retreat";
    },
  },
  {
    id: "clusterCarrot",
    name: "Kazetová mrkev",
    icon: "🥕",
    category: "explosive",
    hint: "Drž mezerník pro sílu. Rozpadne se na menší mrkvičky.",
    info: "Jako granát, ale po výbuchu rozhodí několik malých mrkviček, které vybuchnou při dopadu.",
    input: "charge",
    crosshair: true,
    ammo: (c) => c.weapons.clusterCarrot.ammo,
    stats: (c) => {
      const w = c.weapons.clusterCarrot;
      return [...dmg(w.damage, w.radius), ["Mrkvičky", `${w.bomblets} × ${w.bombletDamage}`], ["Časovač", `${w.fuse} s`]];
    },
    fire(g, power) {
      const w = g.cfg.weapons.clusterCarrot;
      g.spawnProjectile({
        kind: "cluster",
        speed: w.maxSpeed * Math.max(0.08, power),
        radius: 6,
        fuse: w.fuse,
        damage: w.damage,
        blastRadius: w.radius,
        bounciness: 0.4,
        cluster: { count: w.bomblets, damage: w.bombletDamage, radius: w.bombletRadius, speed: w.bombletSpeed },
      });
      return "retreat";
    },
  },
  {
    id: "hornet",
    name: "Sršeň",
    icon: "🐝",
    category: "explosive",
    hint: "Namiř myší na cíl, pak drž a pusť mezerník.",
    info: "Naváděná střela. Po vystřelení zatočí k místu, kde byl kurzor myši, a vybuchne při dopadu.",
    input: "charge",
    crosshair: true,
    ammo: (c) => c.weapons.hornet.ammo,
    stats: (c) => [...dmg(c.weapons.hornet.damage, c.weapons.hornet.radius), ["Cíl", "kurzor myši"]],
    fire(g, power) {
      const w = g.cfg.weapons.hornet;
      const t = g.mouseWorld();
      g.spawnProjectile({
        kind: "hornet",
        speed: w.maxSpeed * Math.max(0.2, power),
        radius: 5,
        explodeOnImpact: true,
        damage: w.damage,
        blastRadius: w.radius,
        gravityScale: w.gravityScale,
        homing: { x: t.x, y: t.y, delay: w.steerDelay, turnRate: w.turnRate, speed: w.maxSpeed },
      });
      return "retreat";
    },
  },
  {
    id: "stickyBomb",
    name: "Lepkavá bomba",
    icon: "🍬",
    category: "explosive",
    hint: "Drž mezerník pro sílu. Přilepí se a vybuchne.",
    info: "Přilepí se na první povrch, kterého se dotkne, a po chvíli vybuchne. Ideální na srázy.",
    input: "charge",
    crosshair: true,
    ammo: (c) => c.weapons.stickyBomb.ammo,
    stats: (c) => [...dmg(c.weapons.stickyBomb.damage, c.weapons.stickyBomb.radius), ["Časovač", `${c.weapons.stickyBomb.fuse} s`]],
    fire(g, power) {
      const w = g.cfg.weapons.stickyBomb;
      g.spawnProjectile({
        kind: "sticky",
        speed: w.maxSpeed * Math.max(0.08, power),
        radius: 6,
        fuse: w.fuse,
        damage: w.damage,
        blastRadius: w.radius,
        sticky: true,
      });
      return "retreat";
    },
  },
  {
    id: "dynamite",
    name: "Dynamit",
    icon: "🧨",
    category: "explosive",
    hint: "Mezerník = položit k nohám. Pak rychle utíkej!",
    info: "Položíš ho k nohám a máš pár vteřin na útěk. Velký výbuch, velký kráter.",
    input: "press",
    crosshair: false,
    ammo: (c) => c.weapons.dynamite.ammo,
    stats: (c) => [...dmg(c.weapons.dynamite.damage, c.weapons.dynamite.radius), ["Časovač", `${c.weapons.dynamite.fuse} s`]],
    fire(g) {
      const w = g.cfg.weapons.dynamite;
      g.dropAtFeet({ kind: "dynamite", radius: 6, fuse: w.fuse, damage: w.damage, blastRadius: w.radius });
      return "retreat";
    },
  },
  // ------------------------------------------------------------ guns
  {
    id: "shotgun",
    name: "Brokovnice",
    icon: "🔫",
    category: "gun",
    hint: "Dva přímé výstřely za tah. Stiskni mezerník.",
    info: "Přímý výstřel bez gravitace. Za tah máš dvě rány, mezi nimi můžeš přemířit.",
    input: "press",
    crosshair: true,
    multiUse: true,
    ammo: (c) => c.weapons.shotgun.ammo,
    stats: (c) => [
      ["Poškození", `${c.weapons.shotgun.damage} × ${c.weapons.shotgun.shots}`],
      ["Dostřel", `${c.weapons.shotgun.range} px`],
    ],
    fire(g) {
      const w = g.cfg.weapons.shotgun;
      g.hitscan(w.range, w.damage, w.radius, w.knockback);
      return g.shotsThisTurn + 1 >= w.shots ? "retreat" : "continue";
    },
  },
  {
    id: "peaShooter",
    name: "Hrachovka",
    icon: "🫛",
    category: "gun",
    hint: "Stiskni mezerník. Vystřelí dávku hrášků.",
    info: "Rychlá dávka hrášků s lehkým rozptylem. Každý hrášek zraní jen trochu, ale dohromady to bolí.",
    input: "press",
    crosshair: true,
    ammo: (c) => c.weapons.peaShooter.ammo,
    stats: (c) => [
      ["Poškození", `${c.weapons.peaShooter.pellets} × ${c.weapons.peaShooter.damage}`],
      ["Dostřel", `${c.weapons.peaShooter.range} px`],
    ],
    fire(g) {
      const w = g.cfg.weapons.peaShooter;
      g.startBurst(w.pellets, w.interval, () =>
        g.hitscan(w.range, w.damage, w.radius, w.knockback, (Math.random() - 0.5) * 2 * w.spread),
      );
      return "retreat";
    },
  },
  // ------------------------------------------------------------ melee & traps
  {
    id: "bat",
    name: "Baseballová pálka",
    icon: "🏏",
    category: "melee",
    hint: "Postav se k soupeři, namiř a stiskni mezerník.",
    info: "Úder zblízka. Zraní málo, ale soupeře odpálí směrem, kam míříš. Skvělé na shození do vody.",
    input: "press",
    crosshair: true,
    ammo: (c) => c.weapons.bat.ammo,
    stats: (c) => [
      ["Poškození", `${c.weapons.bat.damage}`],
      ["Dosah", `${c.weapons.bat.reach} px`],
      ["Odhození", "obrovské"],
    ],
    fire(g) {
      const w = g.cfg.weapons.bat;
      g.melee(w.reach, w.damage, w.launchSpeed);
      return "retreat";
    },
  },
  {
    id: "mine",
    name: "Mina",
    icon: "💥",
    category: "melee",
    hint: "Mezerník = položit minu. Odpálí ji, kdo přijde blízko.",
    info: "Položíš ji k nohám. Po chvíli se aktivuje a vybuchne, když se k ní kdokoli přiblíží. Zůstává na mapě i v dalších tazích.",
    input: "press",
    crosshair: false,
    ammo: (c) => c.weapons.mine.ammo,
    stats: (c) => [...dmg(c.weapons.mine.damage, c.weapons.mine.radius), ["Aktivace", `${c.weapons.mine.armTime} s`]],
    fire(g) {
      const w = g.cfg.weapons.mine;
      g.dropAtFeet({
        kind: "mine",
        radius: 6,
        damage: w.damage,
        blastRadius: w.radius,
        mine: { armTime: w.armTime, triggerRadius: w.triggerRadius, fuse: w.fuse },
      });
      return "retreat";
    },
  },
  // ------------------------------------------------------------ air
  {
    id: "carrotRain",
    name: "Mrkvový déšť",
    icon: "🌧️",
    category: "air",
    hint: "Klikni na cíl. Z nebe spadne několik mrkví.",
    info: "Z oblohy spadne řada mrkví na místo, kam klikneš. Funguje i na schované soupeře.",
    input: "click",
    crosshair: false,
    ammo: (c) => c.weapons.carrotRain.ammo,
    stats: (c) => [
      ["Poškození", `${c.weapons.carrotRain.count} × ${c.weapons.carrotRain.damage}`],
      ["Poloměr", `${c.weapons.carrotRain.radius} px`],
    ],
    click(g, x) {
      g.carrotRain(x);
      return "retreat";
    },
  },
  // ------------------------------------------------------------ tools
  {
    id: "rope",
    name: "Lano",
    icon: "🪢",
    category: "tool",
    hint: "Klikni, kam lano hodit. ←→ houpání, ↑↓ šplhání, Enter pustit.",
    info: "Zachytí se o terén. Můžeš se houpat, šplhat a hodit ho znovu. Tah nekončí.",
    input: "click",
    crosshair: false,
    multiUse: true,
    ammo: (c) => c.weapons.rope.ammo,
    stats: (c) => [["Délka", `${c.weapons.rope.maxLength} px`]],
    click(g, x, y) {
      return g.throwRope(x, y) ? "continue" : "none";
    },
  },
  {
    id: "teleport",
    name: "Teleport",
    icon: "✨",
    category: "tool",
    hint: "Klikni na volné místo. Ukončí tah.",
    info: "Okamžitě tě přenese na volné místo, kam klikneš. Ukončí tah.",
    input: "click",
    crosshair: false,
    ammo: (c) => c.weapons.teleport.ammo,
    stats: () => [["Tah", "ukončí"]],
    click(g, x, y) {
      return g.teleport(x, y) ? "endTurn" : "none";
    },
  },
  {
    id: "jetpack",
    name: "Raketový batoh",
    icon: "🎒",
    category: "tool",
    hint: "Mezerník = zapnout. ↑ letí nahoru, ←→ do stran, Enter vypnout.",
    info: "Létací batoh s omezeným palivem. Během letu se nezraníš pádem. Tah nekončí.",
    input: "press",
    crosshair: false,
    multiUse: true,
    ammo: (c) => c.weapons.jetpack.ammo,
    stats: (c) => [["Palivo", `${c.weapons.jetpack.fuel} s`]],
    fire(g) {
      return g.startJetpack() ? "continue" : "none";
    },
  },
  {
    id: "parachute",
    name: "Padák",
    icon: "🪂",
    category: "tool",
    hint: "Mezerník ve vzduchu = otevřít padák.",
    info: "Ve vzduchu zpomalí pád, takže dopadneš bez zranění. ←→ řídíš směr.",
    input: "press",
    crosshair: false,
    multiUse: true,
    ammo: (c) => c.weapons.parachute.ammo,
    stats: (c) => [["Pád", `${c.weapons.parachute.fallSpeed} px/s`]],
    fire(g) {
      return g.openParachute() ? "continue" : "none";
    },
  },
  {
    id: "drill",
    name: "Vrták",
    icon: "🪛",
    category: "tool",
    hint: "Namiř a stiskni mezerník. Vyvrtá tunel.",
    info: "Vyvrtá tunel směrem, kam míříš, a protáhne tě jím. Nikoho nezraní. Tah nekončí.",
    input: "press",
    crosshair: true,
    multiUse: true,
    ammo: (c) => c.weapons.drill.ammo,
    stats: (c) => [["Délka tunelu", `${c.weapons.drill.length} px`]],
    fire(g) {
      g.drill();
      return "continue";
    },
  },
];
