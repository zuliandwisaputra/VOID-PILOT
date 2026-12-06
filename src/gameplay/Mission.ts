import { Color, MathUtils, Vector3 } from 'three';
import { CELLS, DAMAGE, HORIZON, MISSION, PALETTE, SHIP } from '../config/constants';
import { Emitter } from '../core/Events';
import type { BurstOptions } from '../world/particles/Effects';
import type { World } from '../world/World';
import { resolveImpact } from './collisions';
import { gravityAccel, timeDilation } from './gravity';
import { HorizonSequence } from './HorizonSequence';

export type MissionStage = 'briefing' | 'flight' | 'dying' | 'failed' | 'horizon' | 'complete';
export type MissionPhase = 1 | 2 | 3;

export interface MissionEvents extends Record<string, unknown> {
  phase: MissionPhase;
  hit: { damage: number; destroyed: boolean };
  cell: { index: number; value: number };
  death: null;
  /** Ledakan susulan saat pesawat hancur (0..1 kekuatan). */
  secondary: number;
  horizon: null;
  complete: null;
}

const _prev = new Vector3();
const _toBH = new Vector3();
const _v = new Vector3();

// Opsi efek dibuat sekali (tanpa alokasi saat dipicu).
const SPARK_COLOR = new Color(1.0, 0.55, 0.22).multiplyScalar(6);
const ROCK_COLOR = new Color(0.55, 0.42, 0.32).multiplyScalar(1.6);
const CELL_COLOR = new Color(PALETTE.engine).multiplyScalar(2.6);
const FLASH_HIT = new Color(1, 0.7, 0.45);
const FLASH_CELL = new Color(PALETTE.engine).lerp(new Color(1, 1, 1), 0.3);
const EXPLOSION_CORE = new Color(1, 0.86, 0.62);
const EXPLOSION_SHOCK = new Color(1, 0.62, 0.3);
const SPARKS: BurstOptions = { count: 70, speedMin: 12, speedMax: 70, color: SPARK_COLOR, whiteMix: 0.6, sizeMin: 0.25, sizeMax: 0.7, lifeMin: 0.35, lifeMax: 1.1, drag: 1.8 };
const ROCKS: BurstOptions = { count: 140, speedMin: 6, speedMax: 38, color: ROCK_COLOR, whiteMix: 0.15, sizeMin: 0.5, sizeMax: 1.6, lifeMin: 1.2, lifeMax: 3.2, drag: 0.4 };
const CELL_BURST: BurstOptions = { count: 90, speedMin: 10, speedMax: 52, color: CELL_COLOR, whiteMix: 0.4, sizeMin: 0.2, sizeMax: 0.55, lifeMin: 0.4, lifeMax: 1.2, drag: 1.4 };
const EXPLOSION_FIRE: BurstOptions = { count: 800, speedMin: 18, speedMax: 210, color: new Color(1, 0.6, 0.25).multiplyScalar(6), whiteMix: 0.6, sizeMin: 0.3, sizeMax: 1.1, lifeMin: 0.7, lifeMax: 2.4, drag: 1.1 };
const EXPLOSION_DEBRIS: BurstOptions = { count: 260, speedMin: 20, speedMax: 120, color: new Color(1, 0.3, 0.08).multiplyScalar(3), whiteMix: 0.1, sizeMin: 0.2, sizeMax: 0.6, lifeMin: 2.5, lifeMax: 5, drag: 0.25 };
const EXPLOSION_EMBERS: BurstOptions = { count: 220, speedMin: 3, speedMax: 26, color: new Color(0.55, 0.32, 0.2).multiplyScalar(0.9), whiteMix: 0.05, sizeMin: 1.2, sizeMax: 3.2, lifeMin: 2.5, lifeMax: 6, drag: 0.6 };
const SECONDARY_FIRE: BurstOptions = { count: 160, speedMin: 8, speedMax: 70, color: new Color(1, 0.55, 0.2).multiplyScalar(5), whiteMix: 0.5, sizeMin: 0.25, sizeMax: 0.9, lifeMin: 0.4, lifeMax: 1.4, drag: 1.4 };
/** Ledakan susulan: waktu (detik setelah ledakan utama) & kekuatan. */
const SECONDARY_TIMES = [0.32, 0.78, 1.3, 1.95];
const SECONDARY_POWER = [0.8, 0.55, 0.7, 0.4];

/**
 * Logika misi: tahap (briefing → terbang → mati/horizon), fase berdasarkan
 * jarak ke KALA, gravitasi, tabrakan & hull, sel energi & data, jam misi
 * dengan dilatasi waktu. Tidak menyentuh DOM — GameScene meneruskan ke HUD.
 */
