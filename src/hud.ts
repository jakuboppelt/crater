// HTML overlay: team health, timer, weapon bar, messages, weapon menu.

import type { Game } from "./game";
import { WEAPONS, WeaponDef } from "./weapons";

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
      if (!this.menuEl.contains(e.target as Node)) this.menuEl.hidden = true;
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

    this.weaponsEl.innerHTML = WEAPONS.map((w, i) => {
      const ammo = g.weaponAmmo(w);
      const sel = g.weapon === w ? " sel" : "";
      const empty = ammo === 0 ? " empty" : "";
      const extra = w.id === "grenade" ? `<span class="fuse">${g.fuse}s</span>` : "";
      return `<div class="slot${sel}${empty}" title="${w.name} – ${w.hint}">
        <span class="key">${i + 1}</span><span class="icon">${w.icon}</span>
        <span class="ammo">${ammo < 0 ? "∞" : ammo}</span>${extra}</div>`;
    }).join("");
  }

  openWeaponMenu(x: number, y: number, g: Game, pick: (w: WeaponDef) => void) {
    const m = this.menuEl;
    m.innerHTML = "";
    for (const w of WEAPONS) {
      const ammo = g.weaponAmmo(w);
      const btn = document.createElement("button");
      btn.className = "wm-item" + (g.weapon === w ? " sel" : "");
      btn.disabled = ammo === 0;
      btn.innerHTML = `<span class="icon">${w.icon}</span><span>${w.name}</span><span class="ammo">${ammo < 0 ? "∞" : ammo}</span>`;
      btn.onclick = () => {
        pick(w);
        m.hidden = true;
      };
      m.appendChild(btn);
    }
    m.hidden = false;
    const r = m.getBoundingClientRect();
    m.style.left = Math.min(x, window.innerWidth - r.width - 8) + "px";
    m.style.top = Math.min(y, window.innerHeight - r.height - 8) + "px";
  }
}
