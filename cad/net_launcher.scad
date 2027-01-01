// Net Launcher Drum — parametric OpenSCAD
// Spring-loaded, dual servo-triggered, holds ~2 m Dyneema net
// Mounts under quad center plate

// ===== USER PARAMETERS =====
drum_od          = 90;        // drum outer diameter
drum_id          = 50;        // drum inner diameter (spool)
drum_height      = 45;        // drum height (net width)
wall_t           = 3;         // print wall thickness
net_thickness    = 2;         // Dyneema net bundle thickness (approx)
spring_dia       = 8;         // torsion spring wire diameter
spring_od        = 20;        // torsion spring outer diameter
spring_turns     = 3.5;       // spring turns (preload)
servo_model      = "MG996R";  // standard metal-gear servo
servo_w          = 40;        // servo width
servo_h          = 20;        // servo height
servo_l          = 60;        // servo length
trigger_arm_len  = 25;        // servo horn to latch distance
latch_hook_len   = 15;        // latch hook length
mount_holes      = [30.5, 45]; // FC standard 30.5mm + custom 45mm
mount_hole_dia   = 3.2;
eject_angle      = 45;        // net ejection angle (deg from horizontal)

// ===== DERIVED =====
flange_od = drum_od + 10;

// ===== MODULES =====
module drum_body() {
    difference() {
        // outer cylinder
        cylinder(d = drum_od, h = drum_height, $fn = 80);
        // inner spool
        translate([0, 0, -1]) cylinder(d = drum_id, h = drum_height + 2, $fn = 60);
        // string groove (for net retention)
        translate([0, 0, drum_height * 0.3])
            rotate([90, 0, 0]) cylinder(d = 4, h = drum_od, $fn = 16, center = true);
        // spring anchor slot
        translate([drum_id/2, -3, -1])
            cube([spring_od + 2, 6, drum_height + 2], center = false);
    }
}

module flange() {
    difference() {
        cylinder(d = flange_od, h = wall_t, $fn = 80);
        cylinder(d = drum_od, h = wall_t + 1, $fn = 80);
        // mount holes
        for (pcd = mount_holes) {
            for (a = [0, 90, 180, 270]) {
                rotate(a) translate([pcd/2, 0, -1])
                    cylinder(d = mount_hole_dia, h = wall_t + 2, $fn = 16);
            }
        }
    }
}

module servo_bay() {
    // recessed bay for 2 servos side by side
    difference() {
        hull() {
            translate([-(servo_w + 5), -(servo_l/2 + 10), wall_t])
                cube([servo_w + 10, servo_l + 20, servo_h + 5]);
            translate([ servo_w + 5, -(servo_l/2 + 10), wall_t])
                cube([servo_w + 10, servo_l + 20, servo_h + 5]);
        }
        // servo cutouts
        for (x = [-(servo_w + 5), servo_w + 5]) {
            translate([x - servo_w/2, -servo_l/2, wall_t + 0.2])
                cube([servo_w, servo_l, servo_h + 2]);
        }
        // output shaft holes
        for (x = [-(servo_w + 5), servo_w + 5]) {
            translate([x, 10, wall_t - 1])
                cylinder(d = 8, h = servo_h + 4, $fn = 16);
        }
    }
}

module latch_mechanism() {
    // simplified: a hook rotated by servo horn
    // actual latch is printed separately and pinned to servo horn
    difference() {
        translate([0, drum_od/2 + 5, drum_height/2])
            rotate([0, 90, 0]) hull() {
                cylinder(d = 6, h = latch_hook_len, $fn = 8);
                translate([0, 0, latch_hook_len]) rotate([-45, 0, 0]) cylinder(d = 6, h = 12, $fn = 8);
            }
        // pivot hole
        translate([0, drum_od/2 + 5, drum_height/2])
            rotate([0, 90, 0]) cylinder(d = 3.2, h = 20, $fn = 12, center = true);
    }
}

module net_guide() {
    // funnel to guide net out cleanly
    difference() {
        translate([0, drum_od/2 + flange_od/2, drum_height/2])
            rotate([0, 90 - eject_angle, 0]) cylinder(d1 = drum_id + 10, d2 = drum_od + 20, h = 30, $fn = 40);
        translate([0, drum_od/2 + flange_od/2, drum_height/2 - 1])
            rotate([0, 90 - eject_angle, 0]) cylinder(d1 = drum_id, d2 = drum_od, h = 32, $fn = 40);
    }
}

// ===== ASSEMBLY =====
// Drum body
drum_body();

// Top & bottom flanges
translate([0, 0, 0]) flange();
translate([0, 0, drum_height - wall_t]) flange();

// Servo bays (side mounted)
translate([0, 0, drum_height/2 - servo_h/2]) servo_bay();

// Latch mechanisms (one per servo)
for (x = [-(servo_w + 5), servo_w + 5]) {
    translate([x, 0, drum_height/2]) latch_mechanism();
}

// Net guide (ejection side - pick +Y)
translate([0, 0, 0]) net_guide();

// ===== PRINT NOTES =====
// Material: PETG or ASA (heat resistant, tough)
// Orientation: drum vertical (Z up) for layer strength on spool
// Supports: needed for latch hook overhang, net guide
// Post-print: tap M3 threads in flange holes, press-fit 3mm pivot pins for latches
// Spring: 1x torsion spring (McMaster 9286K13 or similar), anchor in drum slot & flange
