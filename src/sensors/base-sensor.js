/**
 * BaseSensor — abstract base class for all sensors.
 * Emits raw detections. Runs on a fixed tick interval against targets in coverage.
 */

const { EventEmitter } = require('events');
const { SENSOR_TYPE } = require('../types');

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

  /** Produce detections for all targets within coverage this tick. */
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
      const mz = (t.position.z || 0) + this._gaussian() * 0.5;
      const mvx = t.velocity.x + this._gaussian() * 0.2;
      const mvy = t.velocity.y + this._gaussian() * 0.2;

      detections.push({
        id: `${this.id}-d-${this.tickCount}`,
        sensorId: this.id,
        sensorType: this.type,
        targetId: t.id,
        position: { x: mx, y: my, z: mz },
        velocity: { x: mvx, y: mvy, z: t.velocity.z || 0 },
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

  toJSON() {
    return { id: this.id, type: this.type, position: this.position, enabled: this.enabled };
  }
}

module.exports = BaseSensor;
