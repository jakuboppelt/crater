// ============================================================================
//  Kráter – all gameplay values live here.
//  Change a default here, or in-game via Settings -> "Advanced (JSON)".
//  Distances are in pixels, times in seconds, angles in degrees.
// ============================================================================

export const DEFAULT_CONFIG = {
  match: {
    teams: 2, // 2–4 teams (hot-seat)
    bunniesPerTeam: 3,
    hp: 100,
    turnTime: 90, // seconds per turn
    retreatTime: 3, // seconds to run away after a shot
    maxSettleTime: 8, // max seconds to wait for things to calm down between turns
    tabSwitchBunny: false, // allow Tab to choose which bunny plays this turn
    suddenDeath: true, // rising water
    suddenDeathAfterTurns: 20, // water starts rising after this many turns
    waterRisePerTurn: 25, // px per turn once sudden death started
    teamNames: ["Mrkvičky", "Ušáci", "Tlapky", "Čumáčci"],
    teamColors: ["#e63946", "#1d7cf2", "#2bb24c", "#f2a81d"],
  },

  map: {
    seed: 0, // 0 = random every game
    width: 3000,
    height: 1500,
    cellSize: 5, // terrain grid resolution (smaller = finer, slower)
    chunkCells: 32, // chunk size in cells (rebuild unit for mesh + collider)
    waterLevel: 1340, // y of the water surface (world goes down = +y)
    islandMargin: 0.1, // fraction of width left as open sea on each side
    baseHeight: 0.45, // average terrain top as fraction of height
    hilliness: 330, // amplitude of hills in px
    caves: 0.55, // 0 = no caves, 1 = lots
  },

  physics: {
    pixelsPerMeter: 30,
    gravity: 900, // px/s²
  },

  bunny: {
    radius: 11,
    walkSpeed: 75, // px/s
    jumpSpeedX: 140,
    jumpSpeedY: 300,
    backflipSpeedX: 70,
    backflipSpeedY: 440,
    fallDamageMinSpeed: 560, // landing faster than this hurts
    fallDamagePerSpeed: 0.08, // hp per px/s above the minimum
    friction: 1.2,
  },

  aim: {
    speed: 70, // degrees per second
    powerChargeTime: 1.6, // seconds from 0 to full power
    crosshairDistance: 55,
  },

  explosion: {
    knockback: 520, // px/s added at the explosion centre (falls off with distance)
    minDamageFraction: 0.2, // damage at the edge of the radius (relative to max)
  },

  weapons: {
    bazooka: { damage: 50, radius: 60, ammo: -1, maxSpeed: 1150, projectileRadius: 5 },
    grenade: {
      damage: 50,
      radius: 60,
      ammo: -1,
      maxSpeed: 950,
      projectileRadius: 6,
      fuseDefault: 3,
      fuseMin: 1,
      fuseMax: 5,
      bounciness: 0.45,
    },
    shotgun: { damage: 25, radius: 18, ammo: -1, shots: 2, range: 900, knockback: 380 },
    rope: { ammo: 5, maxLength: 420, climbSpeed: 160, swingForce: 900, minLength: 20 },
    teleport: { ammo: 2 },

    // --- extra weapons ---
    dynamite: { damage: 75, radius: 85, ammo: 2, fuse: 5 },
    mine: { damage: 45, radius: 55, ammo: 3, armTime: 1.5, triggerRadius: 30, fuse: 1 },
    bat: { damage: 30, reach: 26, ammo: 2, launchSpeed: 850 },
    clusterCarrot: {
      damage: 35, radius: 45, ammo: 2, maxSpeed: 900, fuse: 3,
      bomblets: 5, bombletDamage: 20, bombletRadius: 32, bombletSpeed: 380,
    },
    carrotRain: { damage: 30, radius: 45, ammo: 1, count: 5, spread: 55, dropHeight: 700, dropSpeed: 250 },
    hornet: { damage: 45, radius: 55, ammo: 2, maxSpeed: 700, steerDelay: 0.35, turnRate: 4, gravityScale: 0.15 },
    peaShooter: { damage: 5, radius: 8, ammo: -1, pellets: 10, interval: 0.08, spread: 4, range: 800, knockback: 60 },
    stickyBomb: { damage: 45, radius: 55, ammo: 2, maxSpeed: 950, fuse: 3 },
    drill: { ammo: 3, length: 140, width: 15 },
    jetpack: { ammo: 2, fuel: 4, thrust: 1500, sideThrust: 700, maxRise: 350 },
    parachute: { ammo: 3, fallSpeed: 110, sideSpeed: 90 },
  },

  camera: {
    minZoom: 0.35,
    maxZoom: 2.5,
    startZoom: 1,
    zoomStep: 1.15, // per wheel notch
    smoothing: 10, // higher = snappier
  },

  // Remappable keys (KeyboardEvent.code values).
  keys: {
    left: ["ArrowLeft"],
    right: ["ArrowRight"],
    aimUp: ["ArrowUp"],
    aimDown: ["ArrowDown"],
    jump: ["Enter", "NumpadEnter"],
    backflip: ["Backspace"],
    fire: ["Space"],
    weapon1: ["Digit1"],
    weapon2: ["Digit2"],
    weapon3: ["Digit3"],
    weapon4: ["Digit4"],
    weapon5: ["Digit5"],
    weapon6: ["Digit6"],
    weapon7: ["Digit7"],
    weapon8: ["Digit8"],
    weapon9: ["Digit9"],
    weapon10: ["Digit0"],
    prevWeapon: ["KeyQ"],
    nextWeapon: ["KeyE"],
    fuse: ["KeyF"],
    switchBunny: ["Tab"],
    centerCamera: ["KeyC"],
  },
};

export type Config = typeof DEFAULT_CONFIG;
export type KeyAction = keyof Config["keys"];

const STORAGE_KEY = "crater.config.v1";

function deepMerge<T>(base: T, over: unknown): T {
  if (typeof base !== "object" || base === null || Array.isArray(base)) {
    return (over === undefined ? base : (over as T));
  }
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  if (over && typeof over === "object" && !Array.isArray(over)) {
    for (const [k, v] of Object.entries(over)) {
      if (k in out) out[k] = deepMerge(out[k], v);
    }
  }
  return out as T;
}

export function cloneConfig(c: Config): Config {
  return JSON.parse(JSON.stringify(c));
}

export function loadConfig(): Config {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return deepMerge(cloneConfig(DEFAULT_CONFIG), JSON.parse(raw));
  } catch {
    /* ignore broken storage */
  }
  return cloneConfig(DEFAULT_CONFIG);
}

export function mergeConfig(over: unknown): Config {
  return deepMerge(cloneConfig(DEFAULT_CONFIG), over);
}

export function saveConfig(c: Config) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(c));
}

export function resetConfig() {
  localStorage.removeItem(STORAGE_KEY);
}
