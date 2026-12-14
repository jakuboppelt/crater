// The match: world, physics, turns, weapons, camera.

import RAPIER from "@dimforge/rapier2d-compat";
import { Application, Container, Graphics, Mesh, MeshGeometry, Text, Texture } from "pixi.js";
import {
  drawBatHeld,
  drawCarrot,
  drawDynamite,
  drawFlame,
  drawHornet,
  drawJetpack,
  drawMine,
  drawParachute,
  drawStickyBomb,
  drawBazookaHeld,
  drawBunny,
  drawCloud,
  drawGravestone,
  drawGrenade,
  drawGrenadeHeld,
  drawRocket,
  drawShotgunHeld,
  makeDirtTexture,
} from "./art";
import type { Config } from "./config";
import { Hud } from "./hud";
import { Input } from "./input";
import { mulberry32 } from "./rng";
import { TerrainField } from "./terrain";
import { FireOutcome, WEAPONS, WeaponDef } from "./weapons";

// collision groups
const G_TERRAIN = 0x0001;
const G_BUNNY = 0x0002;
const G_PROJ = 0x0004;
const groups = (member: number, filter: number) => (member << 16) | filter;

type TurnState = "turn" | "retreat" | "settle" | "gameover";

export interface Team {
  index: number;
  name: string;
  color: number;
  css: string;
  bunnies: Bunny[];
  next: number;
  ammo: Record<string, number>;
}

export interface Bunny {
  name: string;
  team: Team;
  hp: number;
  shownHp: number;
  alive: boolean;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  facing: 1 | -1;
  aim: number; // degrees, -90 (down) .. 90 (up)
  grounded: boolean;
  noGroundTimer: number;
  knockTimer: number;
  prevVx: number;
  prevVy: number;
  view: Container;
  art: Container;
  label: Text;
}

interface Projectile {
  kind: ProjectileKind;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  view: Container;
  explodeOnImpact: boolean;
  /** seconds until explosion, <= 0 = no timer running */
  fuse: number;
  damage: number;
  blastRadius: number;
  timerText?: Text;
  dead: boolean;
  spin: boolean;
  age: number;
  sticky: boolean;
  stuck: boolean;
  cluster?: SpawnOpts["cluster"];
  homing?: SpawnOpts["homing"];
  mine?: SpawnOpts["mine"] & { armed: boolean };
  /** stays on the map between turns (mines) */
  persistent: boolean;
}

interface Fx {
  update(dt: number): boolean; // false = remove
  view: Container;
}

export type ProjectileKind =
  | "rocket"
  | "grenade"
  | "cluster"
  | "bomblet"
  | "hornet"
  | "sticky"
  | "dynamite"
  | "mine"
  | "carrot";

export interface SpawnOpts {
  kind: ProjectileKind;
  /** launch speed along the aim (ignored when `at` is given) */
  speed?: number;
  radius: number;
  explodeOnImpact?: boolean;
  /** seconds, omit for no timer */
  fuse?: number;
  damage: number;
  blastRadius: number;
  bounciness?: number;
  sticky?: boolean;
  gravityScale?: number;
  hitsBunnies?: boolean;
  /** camera follows it (default true) */
  follow?: boolean;
  /** explicit spawn position + velocity instead of the active bunny's aim */
  at?: { x: number; y: number; vx: number; vy: number };
  cluster?: { count: number; damage: number; radius: number; speed: number };
  homing?: { x: number; y: number; delay: number; turnRate: number; speed: number };
  mine?: { armTime: number; triggerRadius: number; fuse: number };
}

const NAMES = [
  "Hopsa", "Ňufík", "Bobek", "Pírko", "Čenda", "Mrkev", "Fousek", "Ťapka",
  "Kulička", "Jahůdka", "Bimbo", "Pecka", "Šmudla", "Žužu", "Brumla", "Klubko",
  "Lupín", "Drobek", "Rambo", "Puntík", "Kapka", "Zrzek", "Vločka", "Sušenka",
  "Bublina", "Kokos", "Oříšek", "Pupík", "Chlupáč", "Fazolka", "Medvídek", "Knoflík",
];

export class Game {
  readonly world: RAPIER.World;
  readonly terrain: TerrainField;
  readonly ppm: number;
  readonly teams: Team[] = [];
  readonly bunnies: Bunny[] = [];
  private projectiles: Projectile[] = [];
  private fx: Fx[] = [];
  private eventQueue = new RAPIER.EventQueue(true);
  private terrainBody: RAPIER.RigidBody;
  private chunkColliders: (RAPIER.Collider | null)[] = [];
  private chunkMeshes: Mesh<MeshGeometry>[] = [];
  private chunkLines: Graphics[] = [];
  private colliderToProjectile = new Map<number, Projectile>();

  // scene
  private root = new Container();
  private sky = new Container();
  private worldLayer = new Container();
  private terrainLayer = new Container();
  private decoLayer = new Container();
  private bunnyLayer = new Container();
  private projLayer = new Container();
  private fxLayer = new Container();
  private water = new Graphics();
  private overlay = new Graphics();
  private heldWeapon = new Container();
  private dirt: Texture;

  // turn
  state: TurnState = "turn";
  active!: Bunny;
  activeTeam = -1;
  turnTimer = 0;
  stateTimer = 0;
  turnNumber = 0;
  shotsThisTurn = 0;
  weaponLocked = false;
  actedThisTurn = false;
  weapon: WeaponDef = WEAPONS[0];
  fuse: number;
  charging = false;
  power = 0;
  waterLevel: number;
  private rope: { x: number; y: number; len: number } | null = null;
  private jet: { fuel: number; thrusting: boolean } | null = null;
  private chute = false;
  private bursts: { left: number; interval: number; timer: number; fn: () => void }[] = [];
  private swing: { t: number } | null = null;
  private tracer: { x1: number; y1: number; x2: number; y2: number; t: number } | null = null;

  // camera
  private cam = { x: 0, y: 0, zoom: 1 };
  private camTarget = { x: 0, y: 0, zoom: 1 };
  private freeCam = false;
  private followProjectile: Projectile | null = null;

  private accumulator = 0;
  private time = 0;
  private destroyed = false;
  paused = false;

  constructor(
    readonly app: Application,
    readonly cfg: Config,
    readonly input: Input,
    readonly hud: Hud,
    private onGameOver: (winner: Team | null) => void,
  ) {
    this.ppm = cfg.physics.pixelsPerMeter;
    this.fuse = cfg.weapons.grenade.fuseDefault;
    this.waterLevel = cfg.map.waterLevel;
    const seed = cfg.map.seed || Math.floor(Math.random() * 1e9);
    this.hud.setSeed(seed);
    const rng = mulberry32(seed);

    this.world = new RAPIER.World({ x: 0, y: cfg.physics.gravity / this.ppm });
    this.terrainBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());

    this.terrain = new TerrainField(cfg.map);
    this.terrain.generate(cfg.map, rng);

    this.dirt = makeDirtTexture();
    this.buildScene(rng);

    const nChunks = this.terrain.chunksX * this.terrain.chunksY;
    for (let i = 0; i < nChunks; i++) {
      this.chunkColliders.push(null);
      const mesh = new Mesh({
        geometry: new MeshGeometry({ positions: new Float32Array(6), uvs: new Float32Array(6), indices: new Uint32Array(3) }),
        texture: this.dirt,
      });
      const lines = new Graphics();
      this.chunkMeshes.push(mesh);
      this.chunkLines.push(lines);
      this.terrainLayer.addChild(mesh);
    }
    for (const l of this.chunkLines) this.terrainLayer.addChild(l);
    for (let i = 0; i < nChunks; i++) this.rebuildChunk(i);

    this.spawnTeams(rng);
    this.hud.bind(this, (w) => this.selectWeapon(w));

    this.cam.zoom = this.camTarget.zoom = cfg.camera.startZoom;
    this.nextTurn();
    this.cam.x = this.camTarget.x;
    this.cam.y = this.camTarget.y;

