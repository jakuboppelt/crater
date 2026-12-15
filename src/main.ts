import RAPIER from "@dimforge/rapier2d-compat";
import { Application } from "pixi.js";
import { Config, DEFAULT_CONFIG, loadConfig, mergeConfig, resetConfig, saveConfig } from "./config";
import { Game } from "./game";
import { Hud } from "./hud";
import { Input } from "./input";
import { WEAPONS } from "./weapons";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function boot() {
  await RAPIER.init();
  const app = new Application();
  await app.init({ resizeTo: window, backgroundAlpha: 0, antialias: true, autoDensity: true, resolution: window.devicePixelRatio || 1 });
  $("game").appendChild(app.canvas);

  let cfg = loadConfig();
  const input = new Input(cfg.keys, app.canvas);
  const hud = new Hud();
  let game: Game | null = null;

  const form = $<HTMLFormElement>("settings");
  const adv = $<HTMLTextAreaElement>("advanced");
  const advErr = $("adv-error");
  const menu = $("menu");
  const resumeBtn = $("resume");

  // simple fields map onto cfg.match / cfg.map
  const fields: [string, "match" | "map"][] = [
    ["teams", "match"],
    ["bunniesPerTeam", "match"],
    ["hp", "match"],
    ["turnTime", "match"],
    ["retreatTime", "match"],
    ["seed", "map"],
    ["suddenDeath", "match"],
    ["suddenDeathAfterTurns", "match"],
    ["tabSwitchBunny", "match"],
  ];

  const fillForm = () => {
    for (const [name, sec] of fields) {
      const el = form.elements.namedItem(name) as HTMLInputElement;
      const v = (cfg[sec] as Record<string, unknown>)[name];
      if (el.type === "checkbox") el.checked = Boolean(v);
      else el.value = String(v);
    }
    adv.value = JSON.stringify(cfg, null, 2);
    advErr.textContent = "";
  };

  const readForm = (): Config | null => {
    let next: Config;
    try {
      next = mergeConfig(JSON.parse(adv.value));
    } catch (e) {
      advErr.textContent = "Chyba v JSON: " + (e as Error).message;
      return null;
    }
    for (const [name, sec] of fields) {
      const el = form.elements.namedItem(name) as HTMLInputElement;
      const target = next[sec] as Record<string, unknown>;
      target[name] = el.type === "checkbox" ? el.checked : Number(el.value);
    }
    next.match.teams = Math.max(2, Math.min(4, Math.round(next.match.teams)));
    next.match.bunniesPerTeam = Math.max(1, Math.min(8, Math.round(next.match.bunniesPerTeam)));
    return next;
  };

  // form fields and the JSON stay in sync
  form.addEventListener("change", (e) => {
    if (e.target === adv) {
      try {
        cfg = mergeConfig(JSON.parse(adv.value));
        fillForm();
      } catch (err) {
        advErr.textContent = "Chyba v JSON: " + (err as Error).message;
      }
      return;
    }
    const next = readForm();
    if (next) {
      cfg = next;
      adv.value = JSON.stringify(cfg, null, 2);
    }
  });

  $("reset").addEventListener("click", () => {
    resetConfig();
    cfg = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    fillForm();
  });

  const showMenu = (inGame: boolean) => {
    fillForm();
    menu.hidden = false;
    resumeBtn.hidden = !inGame;
    input.enabled = false;
    if (game) game.paused = true;
  };
  const hideMenu = () => {
    menu.hidden = true;
    input.enabled = true;
    if (game) game.paused = false;
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const next = readForm();
    if (!next) return;
    cfg = next;
    saveConfig(cfg);
    input.setKeys(cfg.keys);
    game?.destroy();
    hud.show(true);
    game = new Game(app, cfg, input, hud, () => {
      setTimeout(() => {
        $("start").textContent = "Nová hra";
        showMenu(false);
      }, 3500);
    });
    hideMenu();
  });
  resumeBtn.addEventListener("click", hideMenu);
  $("hud-menu-btn").addEventListener("click", () => showMenu(!!game && game.state !== "gameover"));
  window.addEventListener("keydown", (e) => {
    if (e.code !== "Escape") return;
    if (hud.weaponMenuOpen) {
      hud.closeWeaponMenu();
      return;
    }
    if (menu.hidden) showMenu(!!game && game.state !== "gameover");
    else if (game && game.state !== "gameover") hideMenu();
  });

  $("loading").hidden = true;
  showMenu(false);
  // debug handle for testing in the console
  (window as unknown as { crater: () => Game | null }).crater = () => game;
  (window as unknown as { craterWeapons: typeof WEAPONS }).craterWeapons = WEAPONS;
}

boot();
