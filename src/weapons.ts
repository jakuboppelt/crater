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

export interface WeaponDef {
  id: string;
  name: string;
  icon: string;
  hint: string;
  /** "charge" = hold/release Space, "press" = tap Space, "click" = click a target */
  input: "charge" | "press" | "click";
  crosshair: boolean;
  /** -1 = unlimited */
  ammo(cfg: Config): number;
  /** true = this weapon can be used repeatedly in one turn (shotgun, rope) */
  multiUse?: boolean;
  fire?(g: Game, power: number): FireOutcome;
  click?(g: Game, x: number, y: number): FireOutcome;
}

export const WEAPONS: WeaponDef[] = [
  {
    id: "bazooka",
    name: "Bazuka",
    icon: "🚀",
    hint: "Drž mezerník pro sílu, pusť pro výstřel. Vybuchne při dopadu.",
    input: "charge",
    crosshair: true,
    ammo: (c) => c.weapons.bazooka.ammo,
    fire(g, power) {
      const w = g.cfg.weapons.bazooka;
      g.spawnProjectile({
        kind: "rocket",
        speed: w.maxSpeed * Math.max(0.08, power),
        radius: w.projectileRadius,
        explodeOnImpact: true,
        fuse: -1,
        damage: w.damage,
        blastRadius: w.radius,
        bounciness: 0,
      });
      return "retreat";
    },
  },
  {
    id: "grenade",
    name: "Granát",
    icon: "💣",
    hint: "Odráží se a vybuchne po čase. F mění časovač (1–5 s).",
    input: "charge",
    crosshair: true,
    ammo: (c) => c.weapons.grenade.ammo,
    fire(g, power) {
      const w = g.cfg.weapons.grenade;
      g.spawnProjectile({
        kind: "grenade",
        speed: w.maxSpeed * Math.max(0.08, power),
        radius: w.projectileRadius,
        explodeOnImpact: false,
        fuse: g.fuse,
        damage: w.damage,
        blastRadius: w.radius,
        bounciness: w.bounciness,
      });
      return "retreat";
    },
  },
  {
    id: "shotgun",
    name: "Brokovnice",
    icon: "🔫",
    hint: "Dva přímé výstřely za tah. Stiskni mezerník.",
    input: "press",
    crosshair: true,
    multiUse: true,
    ammo: (c) => c.weapons.shotgun.ammo,
    fire(g) {
      const w = g.cfg.weapons.shotgun;
      g.hitscan(w.range, w.damage, w.radius, w.knockback);
      return g.shotsThisTurn + 1 >= w.shots ? "retreat" : "continue";
    },
  },
  {
    id: "rope",
    name: "Lano",
    icon: "🪢",
    hint: "Klikni, kam lano hodit. ←→ houpání, ↑↓ šplhání, Enter pustit.",
    input: "click",
    crosshair: false,
    multiUse: true,
    ammo: (c) => c.weapons.rope.ammo,
    click(g, x, y) {
      return g.throwRope(x, y) ? "continue" : "none";
    },
  },
  {
    id: "teleport",
    name: "Teleport",
    icon: "✨",
    hint: "Klikni na volné místo. Ukončí tah.",
    input: "click",
    crosshair: false,
    ammo: (c) => c.weapons.teleport.ammo,
    click(g, x, y) {
      return g.teleport(x, y) ? "endTurn" : "none";
    },
  },
];