    app.ticker.add(this.tick);
  }

  destroy() {
    this.destroyed = true;
    this.app.ticker.remove(this.tick);
    this.app.stage.removeChild(this.root);
    this.root.destroy({ children: true });
    this.world.free();
  }

  // ---------------------------------------------------------------- setup

  private buildScene(rng: () => number) {
    this.app.stage.addChild(this.root);
    this.root.addChild(this.sky, this.worldLayer);
    for (let i = 0; i < 14; i++) {
      const c = drawCloud(0.6 + rng() * 0.9);
      c.position.set(rng() * this.terrain.width * 1.2 - 300, rng() * 500 - 150);
      c.alpha = 0.6 + rng() * 0.4;
      this.sky.addChild(c);
    }
    this.worldLayer.addChild(
      this.terrainLayer,
      this.decoLayer,
      this.bunnyLayer,
      this.projLayer,
      this.overlay,
      this.water,
      this.fxLayer,
    );
  }

  private rebuildChunk(i: number) {
    const geo = this.terrain.buildChunk(i);
    const mesh = this.chunkMeshes[i];
    if (geo.indices.length === 0) {
      mesh.visible = false;
    } else {
      const uvs = new Float32Array(geo.positions.length);
      for (let k = 0; k < uvs.length; k++) uvs[k] = geo.positions[k] / 128;
      const old = mesh.geometry;
      mesh.geometry = new MeshGeometry({ positions: geo.positions, uvs, indices: geo.indices });
      old.destroy();
      mesh.visible = true;
    }
    const g = this.chunkLines[i];
    g.clear();
    const s = geo.segments;
    let hasSide = false;
    let hasTop = false;
    for (let k = 0; k < geo.segUp.length; k++) {
      if (geo.segUp[k]) continue;
      g.moveTo(s[k * 4], s[k * 4 + 1]).lineTo(s[k * 4 + 2], s[k * 4 + 3]);
      hasSide = true;
    }
    if (hasSide) g.stroke({ width: 3, color: 0x6b4226, cap: "round" });
    for (let k = 0; k < geo.segUp.length; k++) {
      if (!geo.segUp[k]) continue;
      g.moveTo(s[k * 4], s[k * 4 + 1]).lineTo(s[k * 4 + 2], s[k * 4 + 3]);
      hasTop = true;
    }
    if (hasTop) g.stroke({ width: 7, color: 0x5cb83a, cap: "round" });

    const old = this.chunkColliders[i];
    if (old) this.world.removeCollider(old, true);
    this.chunkColliders[i] = null;
    if (s.length >= 4) {
      const verts = new Float32Array(s.length);
      for (let k = 0; k < s.length; k++) verts[k] = s[k] / this.ppm;
      const idx = new Uint32Array(s.length / 2);
      for (let k = 0; k < idx.length; k++) idx[k] = k;
      const desc = RAPIER.ColliderDesc.polyline(verts, idx)
        .setFriction(0.9)
        .setCollisionGroups(groups(G_TERRAIN, 0xffff));
      this.chunkColliders[i] = this.world.createCollider(desc, this.terrainBody);
    }
  }

  private spawnTeams(rng: () => number) {
    const m = this.cfg.match;
    const names = [...NAMES].sort(() => rng() - 0.5);
    let nameIdx = 0;
    const spots: number[] = [];
    const total = m.teams * m.bunniesPerTeam;
    for (let t = 0; t < m.teams; t++) {
      const css = m.teamColors[t % m.teamColors.length];
      const team: Team = {
        index: t,
        name: m.teamNames[t % m.teamNames.length],
        color: parseInt(css.slice(1), 16),
        css,
        bunnies: [],
        next: 0,
        ammo: {},
      };
      for (const w of WEAPONS) team.ammo[w.id] = w.ammo(this.cfg);
      this.teams.push(team);
    }
    // interleave so teams are mixed across the island
    const order: Team[] = [];
    for (let b = 0; b < m.bunniesPerTeam; b++) for (const t of this.teams) order.push(t);
    for (let k = 0; k < total; k++) {
      const pos = this.findSpawn(rng, spots);
      spots.push(pos.x);
      const team = order[k];
      team.bunnies.push(this.createBunny(team, names[nameIdx++ % names.length], pos.x, pos.y));
    }
  }

  private findSpawn(rng: () => number, taken: number[]) {
    const W = this.terrain.width;
    const r = this.cfg.bunny.radius;
    for (let attempt = 0; attempt < 400; attempt++) {
      const x = W * (0.12 + rng() * 0.76);
      const minGap = attempt < 200 ? 90 : 20;
      if (taken.some((t) => Math.abs(t - x) < minGap)) continue;
      const y = this.terrain.surfaceY(x);
      if (y === null || y > this.waterLevel - 40) continue;
      if (!this.circleFree(x, y - r - 2, r)) continue;
      return { x, y: y - r - 1 };
    }
    return { x: W / 2, y: 100 };
  }

  private createBunny(team: Team, name: string, x: number, y: number): Bunny {
    const r = this.cfg.bunny.radius;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x / this.ppm, y / this.ppm)
        .lockRotations()
        .setCcdEnabled(true),
    );
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.ball(r / this.ppm)
        .setFriction(this.cfg.bunny.friction)
        .setRestitution(0.05)
        .setDensity(2)
        .setCollisionGroups(groups(G_BUNNY, G_TERRAIN | G_PROJ)),
      body,
    );
    const view = new Container();
    const art = drawBunny(team.color);
    const label = new Text({
      text: "",
      style: {
        fontFamily: "Fredoka, Nunito, Arial Rounded MT Bold, sans-serif",
        fontSize: 13,
        fontWeight: "700",
        fill: team.css,
        stroke: { color: 0xffffff, width: 4 },
        align: "center",
      },
    });
    label.anchor.set(0.5, 1);
    label.position.set(0, -36);
    label.resolution = 2;
    view.addChild(art, label);
    this.bunnyLayer.addChild(view);
    const b: Bunny = {
      name,
      team,
      hp: this.cfg.match.hp,
      shownHp: this.cfg.match.hp,
      alive: true,
      body,
      collider,
      facing: x < this.terrain.width / 2 ? 1 : -1,
      aim: 20,
      grounded: false,
      noGroundTimer: 0,
      knockTimer: 0,
      prevVx: 0,
      prevVy: 0,
      view,
      art,
      label,
    };
    this.updateLabel(b);
    this.bunnies.push(b);
    return b;
  }

  // ---------------------------------------------------------------- helpers

  pos(b: Bunny) {
    const t = b.body.translation();
    return { x: t.x * this.ppm, y: t.y * this.ppm };
  }
  vel(b: { body: RAPIER.RigidBody }) {
    const v = b.body.linvel();
    return { x: v.x * this.ppm, y: v.y * this.ppm };
  }
  setVel(b: { body: RAPIER.RigidBody }, x: number, y: number) {
    b.body.setLinvel({ x: x / this.ppm, y: y / this.ppm }, true);
  }
  setPos(b: { body: RAPIER.RigidBody }, x: number, y: number) {
    b.body.setTranslation({ x: x / this.ppm, y: y / this.ppm }, true);
  }

  aimDir(b: Bunny = this.active) {
    const a = (b.aim * Math.PI) / 180;
    return { x: Math.cos(a) * b.facing, y: -Math.sin(a) };
  }

  circleFree(x: number, y: number, r: number) {
    if (this.terrain.solidAt(x, y)) return false;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      if (this.terrain.solidAt(x + Math.cos(a) * r, y + Math.sin(a) * r)) return false;
    }
    return true;
  }

  private isGrounded(b: Bunny) {
    const p = this.pos(b);
    const r = this.cfg.bunny.radius;
    for (const ox of [0, -r * 0.6, r * 0.6]) {
      for (let dy = 0; dy <= 4; dy += 2) {
        if (this.terrain.solidAt(p.x + ox, p.y + r * (ox === 0 ? 1 : 0.8) + dy)) return true;
      }
    }
    return false;
  }

  private screenToWorld(sx: number, sy: number) {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    return { x: (sx - w / 2) / this.cam.zoom + this.cam.x, y: (sy - h / 2) / this.cam.zoom + this.cam.y };
  }

  private updateLabel(b: Bunny) {
    b.label.text = `${b.name}\n${Math.max(0, Math.round(b.shownHp))}`;
  }

  // ---------------------------------------------------------------- turns

  private aliveTeams() {
    return this.teams.filter((t) => t.bunnies.some((b) => b.alive));
  }

  private nextTurn() {
    const alive = this.aliveTeams();
    if (alive.length <= 1) {
      this.state = "gameover";
      this.hud.toast(alive.length ? `Vyhrává tým ${alive[0].name}! 🎉` : "Remíza!", 99);
      this.onGameOver(alive[0] ?? null);
      return;
    }
    // next team with living bunnies
    let t = this.activeTeam;
    for (let k = 0; k < this.teams.length; k++) {
      t = (t + 1) % this.teams.length;
      if (this.teams[t].bunnies.some((b) => b.alive)) break;
    }
    this.activeTeam = t;
    const team = this.teams[t];
    let b: Bunny | undefined;
    for (let k = 0; k < team.bunnies.length; k++) {
      const cand = team.bunnies[(team.next + k) % team.bunnies.length];
      if (cand.alive) {
        b = cand;
        team.next = (team.bunnies.indexOf(cand) + 1) % team.bunnies.length;
        break;
      }
    }
    this.active = b!;
    this.state = "turn";
    this.turnNumber++;
    this.turnTimer = this.cfg.match.turnTime;
    this.shotsThisTurn = 0;
    this.weaponLocked = false;
    this.actedThisTurn = false;
    this.charging = false;
    this.power = 0;
    this.rope = null;
    this.jet = null;
    this.chute = false;
    this.freeCam = false;
    this.followProjectile = null;
    if (this.weaponAmmo(this.weapon) === 0) this.weapon = WEAPONS[0];
    this.hud.toast(`${team.name}: hraje ${this.active.name}`, 2);
    this.refreshHud();
  }

  private switchBunny() {
    if (this.state !== "turn" || this.actedThisTurn) return;
    const team = this.teams[this.activeTeam];
    const alive = team.bunnies.filter((b) => b.alive);
    if (alive.length < 2) return;
    const i = alive.indexOf(this.active);
    this.active = alive[(i + 1) % alive.length];
    team.next = (team.bunnies.indexOf(this.active) + 1) % team.bunnies.length;
    this.rope = null;
    this.freeCam = false;
  }

  private beginRetreat() {
    this.state = "retreat";
    this.stateTimer = this.cfg.match.retreatTime;
    this.charging = false;
  }

  private beginSettle() {
    if (this.state === "settle" || this.state === "gameover") return;
    this.state = "settle";
    this.stateTimer = 0;
    this.charging = false;
    this.rope = null;
    this.jet = null;
  }

  private finishSettle() {
    // dead bunnies (hp <= 0) leave a gravestone
    for (const b of this.bunnies) {
      if (b.alive && b.hp <= 0) this.killBunny(b, true);
    }
    // sudden death: rising water
    const m = this.cfg.match;
    if (m.suddenDeath && this.turnNumber >= m.suddenDeathAfterTurns) {
      if (this.turnNumber === m.suddenDeathAfterTurns) this.hud.toast("Náhlá smrt! Voda stoupá 🌊", 2.5);
      this.waterLevel -= m.waterRisePerTurn;
    }
    this.nextTurn();
  }

  private killBunny(b: Bunny, grave: boolean) {
    if (!b.alive) return;
    b.alive = false;
    b.hp = 0;
    const p = this.pos(b);
    this.world.removeRigidBody(b.body);
    b.view.visible = false;
    if (grave && p.y < this.waterLevel) {
      const g = drawGravestone();
      g.position.set(p.x, p.y + this.cfg.bunny.radius);
      this.decoLayer.addChild(g);
    }
    if (b === this.active && (this.state === "turn" || this.state === "retreat")) this.beginSettle();
    this.refreshHud();
  }

  weaponAmmo(w: WeaponDef) {
    if (this.activeTeam < 0) return w.ammo(this.cfg);
    return this.teams[this.activeTeam].ammo[w.id];
  }

  private selectWeapon(w: WeaponDef) {
    if (this.state !== "turn") return;
    if (this.weaponLocked && w !== this.weapon) return;
    if (this.weaponAmmo(w) === 0) {
      this.hud.toast(`${w.name}: došla munice`, 1.2);
      return;
    }
    this.weapon = w;
    this.charging = false;
    this.power = 0;
    this.hud.toast(`${w.icon} ${w.name} – ${w.hint}`, 2.2);
    this.refreshHud();
  }

  private applyOutcome(out: FireOutcome) {
    if (out === "none") return;
    const team = this.teams[this.activeTeam];
    const w = this.weapon;
    // the shotgun's second shot is part of the same use
    const firstUse = !(w.id === "shotgun" && this.shotsThisTurn > 0);
    if (firstUse && team.ammo[w.id] > 0) team.ammo[w.id]--;
    this.actedThisTurn = true;
    if (w.id === "shotgun") {
      this.shotsThisTurn++;
      this.weaponLocked = true;
    }
    if (out === "retreat") this.beginRetreat();
    else if (out === "endTurn") this.beginSettle();
    this.refreshHud();
  }

  setFuse(v: number) {
    const g = this.cfg.weapons.grenade;
    this.fuse = v > g.fuseMax ? g.fuseMin : v;
    this.refreshHud();
  }

  refreshHud() {
    this.hud.update(this);
  }

  // ---------------------------------------------------------------- actions

  spawnProjectile(o: SpawnOpts) {
    let sx: number, sy: number, vx: number, vy: number;
    if (o.at) {
      ({ x: sx, y: sy, vx, vy } = o.at);
    } else {
      const p = this.pos(this.active);
      const d = this.aimDir();
      const r = this.cfg.bunny.radius;
      sx = p.x + d.x * (r + o.radius + 4);
      sy = p.y + d.y * (r + o.radius + 4);
      vx = d.x * (o.speed ?? 0);
      vy = d.y * (o.speed ?? 0);
    }
    const bouncy = o.kind === "grenade" || o.kind === "cluster";
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(sx / this.ppm, sy / this.ppm)
        .setCcdEnabled(true)
        .setLinearDamping(bouncy ? 0.05 : 0)
        .setAngularDamping(0.8)
        .setGravityScale(o.gravityScale ?? 1),
    );
    body.setLinvel({ x: vx / this.ppm, y: vy / this.ppm }, true);
    const hitsBunnies = o.hitsBunnies ?? true;
    const desc = RAPIER.ColliderDesc.ball(o.radius / this.ppm)
      .setRestitution(o.bounciness ?? 0)
      .setFriction(o.kind === "mine" || o.kind === "dynamite" ? 2 : 0.6)
      .setDensity(1)
      .setCollisionGroups(groups(G_PROJ, hitsBunnies ? G_TERRAIN | G_BUNNY : G_TERRAIN))
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    const collider = this.world.createCollider(desc, body);
    const view = new Container();
    view.addChild(this.projectileArt(o.kind, o.radius, false));
    this.projLayer.addChild(view);
    const fuse = o.fuse ?? -1;
    const pr: Projectile = {
      kind: o.kind,
      body,
      collider,
      view,
      explodeOnImpact: o.explodeOnImpact ?? false,
      fuse,
      damage: o.damage,
      blastRadius: o.blastRadius,
      dead: false,
      spin: o.kind === "grenade" || o.kind === "cluster" || o.kind === "sticky" || o.kind === "dynamite",
      age: 0,
      sticky: o.sticky ?? false,
      stuck: false,
      cluster: o.cluster,
      homing: o.homing,
      mine: o.mine ? { ...o.mine, armed: false } : undefined,
      persistent: !!o.mine,
    };
    if (fuse > 0) this.addTimerText(pr);
    this.projectiles.push(pr);
    this.colliderToProjectile.set(collider.handle, pr);
    if (o.follow ?? true) {
      this.followProjectile = pr;
      this.freeCam = false;
    }
    // fired from inside a wall: blow up right away
    if (!o.at && pr.explodeOnImpact && this.terrain.solidAt(sx, sy)) this.detonate(pr);
    return pr;
  }

  /** Put an item (dynamite, mine) at the active bunny's feet. */
  dropAtFeet(o: Omit<SpawnOpts, "at">) {
    const p = this.pos(this.active);
    const r = this.cfg.bunny.radius;
    this.spawnProjectile({
      ...o,
      hitsBunnies: false,
      follow: false,
      at: { x: p.x + this.active.facing * 6, y: p.y + r - o.radius - 1, vx: 0, vy: 0 },
    });
  }

  private projectileArt(kind: ProjectileKind, radius: number, armed: boolean): Container {
    switch (kind) {
      case "rocket":
        return drawRocket();
      case "grenade":
        return drawGrenade(radius);
      case "cluster":
        return drawCarrot(18);
      case "bomblet":
        return drawCarrot(10);
      case "carrot":
        return drawCarrot(22);
      case "hornet":
        return drawHornet();
      case "sticky":
        return drawStickyBomb(radius);
      case "dynamite":
        return drawDynamite();
      case "mine":
        return drawMine(armed);
    }
  }

  private addTimerText(pr: Projectile) {
    if (pr.timerText) return;
    pr.timerText = new Text({
      text: "",
      style: { fontFamily: "sans-serif", fontSize: 12, fontWeight: "700", fill: 0xffffff, stroke: { color: 0x000000, width: 3 } },
    });
    pr.timerText.anchor.set(0.5, 1);
    pr.timerText.resolution = 2;
    this.fxLayer.addChild(pr.timerText);
  }

  private removeProjectile(pr: Projectile) {
    if (pr.dead) return;
    pr.dead = true;
    this.colliderToProjectile.delete(pr.collider.handle);
    this.world.removeRigidBody(pr.body);
    pr.view.destroy({ children: true });
    pr.timerText?.destroy();
    if (this.followProjectile === pr) this.followProjectile = null;
  }

  private detonate(pr: Projectile) {
    if (pr.dead) return;
    const t = pr.body.translation();
    const x = t.x * this.ppm;
    const y = t.y * this.ppm;
    this.removeProjectile(pr);
    this.explode(x, y, pr.blastRadius, pr.damage, this.cfg.explosion.knockback);
    if (pr.cluster) {
      const c = pr.cluster;
      for (let i = 0; i < c.count; i++) {
        const a = -Math.PI / 2 + (i / Math.max(1, c.count - 1) - 0.5) * 2.2 + (Math.random() - 0.5) * 0.3;
        const sp = c.speed * (0.7 + Math.random() * 0.6);
        this.spawnProjectile({
          kind: "bomblet",
          radius: 4,
          explodeOnImpact: true,
          damage: c.damage,
          blastRadius: c.radius,
          follow: i === 0,
          at: { x, y: y - 8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp },
        });
      }
    }
  }

  explode(x: number, y: number, radius: number, damage: number, knockback: number) {
    for (const ch of this.terrain.carve(x, y, radius)) this.rebuildChunk(ch);
    const minF = this.cfg.explosion.minDamageFraction;
    const r = this.cfg.bunny.radius;
    for (const b of this.bunnies) {
      if (!b.alive) continue;
      const p = this.pos(b);
      const dx = p.x - x;
      const dy = p.y - y;
      const dist = Math.max(0, Math.hypot(dx, dy) - r);
      if (dist > radius) continue;
      const f = 1 - dist / radius;
      this.damage(b, damage * (minF + (1 - minF) * f));
      const len = Math.hypot(dx, dy) || 1;
      const v = this.vel(b);
      const k = knockback * f;
      this.setVel(b, v.x + (dx / len) * k, v.y + (dy / len) * k - k * 0.35);
      b.knockTimer = 0.4;
      b.grounded = false;
      b.noGroundTimer = 0.1;
      if (b === this.active) this.rope = null;
    }
    // shove other projectiles too
    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      if (pr.mine) {
        const t0 = pr.body.translation();
        if (Math.hypot(t0.x * this.ppm - x, t0.y * this.ppm - y) < radius) {
          pr.fuse = pr.fuse > 0 ? Math.min(pr.fuse, 0.4) : 0.4;
          this.addTimerText(pr);
        }
      }
      const t = pr.body.translation();
      const dx = t.x * this.ppm - x;
      const dy = t.y * this.ppm - y;
      const dist = Math.hypot(dx, dy);
      if (dist < radius * 1.5 && dist > 0) {
        const k = (knockback * (1 - dist / (radius * 1.5))) / this.ppm;
        const v = pr.body.linvel();
        pr.body.setLinvel({ x: v.x + (dx / dist) * k, y: v.y + (dy / dist) * k }, true);
      }
    }
    for (const b of this.bunnies) if (b.alive) b.body.wakeUp();
    this.spawnExplosionFx(x, y, radius);
  }

  private damage(b: Bunny, amount: number) {
    if (!b.alive || amount <= 0) return;
    const a = Math.round(amount);
    b.hp -= a;
    const p = this.pos(b);
    this.floatText(`-${a}`, p.x, p.y - 40, b.team.css);
  }

  hitscan(range: number, damage: number, radius: number, knockback: number, angleOffset = 0) {
    const b = this.active;
    if (!b.alive) return;
    const p = this.pos(b);
    const d0 = this.aimDir();
    const ao = (angleOffset * Math.PI) / 180;
    const d = { x: d0.x * Math.cos(ao) - d0.y * Math.sin(ao), y: d0.x * Math.sin(ao) + d0.y * Math.cos(ao) };
    const ray = new RAPIER.Ray({ x: p.x / this.ppm, y: p.y / this.ppm }, d);
    const hit = this.world.castRay(
      ray,
      range / this.ppm,
      true,
      undefined,
      groups(0xffff, G_TERRAIN | G_BUNNY),
      undefined,
      b.body,
    );
    const toi = hit ? hit.timeOfImpact * this.ppm : range;
    const hx = p.x + d.x * toi;
    const hy = p.y + d.y * toi;
    this.tracer = { x1: p.x + d.x * 14, y1: p.y + d.y * 14, x2: hx, y2: hy, t: 0.25 };
    if (!hit) return;
    const target = this.bunnies.find((o) => o.alive && o.collider.handle === hit.collider.handle);
    if (target) {
      this.damage(target, damage);
      const v = this.vel(target);
      this.setVel(target, v.x + d.x * knockback, v.y + d.y * knockback - knockback * 0.4);
      target.knockTimer = 0.4;
      target.grounded = false;
      target.noGroundTimer = 0.1;
      for (const ch of this.terrain.carve(hx, hy, radius * 0.6)) this.rebuildChunk(ch);
      this.spawnExplosionFx(hx, hy, radius * 0.7);
    } else {
      this.explode(hx, hy, radius, damage, knockback * 0.5);
    }
  }

  throwRope(wx: number, wy: number): boolean {
    const b = this.active;
    const p = this.pos(b);
    const dx = wx - p.x;
    const dy = wy - p.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return false;
    const maxLen = this.cfg.weapons.rope.maxLength;
    // march through the terrain field (exact for the rendered shape)
    for (let s = this.cfg.bunny.radius; s <= maxLen; s += 2) {
      const x = p.x + (dx / len) * s;
      const y = p.y + (dy / len) * s;
      if (this.terrain.solidAt(x, y)) {
        this.rope = { x, y, len: Math.max(this.cfg.weapons.rope.minLength, s) };
        b.grounded = false;
        b.noGroundTimer = 0.15;
        return true;
      }
    }
    this.hud.toast("Lano nedosáhlo", 1);
    return false;
  }

  startBurst(count: number, interval: number, fn: () => void) {
    fn();
    if (count > 1) this.bursts.push({ left: count - 1, interval, timer: interval, fn });
  }

  mouseWorld() {
    return this.screenToWorld(this.input.mouseX, this.input.mouseY);
  }

  melee(reach: number, damage: number, launchSpeed: number) {
    const b = this.active;
    const p = this.pos(b);
    const d = this.aimDir();
    const r = this.cfg.bunny.radius;
    const cx = p.x + d.x * (r + reach * 0.5);
    const cy = p.y + d.y * (r + reach * 0.5);
    this.swing = { t: 0.25 };
    let hit = false;
    for (const o of this.bunnies) {
      if (!o.alive || o === b) continue;
      const q = this.pos(o);
      if (Math.hypot(q.x - cx, q.y - cy) > reach * 0.5 + r + 4) continue;
      hit = true;
      this.damage(o, damage);
      this.setVel(o, d.x * launchSpeed, d.y * launchSpeed - launchSpeed * 0.25);
      o.knockTimer = 0.6;
      o.grounded = false;
      o.noGroundTimer = 0.15;
    }
    if (hit) this.floatText("PRÁSK!", cx, cy - 20, "#ffb703");
  }

  carrotRain(x: number) {
    const w = this.cfg.weapons.carrotRain;
    const top = this.terrain.surfaceY(x) ?? this.waterLevel;
    for (let i = 0; i < w.count; i++) {
      const ox = (i - (w.count - 1) / 2) * w.spread;
      this.spawnProjectile({
        kind: "carrot",
        radius: 5,
        explodeOnImpact: true,
        damage: w.damage,
        blastRadius: w.radius,
        follow: i === Math.floor(w.count / 2),
        at: { x: x + ox, y: Math.min(top, 600) - w.dropHeight - i * 25, vx: 0, vy: w.dropSpeed },
      });
    }
  }

  drill() {
    const w = this.cfg.weapons.drill;
    const b = this.active;
    const p = this.pos(b);
    const d = this.aimDir();
    const r = this.cfg.bunny.radius;
    const dirty = new Set<number>();
    let last = { x: p.x, y: p.y };
    for (let s = 0; s <= w.length; s += 5) {
      const x = p.x + d.x * s;
      const y = p.y + d.y * s;
      for (const ch of this.terrain.carve(x, y, w.width)) dirty.add(ch);
      last = { x, y };
    }
    for (const ch of dirty) this.rebuildChunk(ch);
    // move the bunny to the far end of the tunnel (or the farthest free spot)
    for (let s = w.length; s >= 0; s -= 4) {
      const x = p.x + d.x * s;
      const y = p.y + d.y * s;
      if (this.circleFree(x, y, r - 1)) {
        last = { x, y };
        break;
      }
    }
    this.setPos(b, last.x, last.y);
    this.setVel(b, 0, 0);
    this.rope = null;
    for (const o of this.bunnies) if (o.alive) o.body.wakeUp();
  }

  startJetpack(): boolean {
    if (this.jet) return false;
    this.jet = { fuel: this.cfg.weapons.jetpack.fuel, thrusting: false };
    this.rope = null;
    this.chute = false;
    return true;
  }

  openParachute(): boolean {
    const b = this.active;
    if (this.chute) return false;
    if (b.grounded) {
      this.hud.toast("Padák jde otevřít jen ve vzduchu (skoč nebo spadni)", 1.5);
      return false;
    }
    this.chute = true;
    this.jet = null;
    this.rope = null;
    return true;
  }

  teleport(wx: number, wy: number): boolean {
    const r = this.cfg.bunny.radius;
    const ok =
      wx > r && wx < this.terrain.width - r && wy > -400 && wy < this.waterLevel - r * 2 && this.circleFree(wx, wy, r + 1);
    if (!ok) {
      this.hud.toast("Tam se teleportovat nejde", 1);
      return false;
    }
    const b = this.active;
    const from = this.pos(b);
    this.spawnSparkle(from.x, from.y);
    this.setPos(b, wx, wy);
    this.setVel(b, 0, 0);
    this.spawnSparkle(wx, wy);
    this.rope = null;
    return true;
  }

  // ---------------------------------------------------------------- fx

  private spawnExplosionFx(x: number, y: number, radius: number) {
    const g = new Graphics();
    g.circle(0, 0, radius).fill({ color: 0xffd166, alpha: 0.9 });
    g.circle(0, 0, radius * 0.6).fill({ color: 0xffffff, alpha: 0.9 });
    g.position.set(x, y);
    this.fxLayer.addChild(g);
    let t = 0;
    this.fx.push({
      view: g,
      update: (dt) => {
        t += dt;
        const k = t / 0.35;
        g.scale.set(0.5 + k * 0.7);
        g.alpha = 1 - k;
        return k < 1;
      },
    });
    // dirt bits
    for (let i = 0; i < 14; i++) {
      const d = new Graphics();
      d.circle(0, 0, 2 + Math.random() * 3).fill(Math.random() < 0.5 ? 0x8a5a33 : 0xb57a45);
      d.position.set(x, y);
      this.fxLayer.addChild(d);
      const a = Math.random() * Math.PI * 2;
      const sp = 150 + Math.random() * 300;
      let vx = Math.cos(a) * sp;
      let vy = Math.sin(a) * sp - 150;
      let life = 0.8 + Math.random() * 0.5;
      this.fx.push({
        view: d,
        update: (dt) => {
          vy += this.cfg.physics.gravity * dt;
          d.x += vx * dt;
          d.y += vy * dt;
          life -= dt;
          d.alpha = Math.min(1, life * 2);
          return life > 0;
        },
      });
    }
  }

  private spawnSparkle(x: number, y: number) {
    for (let i = 0; i < 12; i++) {
      const s = new Graphics();
      s.star(0, 0, 4, 5, 2).fill(0xfff3a0);
      s.position.set(x, y);
      this.fxLayer.addChild(s);
      const a = (i / 12) * Math.PI * 2;
      let life = 0.6;
      this.fx.push({
        view: s,
        update: (dt) => {
          s.x += Math.cos(a) * 90 * dt;
          s.y += Math.sin(a) * 90 * dt;
          s.rotation += dt * 6;
          life -= dt;
          s.alpha = life / 0.6;
          return life > 0;
        },
      });
    }
  }

  private splash(x: number) {
    for (let i = 0; i < 10; i++) {
      const s = new Graphics();
      s.circle(0, 0, 2 + Math.random() * 3).fill(0xd8f1ff);
      s.position.set(x, this.waterLevel);
      this.fxLayer.addChild(s);
      let vx = (Math.random() - 0.5) * 160;
      let vy = -150 - Math.random() * 200;
      let life = 0.7;
      this.fx.push({
        view: s,
        update: (dt) => {
          vy += this.cfg.physics.gravity * dt;
          s.x += vx * dt;
          s.y += vy * dt;
          life -= dt;
          return life > 0 && s.y <= this.waterLevel + 4;
        },
      });
    }
  }

  private floatText(text: string, x: number, y: number, color: string) {
    const t = new Text({
      text,
      style: { fontFamily: "sans-serif", fontSize: 16, fontWeight: "800", fill: color, stroke: { color: 0xffffff, width: 4 } },
    });
    t.anchor.set(0.5);
    t.resolution = 2;
    t.position.set(x, y);
    this.fxLayer.addChild(t);
    let life = 1.4;
    this.fx.push({
      view: t,
      update: (dt) => {
        t.y -= 30 * dt;
        life -= dt;
        t.alpha = Math.min(1, life);
        return life > 0;
      },
    });
  }

  // ---------------------------------------------------------------- loop

  private tick = () => {
    if (this.destroyed) return;
    if (this.paused) {
      this.input.endFrame();
      return;
    }
    const dt = Math.min(0.05, this.app.ticker.deltaMS / 1000);
    this.time += dt;
    this.handleInput(dt);
    this.updateTimers(dt);

    const step = 1 / 60;
    this.accumulator += dt;
    while (this.accumulator >= step) {
      this.accumulator -= step;
      this.physicsStep(step);
    }
    this.updateCamera(dt);
    this.render(dt);
    this.input.endFrame();
  };

  private canControl() {
    return (this.state === "turn" || this.state === "retreat") && this.active?.alive;
  }

  private handleInput(dt: number) {
    const inp = this.input;
    const cfg = this.cfg;

    // camera: wheel zoom + drag pan, always allowed
    if (inp.wheel !== 0) {
      const before = this.screenToWorld(inp.mouseX, inp.mouseY);
      const z = this.camTarget.zoom * Math.pow(cfg.camera.zoomStep, -inp.wheel);
      this.camTarget.zoom = Math.min(cfg.camera.maxZoom, Math.max(cfg.camera.minZoom, z));
      if (this.freeCam) {
        // keep the point under the cursor in place
        const w = this.app.screen.width;
        const h = this.app.screen.height;
        this.camTarget.x = before.x - (inp.mouseX - w / 2) / this.camTarget.zoom;
        this.camTarget.y = before.y - (inp.mouseY - h / 2) / this.camTarget.zoom;
      }
    }
    if (inp.dragDX || inp.dragDY) {
      if (!this.freeCam) {
        this.freeCam = true;
        this.camTarget.x = this.cam.x;
        this.camTarget.y = this.cam.y;
      }
      this.camTarget.x -= inp.dragDX / this.cam.zoom;
      this.camTarget.y -= inp.dragDY / this.cam.zoom;
      this.cam.x = this.camTarget.x;
      this.cam.y = this.camTarget.y;
    }
    if (inp.wasPressed("centerCamera")) this.freeCam = false;

    if (inp.rightClicks.length && this.state === "turn") {
      if (this.hud.weaponMenuOpen) this.hud.closeWeaponMenu();
      else this.hud.openWeaponMenu(this, (w) => this.selectWeapon(w));
    }

    if (!this.canControl()) return;
    const b = this.active;

    // weapon selection
    const slots = [
      "weapon1", "weapon2", "weapon3", "weapon4", "weapon5",
      "weapon6", "weapon7", "weapon8", "weapon9", "weapon10",
    ] as const;
    slots.forEach((s, i) => {
      if (inp.wasPressed(s) && WEAPONS[i]) this.selectWeapon(WEAPONS[i]);
    });
    if (inp.wasPressed("nextWeapon") || inp.wasPressed("prevWeapon")) {
      const dir = inp.wasPressed("nextWeapon") ? 1 : -1;
      let i = WEAPONS.indexOf(this.weapon);
      for (let k = 0; k < WEAPONS.length; k++) {
        i = (i + dir + WEAPONS.length) % WEAPONS.length;
        if (this.weaponAmmo(WEAPONS[i]) !== 0) break;
      }
      this.selectWeapon(WEAPONS[i]);
    }
    if (inp.wasPressed("fuse")) this.setFuse(this.fuse + 1);
    if (cfg.match.tabSwitchBunny && inp.wasPressed("switchBunny")) this.switchBunny();

    const left = inp.isDown("left");
    const right = inp.isDown("right");

    // aiming
    if (inp.isDown("aimUp") && !this.rope) b.aim = Math.min(90, b.aim + cfg.aim.speed * dt);
    if (inp.isDown("aimDown") && !this.rope) b.aim = Math.max(-90, b.aim - cfg.aim.speed * dt);

    if (this.rope) {
      const rc = cfg.weapons.rope;
      if (inp.isDown("aimUp")) this.rope.len = Math.max(rc.minLength, this.rope.len - rc.climbSpeed * dt);
      if (inp.isDown("aimDown")) this.rope.len = Math.min(rc.maxLength, this.rope.len + rc.climbSpeed * dt);
      if (left || right) {
        const dir = right ? 1 : -1;
        b.facing = dir;
        const v = this.vel(b);
        this.setVel(b, v.x + dir * rc.swingForce * dt, v.y);
      }
      if (inp.wasPressed("jump") || (this.weapon.id === "rope" && inp.wasPressed("fire"))) {
        this.rope = null;
        b.noGroundTimer = 0.1;
      }
    } else if (this.jet) {
      const jc = cfg.weapons.jetpack;
      const v = this.vel(b);
      let vx = v.x;
      let vy = v.y;
      this.jet.thrusting = false;
      if (inp.isDown("aimUp") && this.jet.fuel > 0) {
        vy = Math.max(-jc.maxRise, vy - jc.thrust * dt);
        this.jet.thrusting = true;
      }
      if ((left || right) && this.jet.fuel > 0) {
        b.facing = right ? 1 : -1;
        vx = Math.max(-220, Math.min(220, vx + b.facing * jc.sideThrust * dt));
        this.jet.thrusting = true;
      }
      if (this.jet.thrusting) {
        this.jet.fuel = Math.max(0, this.jet.fuel - dt);
        b.noGroundTimer = 0.05;
        this.setVel(b, vx, vy);
      } else if (b.grounded && (left || right)) {
        this.walk(b, b.facing, dt);
      }
      if (inp.wasPressed("jump") || (this.jet.fuel <= 0 && b.grounded)) this.jet = null;
    } else if (this.chute && !b.grounded) {
      const pc = cfg.weapons.parachute;
      const v = this.vel(b);
      let vx = v.x * 0.95;
      if (left || right) {
        b.facing = right ? 1 : -1;
        vx = b.facing * pc.sideSpeed;
      }
      this.setVel(b, vx, Math.min(v.y, pc.fallSpeed));
    } else if (b.grounded && !this.charging) {
      if (left || right) {
        b.facing = right ? 1 : -1;
        this.walk(b, b.facing, dt);
      }
      if (inp.wasPressed("jump")) {
        this.setVel(b, b.facing * cfg.bunny.jumpSpeedX, -cfg.bunny.jumpSpeedY);
        b.grounded = false;
        b.noGroundTimer = 0.15;
      } else if (inp.wasPressed("backflip")) {
        this.setVel(b, -b.facing * cfg.bunny.backflipSpeedX, -cfg.bunny.backflipSpeedY);
        b.grounded = false;
        b.noGroundTimer = 0.15;
      }
    }

    // firing
    if (this.state !== "turn") return;
    const w = this.weapon;
    if (this.weaponAmmo(w) === 0) return;
    if (w.input === "charge") {
      if (inp.wasPressed("fire")) {
        this.charging = true;
        this.power = 0;
      }
      if (this.charging) {
        this.power = Math.min(1, this.power + dt / cfg.aim.powerChargeTime);
        if (inp.wasReleased("fire") || !inp.isDown("fire") || this.power >= 1) {
          this.charging = false;
          this.applyOutcome(w.fire!(this, this.power));
          this.power = 0;
        }
      }
    } else if (w.input === "press") {
      if (inp.wasPressed("fire")) this.applyOutcome(w.fire!(this, 1));
    } else if (w.input === "click") {
      const c = inp.clicks[0];
      if (c) {
        const p = this.screenToWorld(c.x, c.y);
        this.applyOutcome(w.click!(this, p.x, p.y));
      }
    }
  }

  /** Walk along the ground surface, stepping up small bumps. */
  private walk(b: Bunny, dir: number, dt: number) {
    const r = this.cfg.bunny.radius;
    const p = this.pos(b);
    const nx = p.x + dir * this.cfg.bunny.walkSpeed * dt;
    const stepUp = r * 0.7;
    const stepDown = r * 0.8;
    let y = p.y - stepUp;
    if (!this.circleFree(nx, y, r - 0.5)) return; // wall
    while (y < p.y + stepDown && this.circleFree(nx, y + 0.5, r - 0.5)) y += 0.5;
    this.setPos(b, nx, y);
    this.setVel(b, 0, 0);
  }

  private updateTimers(dt: number) {
    if (this.state === "turn") {
      this.turnTimer -= dt;
      if (this.turnTimer <= 0) {
        this.turnTimer = 0;
        this.beginSettle();
      }
    } else if (this.state === "retreat") {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) this.beginSettle();
    } else if (this.state === "settle") {
      this.stateTimer += dt;
      const calm =
        this.bursts.length === 0 &&
        this.projectiles.every((p) => p.persistent && p.fuse <= 0) &&
        this.bunnies.every((b) => !b.alive || (b.grounded && Math.hypot(this.vel(b).x, this.vel(b).y) < 20));
      if ((calm && this.stateTimer > 0.7) || this.stateTimer > this.cfg.match.maxSettleTime) this.finishSettle();
    }
    for (const bu of this.bursts) {
      bu.timer -= dt;
      if (bu.timer <= 0 && bu.left > 0) {
        bu.timer += bu.interval;
        bu.left--;
        bu.fn();
      }
    }
    this.bursts = this.bursts.filter((bu) => bu.left > 0);
    if (this.swing) {
      this.swing.t -= dt;
      if (this.swing.t <= 0) this.swing = null;
    }
    if (this.tracer) {
      this.tracer.t -= dt;
      if (this.tracer.t <= 0) this.tracer = null;
    }
    // smooth HP counters
    for (const b of this.bunnies) {
      if (b.shownHp !== Math.max(0, b.hp)) {
        const target = Math.max(0, b.hp);
        b.shownHp = Math.max(target, b.shownHp - 40 * dt);
        this.updateLabel(b);
        this.refreshHud();
      }
    }
    this.hud.tick(this, dt);
  }

  private physicsStep(step: number) {
    for (const b of this.bunnies) {
      if (!b.alive) continue;
      const v = this.vel(b);
      b.prevVx = v.x;
      b.prevVy = v.y;
    }
    this.world.step(this.eventQueue);

    // collect first: the world must not be modified while events are drained
    const hits: Projectile[] = [];
    const sticks: Projectile[] = [];
    this.eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      for (const [h, other] of [[h1, h2], [h2, h1]]) {
        const pr = this.colliderToProjectile.get(h);
        if (!pr) continue;
        if (pr.explodeOnImpact) hits.push(pr);
        else if (pr.sticky && !pr.stuck && !this.colliderToProjectile.has(other)) sticks.push(pr);
      }
    });
    for (const pr of hits) this.detonate(pr);
    for (const pr of sticks) {
      if (pr.dead || pr.stuck) continue;
      pr.stuck = true;
      pr.body.setLinvel({ x: 0, y: 0 }, false);
      pr.body.setAngvel(0, false);
      pr.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    }

    // projectiles
    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      const t = pr.body.translation();
      const x = t.x * this.ppm;
      const y = t.y * this.ppm;
      pr.age += step;
      if (pr.homing && pr.age > pr.homing.delay) {
        const h = pr.homing;
        const v = this.vel(pr);
        const dx = h.x - x;
        const dy = h.y - y;
        const dl = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, h.turnRate * step);
        this.setVel(pr, v.x + ((dx / dl) * h.speed - v.x) * k, v.y + ((dy / dl) * h.speed - v.y) * k);
      }
      if (pr.mine) {
        if (!pr.mine.armed && pr.age > pr.mine.armTime) {
          pr.mine.armed = true;
          pr.view.removeChildren().forEach((c) => c.destroy());
          pr.view.addChild(this.projectileArt("mine", 6, true));
        }
        if (pr.mine.armed && pr.fuse <= 0) {
          for (const b of this.bunnies) {
            if (!b.alive) continue;
            const q = this.pos(b);
            if (Math.hypot(q.x - x, q.y - y) < pr.mine.triggerRadius + this.cfg.bunny.radius) {
              pr.fuse = pr.mine.fuse;
              this.addTimerText(pr);
              this.floatText("!", x, y - 20, "#e63946");
              break;
            }
          }
        }
      }
      if (pr.fuse > 0) {
        pr.fuse -= step;
        if (pr.fuse <= 0) {
          this.detonate(pr);
          continue;
        }
      }
      if (y > this.waterLevel) {
        this.splash(x);
        this.removeProjectile(pr);
      } else if (x < -500 || x > this.terrain.width + 500 || y < -3000) {
        this.removeProjectile(pr);
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);

    // bunnies
    const cfg = this.cfg.bunny;
    for (const b of this.bunnies) {
      if (!b.alive) continue;
      // rope constraint
      if (b === this.active && this.rope) {
        const p = this.pos(b);
        const dx = p.x - this.rope.x;
        const dy = p.y - this.rope.y;
        const dist = Math.hypot(dx, dy);
        if (dist > this.rope.len) {
          const nx = dx / dist;
          const ny = dy / dist;
          const tx = this.rope.x + nx * this.rope.len;
          const ty = this.rope.y + ny * this.rope.len;
          if (this.circleFree(tx, ty, cfg.radius - 1)) this.setPos(b, tx, ty);
          const v = this.vel(b);
          const radial = v.x * nx + v.y * ny;
          if (radial > 0) this.setVel(b, v.x - radial * nx, v.y - radial * ny);
        }
      }

      const v = this.vel(b);
      // impact = sudden velocity change caused by a collision
      const impact = Math.hypot(v.x - b.prevVx, v.y - b.prevVy);
      const protectedFall = b === this.active && (this.jet || this.chute);
      if (impact > cfg.fallDamageMinSpeed && b.noGroundTimer <= 0 && !protectedFall) {
        this.damage(b, (impact - cfg.fallDamageMinSpeed) * cfg.fallDamagePerSpeed);
        if (b === this.active && (this.state === "turn" || this.state === "retreat")) {
          this.hud.toast("Au! Pád ukončil tah", 1.5);
          this.beginSettle();
        }
      }

      b.noGroundTimer = Math.max(0, b.noGroundTimer - step);
      b.knockTimer = Math.max(0, b.knockTimer - step);
      b.grounded = b.noGroundTimer <= 0 && this.isGrounded(b);
      if (b === this.active && this.chute && b.grounded) this.chute = false;
      // stop sliding when standing still
      if (b.grounded && b.knockTimer <= 0 && !(b === this.active && (this.rope || this.jet?.thrusting))) {
        const sp = Math.hypot(v.x, v.y);
        if (sp < 90) this.setVel(b, 0, Math.min(v.y, 0) * 0);
      }

      const p = this.pos(b);
      if (p.y > this.waterLevel) {
        this.splash(p.x);
        this.floatText("Žbluňk!", p.x, this.waterLevel - 30, b.team.css);
        this.killBunny(b, false);
      } else if (p.x < -300 || p.x > this.terrain.width + 300 || p.y > this.terrain.height + 200) {
        this.killBunny(b, false);
      }
    }
  }

  private updateCamera(dt: number) {
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    if (!this.freeCam) {
      let tx: number, ty: number;
      if (this.followProjectile && !this.followProjectile.dead) {
        const t = this.followProjectile.body.translation();
        tx = t.x * this.ppm;
        ty = t.y * this.ppm;
      } else if (this.active?.alive) {
        const p = this.pos(this.active);
        tx = p.x;
        ty = p.y;
      } else {
        tx = this.camTarget.x;
        ty = this.camTarget.y;
      }
      this.camTarget.x = tx;
      this.camTarget.y = ty;
    }
    // clamp
    const W = this.terrain.width;
    this.camTarget.x = Math.min(W + 600, Math.max(-600, this.camTarget.x));
    this.camTarget.y = Math.min(this.waterLevel + 200, Math.max(-800, this.camTarget.y));
    const k = 1 - Math.exp(-this.cfg.camera.smoothing * dt);
    this.cam.x += (this.camTarget.x - this.cam.x) * k;
    this.cam.y += (this.camTarget.y - this.cam.y) * k;
    this.cam.zoom += (this.camTarget.zoom - this.cam.zoom) * k;

    this.worldLayer.scale.set(this.cam.zoom);
    this.worldLayer.position.set(sw / 2 - this.cam.x * this.cam.zoom, sh / 2 - this.cam.y * this.cam.zoom);
    // parallax sky
    this.sky.scale.set(0.6 + this.cam.zoom * 0.2);
    this.sky.position.set(sw / 2 - this.cam.x * 0.3 * this.sky.scale.x, sh / 2 - this.cam.y * 0.2 * this.sky.scale.y - 100);
  }

  private render(dt: number) {
    for (const b of this.bunnies) {
      if (!b.alive) continue;
      const p = this.pos(b);
      b.view.position.set(p.x, p.y);
      b.art.scale.x = b.facing;
      // little hop animation while walking
      b.art.y = 0;
      b.label.alpha = b === this.active ? 1 : 0.85;
    }
    for (const pr of this.projectiles) {
      const t = pr.body.translation();
      pr.view.position.set(t.x * this.ppm, t.y * this.ppm);
      if (pr.kind === "mine") pr.view.rotation = 0;
      else if (pr.spin) pr.view.rotation = pr.body.rotation();
      else {
        const v = pr.body.linvel();
        pr.view.rotation = Math.atan2(v.y, v.x);
      }
      if (pr.timerText) {
        pr.timerText.visible = pr.fuse > 0;
        pr.timerText.text = String(Math.ceil(pr.fuse));
        pr.timerText.position.set(t.x * this.ppm, t.y * this.ppm - 12);
      }
    }
    this.fx = this.fx.filter((f) => {
      const keep = f.update(dt);
      if (!keep) f.view.destroy();
      return keep;
    });

    // water with waves
    const wl = this.waterLevel;
    const W = this.terrain.width;
    this.water.clear();
    this.water.moveTo(-3000, wl);
    for (let x = -3000; x <= W + 3000; x += 40) {
      this.water.lineTo(x, wl + Math.sin(x * 0.02 + this.time * 2) * 4);
    }
    this.water.lineTo(W + 3000, wl + 3000).lineTo(-3000, wl + 3000).closePath();
    this.water.fill({ color: 0x2f7fd1, alpha: 0.8 });
    this.water.rect(-3000, wl + 40, W + 6000, 3000).fill({ color: 0x24669f, alpha: 0.9 });
    this.water.moveTo(-3000, wl + 6);
    for (let x = -3000; x <= W + 3000; x += 40) {
      this.water.lineTo(x, wl + 6 + Math.sin(x * 0.02 + this.time * 2 + 1) * 3);
    }
    this.water.stroke({ width: 3, color: 0x9fd8ff, alpha: 0.7 });

    // overlay: crosshair, power, rope, tracer, active marker
    const o = this.overlay;
    o.clear();
    for (const c of this.heldWeapon.removeChildren()) c.destroy({ children: true });
    if (this.active?.alive && this.state !== "gameover") {
      const b = this.active;
      const p = this.pos(b);
      // bouncing arrow above active bunny
      if (this.state === "turn" && !this.actedThisTurn) {
        const ay = p.y - 62 + Math.sin(this.time * 5) * 4;
        o.poly([p.x - 7, ay - 8, p.x + 7, ay - 8, p.x, ay]).fill(b.team.color).stroke({ width: 2, color: 0xffffff });
      }
      if (this.canControl() && this.weapon.crosshair && this.state === "turn" && !this.rope) {
        const d = this.aimDir();
        const cd = this.cfg.aim.crosshairDistance;
        const cx = p.x + d.x * cd;
        const cy = p.y + d.y * cd;
        o.circle(cx, cy, 6).stroke({ width: 2.5, color: 0xffffff });
        o.circle(cx, cy, 6).stroke({ width: 1, color: b.team.color });
        o.moveTo(cx - 10, cy).lineTo(cx - 4, cy).moveTo(cx + 4, cy).lineTo(cx + 10, cy);
        o.moveTo(cx, cy - 10).lineTo(cx, cy - 4).moveTo(cx, cy + 4).lineTo(cx, cy + 10);
        o.stroke({ width: 2, color: 0xffffff });
        if (this.charging) {
          const n = 12;
          for (let i = 0; i < n * this.power; i++) {
            const s = 18 + i * 4;
            const rad = 2 + i * 0.35;
            const col = i / n < 0.5 ? 0xffd166 : i / n < 0.8 ? 0xf28c28 : 0xe63946;
            o.circle(p.x + d.x * s, p.y + d.y * s, rad).fill(col);
          }
        }
        // held weapon
        const id = this.weapon.id;
        const held =
          id === "bazooka" || id === "hornet"
            ? drawBazookaHeld()
            : id === "shotgun" || id === "peaShooter"
              ? drawShotgunHeld()
              : id === "grenade" || id === "stickyBomb" || id === "clusterCarrot"
                ? drawGrenadeHeld()
                : id === "bat"
                  ? drawBatHeld()
                  : null;
        if (held) {
          const hw = new Container();
          hw.addChild(held);
          hw.position.set(p.x, p.y + 2);
          hw.rotation = Math.atan2(d.y, d.x) + (this.swing ? -b.facing * (this.swing.t / 0.25) * 1.5 : 0);
          if (b.facing < 0) hw.scale.y = -1;
          this.heldWeapon.addChild(hw);
        }
      }
      if (this.jet) {
        const jp = drawJetpack();
        jp.position.set(p.x, p.y);
        jp.scale.x = b.facing;
        this.heldWeapon.addChild(jp);
        if (this.jet.thrusting) {
          const f = drawFlame();
          f.position.set(p.x - b.facing * 12.5, p.y + 16 + Math.random() * 3);
          this.heldWeapon.addChild(f);
        }
        o.rect(p.x - 15, p.y - 50, 30 * (this.jet.fuel / this.cfg.weapons.jetpack.fuel), 4).fill(0xffb703);
      }
      if (this.chute) {
        const pc = drawParachute();
        pc.position.set(p.x, p.y);
        this.heldWeapon.addChild(pc);
      }
      if (this.weapon.id === "hornet" && this.state === "turn") {
        const m = this.mouseWorld();
        o.circle(m.x, m.y, 10).stroke({ width: 2, color: 0xffc300 });
        o.moveTo(m.x - 14, m.y).lineTo(m.x + 14, m.y).moveTo(m.x, m.y - 14).lineTo(m.x, m.y + 14).stroke({ width: 1.5, color: 0xffc300 });
      }
      if (this.rope) {
        o.moveTo(p.x, p.y - 4).lineTo(this.rope.x, this.rope.y).stroke({ width: 2.5, color: 0x8b5a2b });
        o.circle(this.rope.x, this.rope.y, 3).fill(0x555555);
      }
      // click-target hint
      if (this.weapon.input === "click" && this.state === "turn") {
        const m = this.screenToWorld(this.input.mouseX, this.input.mouseY);
        if (this.weapon.id === "carrotRain") {
          o.moveTo(m.x, m.y - 60).lineTo(m.x, m.y).stroke({ width: 2, color: 0xf28c28 });
          o.poly([m.x - 6, m.y - 10, m.x + 6, m.y - 10, m.x, m.y]).fill(0xf28c28);
        } else if (this.weapon.id === "teleport") {
          const r = this.cfg.bunny.radius;
          const ok = this.circleFree(m.x, m.y, r + 1) && m.y < this.waterLevel - r * 2;
          o.circle(m.x, m.y, r).stroke({ width: 2, color: ok ? 0x7cf29a : 0xff5a5a });
        } else {
          o.moveTo(p.x, p.y).lineTo(m.x, m.y).stroke({ width: 1, color: 0xffffff, alpha: 0.35 });
        }
      }
    }
    if (this.tracer) {
      const t = this.tracer;
      o.moveTo(t.x1, t.y1).lineTo(t.x2, t.y2).stroke({ width: 2, color: 0xfff1a8, alpha: t.t / 0.25 });
    }
    if (!this.heldWeapon.parent) this.worldLayer.addChild(this.heldWeapon);
  }
}
