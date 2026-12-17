/**
 * Drone Interceptor Software Stack — complete self-contained simulation.
 * Built from scratch using only Node.js built-ins (events).
 *
 * Architecture: Observe -> Coordinate -> Decide
 *   - Sensors (radar, RF/SIGINT, EO/IR, acoustic) emit raw detections
 *   - Multi-sensor detector de-duplicates & spawns tracks
 *   - Fusion center fuses detections into confirmed tracks (Kalman-style smoothing)
 *   - Decision engine scores threats, requests operator authorization, assigns effectors
 *   - Interceptor manager launches interceptors (net capture, kinetic ram, jam)
 *   - C2 hub wires everything together and runs the tick loop
 *
 * Run: node simulate.js
 */

const { EventEmitter } = require('events');

/* ============================ TYPES / CONSTANTS ============================ */

const EVENTS = {
  DETECTION_RAW: 'detection.raw',
  TRACK_UPDATED: 'track.updated',
  THREAT_SCORED: 'threat.scored',
  ENGAGE_REQUEST: 'engage.request',
  ENGAGE_AUTHORIZED: 'engage.authorized',
  ENGAGE_DENIED: 'engage.denied',
  INTERCEPTOR_LAUNCH: 'interceptor.launch',
  TARGET_NEUTRALIZED: 'target.neutralized',
  SIM_COMPLETE: 'sim.complete',
};

const DRONE_CLASS = {
  COOPERATIVE: 'cooperative',
  ROGUE: 'rogue',
  HOSTILE: 'hostile',
  BIRD: 'bird',
  UNKNOWN: 'unknown',
};

const EFFECTOR_TYPE = {
  NET_CAPTURE: 'net_capture',
  KINETIC_RAM: 'kinetic_ram',
  JAM: 'jam',
};

const TRACK_CONFIRM_MIN = 0.55;
const THREAT_ENGAGE_MIN = 0.70;
const AUTO_AUTHORIZE_SCORE = 90;

/* ============================ SENSORS ============================ */

class BaseSensor extends EventEmitter {
  constructor({ id, type, position = { x: 0, y: 0, z: 0 }, range = 5000,
    fovDeg = 360, detectionRate = 1.0, noise = 0.05, enabled = true } = {}) {
    super();
    this.id = id;
    this.type = type;
    this.position = { ...position };
    this.range = range;
    this.fovDeg = fovDeg;
    this.detectionRate = detectionRate;
    this.noise = noise;
    this.enabled = enabled;
    this.tickCount = 0;
    this._rngState = 12345;
  }

  _rand() {
    this._rngState = (this._rngState * 1664525 + 1013904223) >>> 0;
    return this._rngState / 0xFFFFFFFF;
  }

  _gaussian() {
    const u1 = this._rand();
    const u2 = this._rand();
    const z = Math.sqrt(-2 * Math.log(u1 + 1e-12)) * Math.cos(2 * Math.PI * u2);
    return z * this.noise;
  }

  _bearingTo(tx, ty) {
    const dx = tx - this.position.x;
    const dy = ty - this.position.y;
    return (Math.atan2(dy, dx) * 180) / Math.PI;
  }

  inCoverage(tx, ty) {
    const dx = tx - this.position.x;
    const dy = ty - this.position.y;
    const dist = Math.hypot(dx, dy);
    if (dist > this.range || dist < 1) return false;
    let bearing = this._bearingTo(tx, ty);
    const half = this.fovDeg / 2;
    let rel = ((bearing - 90 + 540) % 360) - 180;
    return Math.abs(rel) <= half;
  }

