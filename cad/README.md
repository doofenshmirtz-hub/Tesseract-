# CAD Files — Drone Interceptor Hardware

Parametric OpenSCAD models for the Phase 2 interceptor build.

## Files

| File | Description |
|------|-------------|
| `frame_arms.scad` | Quad frame: carbon tubes + printed motor mounts + center plate + landing legs |
| `net_launcher.scad` | Spring-loaded net drum, dual servo-triggered, holds ~2 m Dyneema net |
| `battery_sled.scad` | Quick-swap sled: 6S 22 Ah battery + Jetson Orin + Radar + EO/IR |

## Quick Start

1. **Install OpenSCAD** (free): https://openscad.org/downloads.html
2. Open any `.scad` file → **F5** preview → **F6** render → **F7** export STL/STEP
3. Tweak the **USER PARAMETERS** section at the top of each file

## Key Parameters to Customize

### `frame_arms.scad`
```scad
frame_size_mm      = 550;   // motor-to-motor diagonal
tube_od_mm         = 25;    // your carbon tube OD
motor_mount_holes  = [16, 19, 22];  // match your motors
```

### `net_launcher.scad`
```scad
drum_od       = 90;   // fit your frame center opening
spring_turns  = 3.5;  // tune for your spring + net weight
eject_angle   = 45;   // adjust for CG
```

### `battery_sled.scad`
```scad
battery_len  = 230;   // your exact pack dimensions
battery_wide = 70;
battery_h    = 48;
```

## Export for Manufacturing

| Format | Use Case |
|--------|----------|
| **STL** | FDM printing (Prusa, Bambu, etc.) |
| **STEP** | CNC machining, injection molding, sharing with machinists |
| **DXF** | Laser-cut carbon plate profiles (center plate, battery sled base) |

**OpenSCAD 2021.01+** supports native STEP export: Design → Export → STEP

## Print Recommendations

| Part | Material | Orientation | Infill | Notes |
|------|----------|-------------|--------|-------|
| Motor mounts | PETG / ASA | Flat (Z up) | 60% gyroid | High temp, impact resistant |
| Center plate | PETG-CF / PA-CF | Flat | 80% gyroid | Carbon fiber filled for stiffness |
| Net drum | PETG / ASA | Vertical (Z up) | 50% gyroid | Spool strength along layers |
| Latch hooks | ASA / PC | Vertical | 100% | Max strength for spring load |
| Battery sled | PETG / ASA | Flat | 40% gyroid | Large flat part, low warp |
| Rails | PETG-CF | Flat | 60% | Slide surfaces — consider PTFE tape |

## Integration Notes

1. **Frame arms** → carbon tubes slide into printed motor mounts & center plate; epoxy or bolt (M3)
2. **Net launcher** → bolts to center plate underside (30.5 mm FC pattern); servo leads to Pixhawk AUX
3. **Battery sled** → slides into frame bottom on printed rails; velcro straps through slots
4. **Wiring** → XT90 panel mount on sled rear; route ESC leads, radar Ethernet, Jetson USB through sled cutouts

## Next Steps

1. Print test coupons → verify hole tolerances (M3 = 3.2 mm, M4 = 4.2 mm)
2. Print motor mount → test-fit your motors & carbon tubes
3. Print net drum → bench-test spring + servo trigger with dummy net
4. Iterate parameters → re-export STL/STEP

## Version Control

These `.scad` files are plain text — diffable, mergeable, and reviewable in Git. Commit parameter changes with notes:
```bash
git add cad/frame_arms.scad
git commit -m "cad: frame_size 550->600 for larger props"
```

---

*Generated as part of the drone-interceptor repo Phase 2 hardware deliverable.*