export class Mission extends Emitter<MissionEvents> {
  stage: MissionStage = 'briefing';
  phase: MissionPhase = 1;
  /** Jam misi (waktu pesawat, melambat karena dilatasi). */
  time = 0;
  /** Waktu nyata sejak terbang. */
  realTime = 0;
  distanceRs: number = MISSION.startDistanceRs;
  closestRs: number = MISSION.startDistanceRs;
  dilation = 1;
  gravity = 0;
  collisions = 0;
  /** Detik kebal tersisa setelah tabrakan. */
  invulnerable = 0;
  /** 0..1 kendali (berkurang di Fase 3). */
  controlScale = 1;
  /** Jarak permukaan asteroid terdekat di depan (m). */
  proximity = Infinity;
  /** Waktu sejak tahap saat ini dimulai. */
  stageTime = 0;
  /** Waktu nyata sejak masuk Fase 3. */
  phaseTime = 0;
  /** Sinematik event horizon (Fase 3 puncak). */
  readonly horizon: HorizonSequence;
  private secondaryIndex = 0;
  lastHitDamage = 0;
  /** Debug/tes: abaikan tabrakan. */
  god = false;

  constructor(private readonly world: World) {
    super();
    this.horizon = new HorizonSequence(world.ship, world.blackHole, world.rig);
  }

  /** Mulai ulang run: pesawat di titik awal, asteroid & sel direset. */
  reset(stage: MissionStage): void {
    this.stage = stage;
    this.stageTime = 0;
    this.phase = 1;
    this.time = 0;
    this.realTime = 0;
    this.distanceRs = this.closestRs = MISSION.startDistanceRs;
    this.collisions = 0;
    this.invulnerable = 0;
    this.controlScale = 1;
    this.proximity = Infinity;
    this.phaseTime = 0;
    this.secondaryIndex = 0;
    this.dilation = timeDilation(this.distanceRs);
    this.horizon.stop();
    this.world.asteroids.reset();
    this.world.cells.reset();
    this.world.effects.clear();
  }

  setStage(stage: MissionStage): void {
    this.stage = stage;
    this.stageTime = 0;
  }

  /** Sebelum ship.update: gravitasi & kendali. */
  preStep(dt: number): void {
    const { ship, blackHole } = this.world;
    _prev.copy(ship.position);
    this.distanceRs = blackHole.distanceRs(ship.position);
    this.gravity = gravityAccel(this.distanceRs);
    _toBH.copy(blackHole.position).sub(ship.position).normalize();
    ship.externalAccel.copy(_toBH).multiplyScalar(this.gravity);
    // Fase 3: kendali berkurang mendekati horizon, dan hidung pesawat
    // perlahan ditarik ke arah KALA (tidak bisa kabur).
    this.controlScale = this.phase === 3 ? MathUtils.lerp(0.35, 1, MathUtils.smoothstep(this.distanceRs, 1.6, MISSION.phase3DistanceRs)) : 1;
    if (this.phase === 3) ship.steerToward(_toBH, HORIZON.captureRate * (1 - this.controlScale), dt);
    // Menukik ke arah KALA terasa "ditarik": kecepatan bertambah.
    ship.assist = Math.max(0, ship.forward.dot(_toBH)) * this.gravity * 3.2;
  }

  /**
   * Setelah ship.update & world.update: tabrakan, sel, fase, jam.
   * `worldDt` = dt dunia (dilatasi/slow motion) untuk puing ledakan.
   */
  postStep(dt: number, worldDt = dt): void {
    this.stageTime += dt;
    const { ship, blackHole, asteroids, cells, effects, rig } = this.world;
    if (this.stage === 'dying' || this.stage === 'failed') {
      ship.wreck.update(worldDt, effects);
      this.secondaries();
      if (this.stage === 'dying' && this.stageTime > 2.6) this.setStage('failed');
      return;
    }
    if (this.stage !== 'flight') return;

    this.realTime += dt;
    this.distanceRs = blackHole.distanceRs(ship.position);
    this.closestRs = Math.min(this.closestRs, this.distanceRs);
    this.dilation = timeDilation(this.distanceRs);
    this.time += dt * this.dilation;
    this.invulnerable = Math.max(0, this.invulnerable - dt);

    // ── Fase (hanya maju) ───────────────────────────────────────────────
    const phase: MissionPhase = this.distanceRs < MISSION.phase3DistanceRs ? 3 : this.distanceRs < MISSION.phase2DistanceRs ? 2 : 1;
    if (phase > this.phase) {
      this.phase = phase;
      this.emit('phase', phase);
    }
    if (this.phase === 3) this.phaseTime += dt;
    rig.rumble = this.phase >= 2 ? MathUtils.clamp((this.gravity - 6) / 36, 0, 1) : 0;

    // ── Tabrakan asteroid ───────────────────────────────────────────────
    const hit = this.god ? null : asteroids.collide(_prev, ship.position, SHIP.radius);
    if (hit && this.invulnerable <= 0) {
      const r = resolveImpact(ship, hit);
      ship.hull = Math.max(0, ship.hull - r.damage);
      this.collisions++;
      this.lastHitDamage = r.damage;
      this.invulnerable = DAMAGE.invulnerable;
      rig.addTrauma(0.45 + r.damage * 1.6);
      SPARKS.inherit = hit.velocity;
      SPARKS.direction = r.normal;
      SPARKS.spread = 0.55;
      effects.burst(r.point, SPARKS);
      effects.flash(r.point, FLASH_HIT, 14 + r.damage * 40, 6, 0.35);
      if (r.destroyed) {
        ROCKS.inherit = hit.velocity;
        ROCKS.count = Math.round(60 + hit.radius * 18);
        effects.burst(hit.center, ROCKS);
        asteroids.destroy(hit);
      }
      this.emit('hit', { damage: r.damage, destroyed: r.destroyed });
      if (ship.hull <= 0) {
        this.explode();
        return;
      }
    } else if (hit) {
      // Masih kebal: cukup dorong keluar supaya tidak menembus batu.
      _v.subVectors(ship.position, hit.center).normalize();
      ship.position.copy(hit.center).addScaledVector(_v, hit.radius + SHIP.radius + 0.5);
    }
    this.proximity = asteroids.nearestAhead(ship.position, ship.forward, 400);

    // ── Sel energi ──────────────────────────────────────────────────────
    const ci = cells.pickup(_prev, ship.position, CELLS.pickupRadius);
    if (ci >= 0) {
      ship.energy = Math.min(1, ship.energy + CELLS.energy);
      const p = cells.positions[ci];
      CELL_BURST.inherit = undefined;
      effects.burst(p, CELL_BURST);
      effects.flash(p, FLASH_CELL, 16, 2.2, 0.45);
      effects.shockwave(p, FLASH_CELL, 26, 0.6);
      this.emit('cell', { index: ci, value: cells.values[ci] });
    }

    // ── Batas tanpa kembali: sinematik event horizon mengambil alih ─────
    if (this.distanceRs < HORIZON.cinematicRs || (this.phase === 3 && this.phaseTime > HORIZON.failsafeSeconds)) this.beginHorizon();
  }

