// HTML overlay: team health, timer, weapon bar, messages, weapon menu.

import type { Game } from "./game";
import { CATEGORIES, WEAPONS, WeaponDef } from "./weapons";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export class Hud {
  private teamsEl = $("hud-teams");
  private timerEl = $("hud-timer");
  private stateEl = $("hud-state");
  private weaponsEl = $("hud-weapons");
  private toastEl = $("hud-toast");
  private menuEl = $("weapon-menu");
  private seedEl = $("hud-seed");
  private toastTime = 0;

  constructor() {
    window.addEventListener("pointerdown", (e) => {
      if (e.button === 2) return; // right click toggles the menu itself
      if (!this.menuEl.contains(e.target as Node) && !this.weaponsEl.contains(e.target as Node)) this.menuEl.hidden = true;
    });
  }

  show(v: boolean) {
    $("hud").hidden = !v;
    if (!v) this.menuEl.hidden = true;
  }

  setSeed(seed: number) {
    this.seedEl.textContent = `mapa #${seed}`;
  }

  toast(msg: string, seconds: number) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add("on");
    this.toastTime = seconds;
  }

  tick(g: Game, dt: number) {
    if (this.toastTime > 0) {
      this.toastTime -= dt;
      if (this.toastTime <= 0) this.toastEl.classList.remove("on");
    }
    let t = 0;
    let label = "";
    if (g.state === "turn") {
      t = g.turnTimer;
      label = "";
    } else if (g.state === "retreat") {
      t = g.stateTimer;
      label = "Utíkej!";
    } else if (g.state === "settle") {
      label = "…";
    }
    this.timerEl.textContent = g.state === "turn" || g.state === "retreat" ? String(Math.ceil(t)) : "";
    this.timerEl.classList.toggle("hurry", g.state === "turn" && t <= 10);
    this.timerEl.style.borderColor = g.active ? g.active.team.css : "#fff";
    this.stateEl.textContent = label;
  }

  update(g: Game) {
    const maxHp = g.cfg.match.hp * g.cfg.match.bunniesPerTeam;
    this.teamsEl.innerHTML = g.teams
      .map((t) => {
        const hp = t.bunnies.reduce((s, b) => s + (b.alive ? Math.max(0, Math.round(b.shownHp)) : 0), 0);
        const active = g.activeTeam === t.index ? " active" : "";
        return `<div class="team${active}${hp <= 0 ? " dead" : ""}">
          <span class="name" style="color:${t.css}">${t.name}</span>
          <span class="bar"><span style="width:${(100 * hp) / maxHp}%;background:${t.css}"></span></span>
          <span class="hp">${hp}</span></div>`;
      })
      .join("");

    const w = g.weapon;
    const ammo = g.weaponAmmo(w);
    const fuse = w.id === "grenade" ? `<span class="cw-fuse">⏱ ${g.fuse} s (F)</span>` : "";
    this.weaponsEl.innerHTML = `
      <span class="cw-icon">${w.icon}</span>
      <span class="cw-main"><b>${w.name}</b><small>${w.hint}</small></span>
      <span class="cw-ammo">${ammo < 0 ? "∞" : "×" + ammo}</span>${fuse}
      <span class="cw-more">Všechny zbraně<br><small>pravé tlačítko · Q / E</small></span>`;
  }

  private game: Game | null = null;
  private pick: ((w: WeaponDef) => void) | null = null;

  bind(g: Game, pick: (w: WeaponDef) => void) {
    this.game = g;
    this.pick = pick;
    this.weaponsEl.onclick = () => {
      if (this.game && this.pick && this.game.state === "turn") this.openWeaponMenu(this.game, this.pick);
    };
  }

  get weaponMenuOpen() {
    return !this.menuEl.hidden;
  }

  closeWeaponMenu() {
    this.menuEl.hidden = true;
  }

  openWeaponMenu(g: Game, pick: (w: WeaponDef) => void) {
    const m = this.menuEl;
    const cfg = g.cfg;
    const keyOf = (w: WeaponDef) => {
      const i = WEAPONS.indexOf(w);
      return i < 10 ? String((i + 1) % 10) : "";
    };
    const sections = CATEGORIES.map((cat) => {
      const items = WEAPONS.filter((w) => w.category === cat.id);
      if (!items.length) return "";
      return `<div class="wm-cat"><h3>${cat.name}</h3><div class="wm-grid">${items
        .map((w) => {
          const ammo = g.weaponAmmo(w);
          const cls = ["wm-tile", g.weapon === w ? "sel" : "", ammo === 0 ? "empty" : ""].join(" ");
          return `<button class="${cls}" data-id="${w.id}" ${ammo === 0 ? "disabled" : ""}>
            <span class="key">${keyOf(w)}</span><span class="icon">${w.icon}</span>
            <span class="ammo">${ammo < 0 ? "∞" : ammo}</span></button>`;
        })
        .join("")}</div></div>`;
    }).join("");
    m.innerHTML = `<div class="wm-left">${sections}</div><div class="wm-info"></div>`;
    const info = m.querySelector(".wm-info") as HTMLElement;
    const showInfo = (w: WeaponDef) => {
      const ammo = g.weaponAmmo(w);
      const ctl = w.input === "charge" ? "drž a pusť mezerník" : w.input === "press" ? "mezerník" : "klik myší";
      const rows: [string, string][] = [
        ...w.stats(cfg),
        ["Munice", ammo < 0 ? "neomezeně" : `${ammo}`],
        ["Použití", ctl],
      ];
      info.innerHTML = `<div class="wi-head"><span class="icon">${w.icon}</span><b>${w.name}</b></div>
        <p>${w.info}</p>
        <table>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("")}</table>
        <p class="wi-hint">${w.hint}</p>`;
    };
    showInfo(g.weapon);
    m.querySelectorAll<HTMLButtonElement>(".wm-tile").forEach((btn) => {
      const w = WEAPONS.find((x) => x.id === btn.dataset.id)!;
      btn.onmouseenter = () => showInfo(w);
      btn.onclick = () => {
        pick(w);
        m.hidden = true;
      };
    });
    m.hidden = false;
  }
}