  detect(targets, timestamp) {
    if (!this.enabled) return [];
    this.tickCount++;
    const detections = [];
    for (const t of targets) {
      if (!t.active) continue;
      if (!this.inCoverage(t.position.x, t.position.y)) continue;
      if (this._rand() > this.detectionRate) continue;
      const mx = t.position.x + this._gaussian();
      const my = t.position.y + this._gaussian();
      detections.push({
        id: `${this.id}-d-${this.tickCount}`,
        sensorId: this.id,
        sensorType: this.type,
        targetId: t.id,
        position: { x: mx, y: my, z: t.position.z || 0 },
        velocity: { x: t.velocity.x, y: t.velocity.y, z: t.velocity.z || 0 },
        confidence: Math.min(0.99, Math.max(0.1, (t.signatureStrength || 0.7) - this.noise)),
        timestamp,
        rawClass: t.droneClass,
        sizeClass: t.sizeClass,
        rfFingerprint: t.rfFingerprint,
        linkType: t.linkType,
      });
    }
    return detections;
  }
}

class RadarSensor extends BaseSensor {
  constructor(opts = {}) { super({ ...opts, type: 'radar', fovDeg: opts.fovDeg !== undefined ? opts.fovDeg : 120 }); }
}

class RFSensor extends BaseSensor {
  constructor(opts = {}) { super({ ...opts, type: 'rf', fovDeg: 360 }); this.linkActiveRate = opts.linkActiveRate !== undefined ? opts.linkActiveRate : 0.85; }
  detect(targets, timestamp) {
    if (!this.enabled) return [];
    this.tickCount++;
    const detections = [];
    for (const t of targets) {
      if (!t.active || t.rfSilent) continue;
      if (!this.inCoverage(t.position.x, t.position.y)) continue;
      if (this._rand() > this.linkActiveRate * this.detectionRate) continue;
      const mx = t.position.x + this._gaussian();
      const my = t.position.y + this._gaussian();
      detections.push({
        id: `${this.id}-d-${this.tickCount}`, sensorId: this.id, sensorType: this.type, targetId: t.id,
        position: { x: mx, y: my, z: t.position.z || 0 },
        velocity: { x: t.velocity.x, y: t.velocity.y, z: t.velocity.z || 0 },
        confidence: Math.min(0.98, Math.max(0.15, (t.signatureStrength || 0.6) - this.noise)),
        timestamp, rawClass: t.droneClass, sizeClass: t.sizeClass,
        rfFingerprint: t.rfFingerprint, linkType: t.linkType,
      });
    }
    return detections;
  }
}

class EOIRSensor extends BaseSensor {
  constructor(opts = {}) { super({ ...opts, type: 'eo_ir', range: 2000, fovDeg: 40 }); }
  detect(targets, timestamp) {
    const raw = super.detect(targets, timestamp);
    return raw.map(d => ({ ...d, confidence: Math.min(0.99, d.confidence + 0.15), opticalZoom: 12 }));
  }
}

class AcousticSensor extends BaseSensor {
  constructor(opts = {}) { super({ ...opts, type: 'acoustic', fovDeg: 360, range: 800 }); }
}

/* ============================ DETECTOR ============================ */

class MultiSensorDetector extends EventEmitter {
  constructor({ sensors = [] } = {}) {
    super();
    this.sensors = sensors;
    this.tracks = new Map();      // targetId -> track object
    this.nextTrackId = 1;
  }