  /** Mulai sinematik event horizon. */
  beginHorizon(): void {
    if (this.stage !== 'flight') return;
    this.phase = 3;
    this.setStage('horizon');
    this.world.ship.boosting = false;
    this.horizon.start();
    this.emit('horizon', null);
  }

  /**
   * Tahap horizon: skrip menggerakkan pesawat (dipanggil sebelum kamera &
   * dunia di-update). Jam misi melambat mengikuti dilatasi waktu.
   */
  stepHorizon(dt: number): void {
    if (this.stage !== 'horizon') return;
    this.stageTime += dt;
    this.realTime += dt;
    const h = this.horizon;
    h.update(dt);
    this.distanceRs = h.distanceRs;
    this.closestRs = Math.min(this.closestRs, this.distanceRs);
    this.dilation = h.dilation;
    this.time += dt * this.dilation;
    this.world.rig.rumble = h.rumble;
    if (h.done) {
      this.setStage('complete');
      this.emit('complete', null);
    }
  }

  /** Ledakan susulan dari puing terbesar. */
  private secondaries(): void {
    const { effects, ship } = this.world;
    while (this.secondaryIndex < SECONDARY_TIMES.length && this.stageTime >= SECONDARY_TIMES[this.secondaryIndex]) {
      const i = this.secondaryIndex++;
      const power = SECONDARY_POWER[i];
      const p = ship.wreck.piecePosition(i, _v);
      SECONDARY_FIRE.count = Math.round(90 + power * 120);
      effects.burst(p, SECONDARY_FIRE);
      effects.flash(p, EXPLOSION_CORE, 10 + power * 16, 2.2, 0.45);
      effects.shockwave(p, EXPLOSION_SHOCK, 50 + power * 90, 0.9);
      effects.lightFlash(p, EXPLOSION_SHOCK, 1200 * power, 0.7);
      this.world.rig.addTrauma(0.25 * power);
      this.emit('secondary', power);
    }
  }

  /** Hull habis: pesawat meledak. */
  private explode(): void {
    const { ship, effects, rig } = this.world;
    this.setStage('dying');
    this.secondaryIndex = 0;
    ship.breakApart();
    const p = ship.position;
    EXPLOSION_FIRE.inherit = ship.velocity;
    effects.burst(p, EXPLOSION_FIRE);
    EXPLOSION_DEBRIS.inherit = ship.velocity;
    effects.burst(p, EXPLOSION_DEBRIS);
    EXPLOSION_EMBERS.inherit = ship.velocity;
    effects.burst(p, EXPLOSION_EMBERS);
    effects.flash(p, EXPLOSION_CORE, 30, 3, 0.9);
    effects.shockwave(p, EXPLOSION_SHOCK, 320, 1.9);
    effects.lightFlash(p, EXPLOSION_SHOCK, 5000, 1.8);
    rig.addTrauma(1);
    ship.velocity.multiplyScalar(0.15);
    ship.speed = ship.targetSpeed = 0;
    this.emit('death', null);
  }
}
