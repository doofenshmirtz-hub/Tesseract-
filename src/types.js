/**
 * Shared types, constants, and event names for the drone interceptor system.
 * Pure Node.js built-ins only — no external dependencies.
 */

const EVENTS = {
  DETECTION_RAW: 'detection.raw',
  TRACK_UPDATED: 'track.updated',
  TRACK_LOST: 'track.lost',
  THREAT_SCORED: 'threat.scored',
  ENGAGE_REQUEST: 'engage.request',
  ENGAGE_AUTHORIZED: 'engage.authorized',
  ENGAGE_DENIED: 'engage.denied',
  INTERCEPTOR_LAUNCH: 'interceptor.launch',
  INTERCEPTOR_STATUS: 'interceptor.status',
  TARGET_NEUTRALIZED: 'target.neutralized',
  SIM_TICK: 'sim.tick',
  SIM_COMPLETE: 'sim.complete',
};

const SENSOR_TYPE = {
  RADAR: 'radar',
  RF: 'rf',
  EO_IR: 'eo_ir',
  ACOUSTIC: 'acoustic',
  ODID: 'odid',
};

const DRONE_CLASS = {
  COOPERATIVE: 'cooperative',
  ROGUE: 'rogue',
  HOSTILE: 'hostile',
  BIRD: 'bird',
  UNKNOWN: 'unknown',
};

const ENGAGEMENT_STATE = {
  DETECTED: 'detected',
  TRACKED: 'tracked',
  IDENTIFIED: 'identified',
  AUTHORIZED: 'authorized',
  INTERCEPTING: 'intercepting',
  NEUTRALIZED: 'neutralized',
  LOST: 'lost',
};

const EFFECTOR_TYPE = {
  NET_CAPTURE: 'net_capture',
  KINETIC_RAM: 'kinetic_ram',
  JAM: 'jam',
};

// Confidence thresholds
const DETECT_CONF_MIN = 0.30;
const TRACK_CONFIRM_MIN = 0.55;
const THREAT_ENGAGE_MIN = 0.70;
const AUTO_AUTHORIZE_SCORE = 90;

const GROUP_CLASS = {
  GROUP_1: 'Group-1',   // < 20 kg
  GROUP_2: 'Group-2',   // 21-55 kg
  GROUP_3: 'Group-3',   // > 55 kg
};

module.exports = {
  EVENTS, SENSOR_TYPE, DRONE_CLASS, ENGAGEMENT_STATE, EFFECTOR_TYPE,
  DETECT_CONF_MIN, TRACK_CONFIRM_MIN, THREAT_ENGAGE_MIN, AUTO_AUTHORIZE_SCORE,
  GROUP_CLASS,
};