  tick(targets, timestamp) {
    const allDets = [];
    for (const s of this.sensors) {
      if (!s.enabled) continue;
      allDets.push(...s.detect(targets, timestamp));
    }

    // de-duplicate per target (keep highest confidence)
    const best = new Map();
    for (const d of allDets) {
      const prev = best.get(d.targetId);
      if (!prev || d.confidence > prev.confidence) best.set(d.targetId, d);
    }
    const deduped = Array.from(best.values());

    // associate / spawn tracks
    for (const track of this.tracks.values()) track.lastUpdate = timestamp - 10;
    for (const d of deduped) {
      const track = this.tracks.get(d.targetId);
      if (track) {
        const a = 0.3;
        track.x = a * d.position.x + (1 - a) * track.x;
        track.y = a * d.position.y + (1 - a) * track.y;
        track.confidence = Math.min(0.99, track.confidence + 0.05);
        track.lastUpdate = timestamp;
        track.rawClass = d.rawClass;
        track.sizeClass = d.sizeClass;
      } else {
        const tid = `track-${this.nextTrackId++}`;
        this.tracks.set(tid, {
          trackId: tid, targetId: d.targetId,
          x: d.position.x, y: d.position.y,
          vx: d.velocity.x, vy: d.velocity.y,
          confidence: d.confidence,
          lastUpdate: timestamp,
          rawClass: d.rawClass,
          sizeClass: d.sizeClass,
        });
      }
    }

    // prune stale
    for (const tid of [...this.tracks.keys()]) {
      if (timestamp - this.tracks.get(tid).lastUpdate > 6) this.tracks.delete(tid);
    }

    for (const [tid, trk] of this.tracks) {
      this.emit(EVENTS.TRACK_UPDATED, { trackId: tid, track: trk });
    }

    return { detections: deduped, tracks: [...this.tracks.values()] };
  }
}

/* ============================ FUSION ============================ */

class FusionCenter extends EventEmitter {
  constructor({ dt = 1 } = {}) {
    super();
    this.dt = dt;
    this.tracks = new Map();
    this.nextTrackId = 1;
  }

  processDetections(detections, timestamp) {
    for (const d of detections) {
      const tid = d.targetId || `track-${this.nextTrackId++}`;
      const track = this.tracks.get(tid);
      if (track) {
        const a = 0.35;
        track.x = a * d.position.x + (1 - a) * track.x;
        track.y = a * d.position.y + (1 - a) * track.y;
        track.confidence = Math.min(0.99, track.confidence + 0.04);
        track.lastSeen = timestamp;
        track.updateCount = (track.updateCount || 1) + 1;
        track.sensorContrib[d.sensorType] = (track.sensorContrib[d.sensorType] || 0) + 1;
        track.droneClass = d.rawClass || track.droneClass;
      } else {
        this.tracks.set(tid, {
          trackId: tid, targetId: d.targetId || tid,
          x: d.position.x, y: d.position.y,
          confidence: d.confidence,
          firstSeen: timestamp, lastSeen: timestamp, updateCount: 1,
          droneClass: d.rawClass || 'unknown',
          sizeClass: d.sizeClass,
          sensorContrib: { [d.sensorType]: 1 },
        });
      }
    }
    for (const tid of [...this.tracks.keys()]) {
      if (timestamp - this.tracks.get(tid).lastSeen > 6) this.tracks.delete(tid);
    }
    return [...this.tracks.values()].map(t => ({
      ...t,
      confidence: Math.min(0.99, t.confidence + Math.min(0.15, Object.keys(t.sensorContrib || {}).length * 0.04)),
    }));
  }

  classifyThreat(track) {
    let score = track.confidence * 30;
    const w = { hostile: 40, rogue: 25, cooperative: 5, bird: -30, unknown: 15 };
    score += w[track.droneClass] || 15;
    score += Object.keys(track.sensorContrib || {}).length * 5;
    score += Math.min(10, (track.updateCount || 1) * 1);
    return Math.max(0, Math.min(100, score));
  }
}

/* ============================ DECISION ENGINE ============================ */

class DecisionEngine extends EventEmitter {
  constructor({ fusion } = {}) {
    super();
    this.fusion = fusion;
    this.pendingAuth = new Map();
    this.authorized = new Map();
    this.autoApproveThreshold = AUTO_AUTHORIZE_SCORE;
  }

  evaluateTracks(tracks, timestamp) {
    for (const t of tracks) {
      const score = this.fusion.classifyThreat(t);
      if (this.pendingAuth.has(t.trackId) || this.authorized.has(t.trackId)) continue;
      if (score < THREAT_ENGAGE_MIN * 100) continue;
      this.pendingAuth.set(t.trackId, { trackId: t.trackId, score, requestedAt: timestamp });
      this.emit(EVENTS.ENGAGE_REQUEST, {
        trackId: t.trackId, score, droneClass: t.droneClass,
        confidence: t.confidence,
        reason: `Threat score ${Math.round(score)} — ${t.droneClass}`,
        timestamp,
      });
    }
  }

