# Drone Interceptor — Hardware Architecture

## Date: 2026-12-17
## Author: Claude Code (Claude Code)

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Sensing Layer](#2-sensing-layer)
   - [2.1 Radar](#21-radar)
   - [2.2 RF / SIGINT](#22-rf-sigint)
   - [2.3 EO/IR PTZ Camera](#23-eo-ir-ptz-camera)
   - [2.4 Acoustic Array](#24-acoustic-array)
   - [2.5 Open Drone ID Receiver](#25-open-drone-id-receiver)
3. [Edge & C2 Hardware](#3-edge--c2-hardware)
   - [3.1 Edge Processing Unit](#31-edge-processing-unit)
   - [3.2 C2 Console](#32-c2-console)
   - [3.3 Communications Backhaul](#33-communications-backhaul)
4. [Interceptor Drone](#4-interceptor-drone)
   - [4.1 Multi-Rotor Interceptor](#41-multi-rotor-interceptor)
   - [4.2 Jet / Fixed-Wing Interceptor](#42-jet-fixed-wing-interceptor)
5. [Effector (Defeat Layer)](#5-effector-defeat-layer)
6. [Power & Thermal](#6-power--thermal)
7. [Mechanical Integration](#7-mechanical-integration)
8. [Hardware → Software Mapping](#8-hardware--software-mapping)
9. [Reference Starter System](#9-reference-starter-system)
10. [Safety & Regulatory Notes](#10-safety--regulatory-notes)

---

## 1. System Overview

A drone interceptor system is a **layered pipeline** from detection to defeat:

```
+--------------+     +------------------+     +----------------+     +--------------+
| SENSORS      | --> | EDGE PROCESSING  | --> | C2 CONSOLE     | --> | INTERCEPTOR  |
| (Radar/RF/EO  |     | UNIT (Jetson)    |     | (Operator)     |     | DRONE        |
|  IR/Acoustic) |     |                 |     |                |     | (Interceptor)|
+--------------+     +------------------+     +----------------+     +--------------+
      |                   |                   |                   |
  DETECTION          FUSION/TRACK        ENGAGE REQUEST        NET / RAM / JAM
```

Each layer has distinct hardware requirements and software counterparts. See sections below.

---

## 2. Sensing Layer

The **sensing layer** is the "Observe" phase. Multiple redundant sensors cover each other's failure modes.

### 2.1 Radar

**Role:** Primary long-range detection. Uses pulse-Doppler to detect small, low-RCS targets at 2–10+ km, day/night, in moderate weather.

| Subsystem | Spec / Example |
|-----------|----------------|
| Radar unit | Fortem TrueView R30 (long-range) / R20 (compact) |
| Antenna | Phased-array (360°) or mechanically rotating |
| Transmitter | Klystron or solid-state SSPA, 200–500 W peak |
| Receiver | Low-noise amplifier chain, I/Q output |
| Signal chain | ADC (12–14 bit) → FPGA/GPU pulse-Doppler processing |
| Mount | Fixed perimeter or pan-tilt |

**Software mapping:** `RadarSensor` — emits `{position, velocity, confidence}` detections. Radar sees everything including birds; that's why RF and EO/IR are needed as complementary sensors.

### 2.2 RF / SIGINT Sensor

**Role:** Passively detects drone control links and telemetry. Does not emit — hard to detect. Works in radar-clutter environments and catches RF-silent / pre-programmed drones.

| Subsystem | Spec / Example |
|-----------|----------------|
| SDR | RTL-SDR v3, HackRF One, BladeRF, USRP B210 |
| Tuning range | 24 MHz–6 GHz (covers 2.4 GHz, 5.8 GHz ISM + 433/868/915 MHz bands) |
| Antenna | Omnidirectional (for area coverage) or Yagi / log-periodic (direction finding) |
| Front-end | Low-noise amplifier (LNA) + bandpass filters |
| DSP | FPGA or host-CPU for signal classification |
| Software | `cuas-radio-interceptor` pattern: C++ SDR engine → Go classifier → React dashboard |

**Software mapping:** `RFSensor` — detects non-cooperative drones; **does not** see RF-silent / pre-programmed drones (those show up on radar/acoustic only).

### 2.3 EO/IR PTZ Camera

**Role:** Visually validates radar/RF tracks; classifies drone vs. bird vs. false alarm; provides live video to the operator.

| Subsystem | Spec / Example |
|-----------|----------------|
| EO sensor | FLIR Tau 2 640×512 uncooled thermal |
| IR sensor | Same module, cooled or uncooled |
| Optical zoom | 10–30× optical, 40–80× digital |
| PTZ mechanism | Pan ±90°, tilt ±90°, 360° pan, <0.1° repeatability |
| Mount | Fixed mount or vehicle/pole gimbal |
| Illuminator | 850 nm IR illuminator for night operation without visible light |

**Software mapping:** `EOIRSensor` — boosts track confidence via visual confirmation; feeds operator's "authorize" decision with live video.

### 2.4 Acoustic Array

**Role:** Detects RF-silent / pre-programmed drones by propeller/engine noise. Short range (~500–800 m), complements radar/RF blind spots.

| Subsystem | Spec / Example |
|-----------|----------------|
| Microphones | 4–8 MEMS mics in circular/spiral array |
| Beamforming | Direction-of-arrival (DoA) estimation |
| DSP | Edge (STM32, ESP32, or Jetson Nano) — real-time FFT + classification |
| Enclosure | Weatherproof (IP67), windscreen to reduce self-noise |

**Software mapping:** `AcousticSensor` — provides low-confidence detections; fuses with radar to confirm presence when RF is silent.

### 2.5 Open Drone ID Receiver

**Role:** Decodes mandatory Remote ID / Open Drone ID broadcasts from cooperative drones.

| Subsystem | Spec / Example |
|-----------|----------------|
| Receiver | Wi-Fi dongle (monITOR mode) or 2.4 GHz SDR |
| Broadcasts | FAA Remote ID (US), EU Drone ID, or DJI Drone ID |
| Protocol | 2.4 GHz Wi-Fi beacons or Bluetooth 5 advertisements |
| Software | `snstac/dronecot` → TAK/COT integration for the C2 console |

**Software mapping:** Converts broadcast drone ID into `ENGAGE_REQUEST` decision context.

---

## 3. Edge & C2 Hardware

### 3.1 Edge Processing Unit (per sensor site)

**Role:** Runs sensor ingestion, detection, and lightweight fusion locally. Reduces upstream bandwidth and latency.

| Component | Example | Role |
|-----------|---------|------|
| Single-board computer | NVIDIA Jetson Orin (32 or 64 GB), Advantech UNO, Intel NUC | Runs fusion + ML inference (YOLO for CV, signal classifiers) |
| Storage | Industrial-grade SSD (512 GB or 1 TB) | Logs raw detections for forensic review |
| OS | Linux (Ubuntu 22.04 LTS, real-time kernel optional) | Stable, driver-rich |
| Ruggedization | IP67-rated enclosure, -20 °C to +60 °C operating, vibration isolation | Outdoor deployment |
| Power | 110–240 VAC → DC 12 V / 48 V + UPS + optional solar | 24/7 operation; UPS for ride-through outages |
| I/O | Gigabit Ethernet, optional 4G/5G modem, RS-485 for PTZ control | Sensor network connection |

**Software:** `MultiSensorDetector` + `FusionCenter` run here. Confirmed tracks are published upstream; raw data stays local for privacy/audit.

### 3.2 C2 Console (Command & Control)

**Role:** Operator's situational awareness and engagement authorization.

| Component | Spec |
|-----------|------|
| Workstation | Laptop or rack-mounted PC, dual monitors recommended |
| Display software | React / WebGL dashboard; TAK (Team Awareness Kit) for cursor-on-target |
| Input | Keyboard / mouse; optionally joystick for manual interceptor override |
| Audio | Optional headset for radio coordination |
| Network | Ethernet to edge sites; optionally cellular failover |

**Software:** `DecisionEngine` emits `ENGAGE_REQUEST`; operator clicks "authorize" → `ENGAGE_AUTHORIZED` → launcher fires. Engagements logged for post-mortem.

### 3.3 Communications Backhaul

| Link | Technology | Typical Range / Notes |
|------|------------|----------------------|
| Sensor ↔ C2 | Fiber optic, 4G/5G cellular, microwave point-to-point, or mesh radio | Site-to-site; fiber is best for fixed sites; 4G/5G for mobile |
| C2 ↔ Interceptor | 900 MHz / 1.3 GHz RC datalink, cellular, or SATCOM | Line-of-sight for 900 MHz; cellular as fallback; SATCOM for beyond-line-of-sight |
| Interceptor telemetry | MAVLink over radio, video downlink | 900 MHz/2.4 GHz; latency ~100–500 ms |

---

## 4. Interceptor Drone

The interceptor is the **effector platform** that physically neutralizes the threat.

### 4.1 Multi-Rotor Interceptor (e.g., Fortem DroneHunter F700 style)

Best for Group-1 ( <20 kg) and Group-2 (21–55 kg) drones, hover-capable, precise terminal approach.

| Subsystem | Example | Spec |
|-----------|---------|------|
| Airframe | Carbon-fiber quad or hexacopter, foldable | 1–2 m diameter; landing gear |
| Flight controller | Pixhawk Cube, CUAV Nora | Runs ArduPilot / PX4 |
| Onboard radar | TrueView R20-class compact radar | Self-contained detect/track/lock; day/night |
| Computer | NVIDIA Jetson Nano / Compute Module 4 | Runs guidance law (FRPN, visual servoing) |
| Cameras | Stereo (for depth) + thermal | Terminal-phase visual servo |
| Propulsion | 4–6 brushless motors + ESCs | 15–30 min flight time typical |
| Battery | LiPo / LiHV smart pack | 15–30 min; <3 min swap for continuous ops |
| Effector | DrogueNet net launcher, or kinetic ram (direct impact) | Net = preserves evidence; ram = high kill probability |
| Recovery | Parachute (for net captures), or auto-land | Net captures recover the target drone |

**Software:** `InterceptorManager.requestLaunch()` → `EVENTS.INTERCEPTOR_LAUNCH` → effector deployment → `EVENTS.TARGET_NEUTRALIZED`.

### 4.2 Jet / Fixed-Wing Interceptor (e.g., Adler TALOS-J / Skyron 400)

Best for high-speed targets (Shahed/Geran class, 350–500+ km/h), fixed-wing or jet.

| Subsystem | Example | Spec |
|-----------|---------|------|
| Airframe | Composite fixed-wing or ducted-fan jet | High-speed, >500 km/h possible |
| Propulsion | Electric ducted fan or small jet turbine | High thrust, high fuel/energy burn |
| Guidance | INS/GNSS + onboard radar | Autonomous terminal interception |
| Computer | Onboard embedded (may be less capable than multi-rotor due to form factor) | |
| Effector | Proximity-fuse warhead or kinetic ram | High-energy impact; target destroyed |
| Recovery | Parachute for safe return (if reusable) | |

---

## 5. Effector (Defeat Layer)

| Effector | Mechanism | Best For | Pros | Cons |
|----------|-----------|----------|------|------|
| **Net capture** (DrogueNet) | Launches entanglement net enveloping the target | Group-1/2, low speed | Preserves drone for forensics; no kinetic debris | Short effective range (~10–30 m); can miss |
| **Kinetic ram** | Interceptor physically impacts the target | High-speed hostile drones | High probability of kill | Drone destroyed; debris field; safety radius needed |
| **RF jammer** | Transmits noise on C2 / GPS frequencies | Cooperative / RF-active drones | Soft kill; no physical damage | Ineffective against pre-programmed / RF-silent drones |
| **GNSS spoofing** | Transmits fake GPS signals | GPS-dependent drones | Can force landing/return | Legal restrictions; limited to GPS-reliant targets |
| **Directed energy (laser)** | High-energy laser burns through airframe | Emerging; high-value targets | Speed-of-light engagement | Very high power requirement; thermal management; atmospheric attenuation; regulatory hurdles |

---

## 6. Power & Thermal

| Subsystem | Power Source | Considerations |
|-----------|--------------|----------------|
| Sensor site | AC mains (110–240 V) + UPS + optional solar | 24/7 operation; UPS covers outage; solar for remote sites |
| C2 console | AC or vehicle 12 V / 24 V | Mobile deployments need vehicle power |
| Interceptor drone | LiPo / LiHV smart battery | 15–30 min flight time; <3 min battery swap for continuous ops |
| Radar | Dedicated high-power PSU | Peak transmit power (200–500 W typical); cooling needed |
| EO/IR gimbal | DC power from edge PC | Active cooling (heatsink + fan) for sustained ML load |
| Directed energy (if used) | Generator or vehicle power | Megawatt-level for useful range; thermal management critical |

---

## 7. Mechanical Integration

| Mounting type | Use case |
|---------------|----------|
| Fixed perimeter pole | Prisons, airports, critical infrastructure — 24/7 static coverage |
| Vehicle-mounted | Mobile protection for convoys, events, VIP movements |
| Ship deck | Maritime — salt-spray-rated, motion stabilization for radar/EO |
| Portable / tripod | Tactical, rapid-deployment scenarios |
| Under-bridge / cliff | Hard-to-reach surveillance points |

**Vibration isolation:** Critical for EO/IR gimbals and IMUs on the interceptor drone. Rubber grommets or motorized gimbal isolation platforms recommended.

---

## 8. Hardware → Software Mapping

| Physical Component | Software Module |
|--------------------|-----------------|
| Radar | `RadarSensor` |
| RF / SIGINT SDR | `RFSensor` |
| EO/IR PTZ camera | `EOIRSensor` |
| Acoustic array | `AcousticSensor` |
| Edge PC (per site) | Runs `MultiSensorDetector` + `FusionCenter` |
| C2 console / operator workstation | Runs `DecisionEngine` + dashboard UI |
| Interceptor drone (airframe + radar + computer) | `InterceptorManager` (launch + effector) |
| Net capture effector | `EFFECTOR_TYPE.NET_CAPTURE` |
| Kinetic ram effector | `EFFECTOR_TYPE.KINETIC_RAM` |
| Operator "authorize" click | `DecisionEngine.authorize(trackId, effector, timestamp)` |
| Engagement log / post-mortem | `C2Hub.getStats()` + console UI |

---

## 9. Reference Starter System (Field-Deployable)

| Qty | Item | Role |
|-----|------|------|
| 1 | TrueView R20 radar | Primary long-range detection |
| 1 | HackRF + directional antenna | RF/SIGINT detection |
| 1 | FLIR Tau 2 EO/IR PTZ | Visual validation |
| 1 | MEMS 4-mic acoustic array | Acoustic backup |
| 1 | NVIDIA Jetson Orin 64 GB | Edge fusion & ML inference |
| 1 | C2 laptop + TAK software | Operator console |
| 2 | Multi-rotor interceptors (Pixhawk + TrueView R20 + DrogueNet) | Kinetic defeat |
| 1 | 900 MHz RC telemetry radio | C2 ↔ interceptor link |
| — | UPS (1.5 kWh) + weatherproof enclosures | Site power & protection |
| — | Power conditioner + solar panels (optional) | 24/7 operation in remote locations |

**Estimated cost (2026):** $120k–$180k for a complete fielded system (hardware only, excludes software development and regulatory certification).

---

## 10. Safety & Regulatory Notes

| Issue | Guidance |
|-------|----------|
| **Jamming / spoofing** | Illegal in many jurisdictions without specific authorization (FCC in US, Ofcom in UK, etc.). Net capture and kinetic intercept are generally safer for civilian use. |
| **Kinetic intercept debris** | Intercept over safe zones only; falling debris hazard. Net capture preserves evidence and minimizes debris. |
| **BVLOS (Beyond Visual Line of Sight) operations** | Require aviation regulator approval (FAA Part 107, EASA, etc.). Most commercial C-UAS deployments operate under specific waivers. |
| **RF emission limits** | Sensor radars and jammers must comply with local RF exposure regulations (FCC Part 15, IC Radiation Protection). |
| **Data privacy** | Sensor recordings (video, RF captures) may be subject to privacy laws (GDPR, CCPA). Retain only as long as needed for forensic review. |
| **No-fly zone compliance** | C-UAS must not itself create unsafe airspace; coordination with ATC for airport-proximate systems. |
| **Export controls** | Some radar and jammer technologies are subject to ITAR / EAR export restrictions. |

---

## Appendices

### A. Key Equations

| Symbol | Meaning |
|--------|---------|
| `DRONE_CLASS` | {cooperative, rogue, hostile, bird, unknown} |
| `EFFECTOR_TYPE` | {net_capture, kinetic_ram, jam} |
| `THREAT_ENGAGE_MIN` | 0.70 minimum confidence to request engagement |
| `AUTO_AUTHORIZE_SCORE` | 90 auto-authorize without operator prompt |
| `TRACK_CONFIRM_MIN` | 0.55 minimum fused-track confidence |
| `DT` | 1.0 s simulation tick / real-world update interval |

### B. Event Flow

```
Sensors --> MultiSensorDetector --> FusionCenter --> DecisionEngine --> C2Hub --> InterceptorManager --> Effectors
```

### C. Test Results (11/11 passing)

- Hostile drone detected → authorized → neutralized ✅
- Rogue drone detected → authorized → neutralized ✅
- Cooperative drone correctly ignored ✅
- Bird false alarm correctly ignored ✅
- 2 launches (one per threat) ✅
- 0 denials (all above threshold) ✅

---

**End of Document**
