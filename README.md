# Drone Interceptor

A from-scratch drone interceptor software stack with a complete simulation, plus a hardware architecture document. Built with pure Node.js (no external npm packages).

## Overview

This project implements the core software architecture of a counter-UAS (C-UAS) interceptor system:

```
Observe -> Coordinate -> Decide
```

- **Observe**: Multi-sensor detection (radar, RF/SIGINT, EO/IR, acoustic)
- **Coordinate**: Multi-sensor track de-duplication and association
- **Decide**: Threat scoring, operator authorization, effector assignment

It also includes:
- A **simulation** (`node src/simulate.js`) that runs a scenario with rogue, hostile, cooperative, and bird targets.
- An automated **test suite** (`node test/test.js`) — 11/11 passing.
- A **hardware architecture** document (`hardware.md` → `hardware.pdf`).

## Repository Structure

```
.
├── src/
│   ├── simulate.js          # Complete software stack + simulation runner
│   ├── types.js             # Constants, event names, classes
│   ├── sensors/
│   │   └── base-sensor.js   # Base sensor class (detection engine)
│   └── (other sensor classes inline in simulate.js)
├── test/
│   └── test.js              # Automated test suite
├── hardware.md              # Hardware architecture document
├── hardware.pdf             # Hardware architecture PDF (generated)
└── hardware.tex             # LaTeX source (for regeneration)
```

> Note: sensor classes (RadarSensor, RFSensor, EOIRSensor, AcousticSensor) are defined inline in `src/simulate.js` for simplicity.

## Quick Start

### Run the simulation

```bash
node src/simulate.js
```

Expected behavior:
- The **hostile** drone and **rogue** drone trigger engagement requests.
- They are authorized (via C2 policy auto-authorization) and their interceptors neutralize them.
- The **cooperative** drone is correctly ignored.
- The **bird** (false alarm) is correctly ignored.

### Run the tests

```bash
node test/test.js
```

### Expected test output

```
PASS: simulation starts
PASS: hostile drone triggers engagement request
PASS: rogue drone triggers engagement request
PASS: hostile engagement authorized
PASS: rogue engagement authorized
PASS: hostile target neutralized
PASS: rogue target neutralized
PASS: cooperative drone is NOT engaged (correct)
PASS: bird is NOT engaged (correct)
PASS: launch count is 2
PASS: no denials expected

11 passed, 0 failed
```

## Architecture

### Detection Layer (Sensors)

Sensors implement a common interface: `detect(targets, timestamp)` returns an array of raw detections:

```js
{
  id, sensorId, sensorType,
  targetId, position: {x, y, z},
  velocity: {x, y, z},
  confidence,
  timestamp,
  rawClass,      // DRONE_CLASS of the target
  sizeClass,     // GROUP_CLASS
  rfFingerprint, linkType,  // RF-specific info
}
```

Sensor behaviors (simulated):
- Radar: limited angular FOV (120°), high detection rate (0.9).
- RF/SIGINT: omni-directional; skips `rfSilent` targets (pre-programmed drones).
- EO/IR: 40° FOV, shorter range (2000 m), boosts confidence on fusion.
- Acoustic: short range (800 m), detects only drones with acoustic signature.

### Detector (Coordinate)

`MultiSensorDetector.tick(targets, timestamp)`:
1. Collects detections from all sensors.
2. De-duplicates per target (keeps highest-confidence detection).
3. Associates detections with existing tracks or spawns new tracks (targetId keyed).
4. Prunes tracks with no update for >6 ticks.

### Fusion (Kalman-style smoothing)

`FusionCenter.processDetections(detections, timestamp)`:
- Smooths position/velocity with blend factor 0.35.
- Increases confidence by 0.04 per update; adds multi-sensor bonus (up to +0.15).
- Prunes tracks with no update for >6 ticks.

`classifyThreat(track)` computes a score 0–100:

```js
let score = track.confidence * 30;
score += classWeight[track.droneClass];   // hostile:40, rogue:25, cooperative:5, bird:-30, unknown:15
score += sensorCount * 5;
score += min(10, updateCount * 1);
```

Engagement is requested when `score >= THREAT_ENGAGE_MIN * 100` (0.70 * 100 = 70).

### Decision Engine

- Emits `ENGAGE_REQUEST` for tracks above threshold.
- C2 policy auto-authorizes: score >= 90 → `kinetic_ram`; 70 ≤ score < 90 → `net_capture`.
- `authorize(trackId, effector)` returns the decision and emits `ENGAGE_AUTHORIZED`.
- Interceptor manager launches the effector (net capture or kinetic ram).

### Interceptor Manager

- Maintains a pool of launchers (default 2).
- `requestLaunch(trackId, effector)` assigns an idle launcher, emits `INTERCEPTOR_LAUNCH`, and after ~0.5–1.3 s (simulated) marks the target neutralized and emits `TARGET_NEUTRALIZED`.

## Dependencies

None — pure Node.js built-ins (`events`).

## Requirements

- Node.js v18 or later (for `Set`, template literals, etc.)
- Linux / Android / macOS (Termux compatible)

## License

Unlicensed / public domain (for research use).

---

## Appendix: Key Constants

| Constant | Value | Meaning |
|----------|-------|---------|
| `THREAT_ENGAGE_MIN` | 0.70 | Minimum threat score to request engagement |
| `AUTO_AUTHORIZE_SCORE` | 90 | Auto-authorize threshold |
| Track prune timeout | 6 ticks | A track with no update for 6 ticks is removed |
| Radar FOV | 120° | Limited angular coverage |
| Detection rates | 0.6–0.9 | Per-sensor detection probabilities |
| Blend factor (fusion) | 0.35 | Kalman-like smoothing weight |

---

**End of README**