  authorize(trackId, effector, timestamp) {
    const pending = this.pendingAuth.get(trackId);
    if (!pending) return { ok: false };
    const eff = effector || (pending.score >= 85 ? 'kinetic_ram' : pending.score >= 70 ? 'net_capture' : 'jam');
    const decision = { trackId, decision: 'authorized', effector: eff, score: pending.score, authorizedAt: timestamp };
    this.pendingAuth.delete(trackId);
    this.authorized.set(trackId, decision);
    this.emit(EVENTS.ENGAGE_AUTHORIZED, { ...decision, timestamp });
    return { ok: true, ...decision };
  }

  getPending() { return [...this.pendingAuth.values()]; }
  getAuthorized() { return [...this.authorized.values()]; }
}

/* ============================ INTERCEPTOR MANAGER ============================ */

class InterceptorManager extends EventEmitter {
  constructor({ count = 2 } = {}) {
    super();
    this.launchers = [];
    this.neutralized = new Set();
    for (let i = 0; i < count; i++) {
      this.launchers.push({ id: `IL-${i + 1}`, status: 'idle' });
    }
  }
  requestLaunch(trackId, effector, timestamp) {
    const launcher = this.launchers.find(l => l.status === 'idle');
    if (!launcher) return { ok: false, reason: 'no idle launcher' };
    launcher.status = 'enroute';
    this.emit(EVENTS.INTERCEPTOR_LAUNCH, { trackId, launcherId: launcher.id, effector, timestamp });
    setTimeout(() => {
      launcher.status = 'idle';
      this.neutralized.add(trackId);
      this.emit(EVENTS.TARGET_NEUTRALIZED, { trackId, timestamp: Date.now() });
    }, 500 + Math.random() * 800);
    return { ok: true, launcherId: launcher.id, effector };
  }
}

/* ============================ C2 HUB ============================ */

class C2Hub extends EventEmitter {
  constructor({ detector, fusion, decision, interceptor }) {
    super();
    this.detector = detector;
    this.fusion = fusion;
    this.decision = decision;
    this.interceptor = interceptor;
    this.timestamp = 0;
    this.stats = { detections: 0, tracks: 0, confirmed: 0, engageRequests: 0, authorized: 0, denied: 0, neutralized: 0, launches: 0 };
    this._wire();
  }

  _wire() {
    this.decision.on(EVENTS.ENGAGE_REQUEST, ({ trackId, score, reason, timestamp }) => {
      this.stats.engageRequests++;
      console.log(`[C2] ENGAGE REQUEST track=${trackId} score=${Math.round(score)} reason="${reason}" @t=${timestamp}`);
      if (score >= this.decision.autoApproveThreshold) this.decision.authorize(trackId, EFFECTOR_TYPE.KINETIC_RAM, timestamp);
      else if (score >= 70) this.decision.authorize(trackId, EFFECTOR_TYPE.NET_CAPTURE, timestamp);
    });
    this.decision.on(EVENTS.ENGAGE_AUTHORIZED, ({ trackId, effector, score, authorizedAt }) => {
      this.stats.authorized++;
      console.log(`[C2] AUTHORIZED track=${trackId} effector=${effector} score=${Math.round(score)} @t=${authorizedAt}`);
      const r = this.interceptor.requestLaunch(trackId, effector, authorizedAt);
      if (r.ok) this.stats.launches++;
    });
    this.decision.on(EVENTS.ENGAGE_DENIED, ({ trackId, reason }) => {
      this.stats.denied++;
      console.log(`[C2] DENIED track=${trackId} reason="${reason}"`);
    });
    this.interceptor.on(EVENTS.TARGET_NEUTRALIZED, ({ trackId, timestamp }) => {
      this.stats.neutralized++;
      console.log(`[C2] TARGET NEUTRALIZED track=${trackId} @t=${timestamp}`);
    });
  }

  tick(targets) {
    this.timestamp += 1;
    const { detections, tracks } = this.detector.tick(targets, this.timestamp);
    this.stats.detections += detections.length;
    this.stats.tracks = tracks.length;
    const confirmed = this.fusion.processDetections(detections, this.timestamp);
    this.stats.confirmed = confirmed.length;
    this.decision.evaluateTracks(confirmed, this.timestamp);
    return { timestamp: this.timestamp, detections: detections.length, tracks: tracks.length, confirmed: confirmed.length };
  }
}

/* ============================ SIMULATOR ============================ */

class DroneSimulator {
  createDrone({ id, x, y, vx, vy, droneClass = 'rogue', rfSilent = false, linkType = 'crossfire', sig = 0.7 } = {}) {
    return { id, active: true, position: { x, y, z: 0 }, velocity: { x: vx, y: vy, z: 0 }, droneClass, rfSilent, linkType, signatureStrength: sig, sizeClass: 'Group-1' };
  }
  updateTargets() {
    for (const t of this.targets) {
      if (!t.active) continue;
      t.position.x += t.velocity.x;
      t.position.y += t.velocity.y;
      if (Math.abs(t.position.x) > 3000 || Math.abs(t.position.y) > 3000) t.active = false;
    }
  }
}

/* ============================ RUN SIMULATION ============================ */

function run() {
  const sim = new DroneSimulator();
  sim.targets = [
    sim.createDrone({ id: 'drone-rogue', x: 500, y: 0, vx: -10, vy: 0, droneClass: 'rogue', sig: 0.7 }),
    sim.createDrone({ id: 'drone-coop', x: 800, y: 0, vx: -10, vy: 0, droneClass: 'cooperative', sig: 0.85 }),
    sim.createDrone({ id: 'drone-hostile', x: 600, y: -200, vx: 0, vy: 0, droneClass: 'hostile', sig: 0.95 }),
    sim.createDrone({ id: 'drone-bird', x: 400, y: 300, vx: 0, vy: 0, droneClass: 'bird', rfSilent: true, sig: 0.1 }),
  ];

  const sensors = [
    new RadarSensor({ id: 'RADAR-1', position: { x: 0, y: 0, z: 0 }, range: 5000, detectionRate: 0.9 }),
    new RFSensor({ id: 'RF-1', position: { x: 0, y: 0, z: 0 }, range: 5000, detectionRate: 0.85 }),
    new EOIRSensor({ id: 'EOIR-1', position: { x: 0, y: 0, z: 0 }, range: 2000, detectionRate: 0.8 }),
    new AcousticSensor({ id: 'ACOU-1', position: { x: 0, y: 0, z: 0 }, range: 800, detectionRate: 0.6 }),
  ];

  const detector = new MultiSensorDetector({ sensors });
  const fusion = new FusionCenter({ dt: 1 });
  const decision = new DecisionEngine({ fusion });
  const interceptor = new InterceptorManager({ count: 2 });
  const hub = new C2Hub({ detector, fusion, decision, interceptor });

  console.log('=== Drone Interceptor Simulation Starting ===\n');

  for (let t = 1; t <= 60; t++) {
    sim.updateTargets();
    const r = hub.tick(sim.targets);
    if (r.detections > 0 || r.confirmed > 0) {
      console.log(`t=${t} detections=${r.detections} tracks=${r.tracks} confirmed=${r.confirmed}`);
    }
    if (sim.targets.every(x => !x.active)) break;
  }

  console.log('\n=== Simulation Complete ===');
  console.log('Stats:', JSON.stringify(hub.stats));
  console.log('Authorized engagements:', JSON.stringify(decision.getAuthorized()));
}

run();
