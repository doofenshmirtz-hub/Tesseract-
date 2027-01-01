// Battery / Payload Sled — parametric OpenSCAD
// Quick-swap rails for 6S 22 Ah LiHV + Jetson Orin + Radar + EO/IR
// Slides into center frame from bottom

// ===== USER PARAMETERS =====
sled_len        = 350;       // total sled length
sled_wide       = 110;       // sled width (fits between arms)
sled_thick      = 12;        // base plate thickness
wall_t          = 3;         // side wall height
rail_h          = 18;        // rail height
rail_w          = 8;         // rail width (T-slot style)
battery_len     = 230;       // 6S 22Ah pack length
battery_wide    = 70;        // pack width
battery_h       = 48;        // pack height
jetson_len      = 100;       // Jetson Orin Nano carrier
jetson_wide     = 87;
jetson_h        = 28;
radar_len       = 90;        // TrueView R20 approx
radar_wide      = 90;
radar_h         = 35;
mount_holes     = [30.5, 45]; // frame mount patterns
mount_hole_dia  = 3.2;
strap_slots     = true;      // battery strap cutouts
vent_holes      = true;      // cooling vents

// ===== MODULES =====
module base_plate() {
    difference() {
        hull() {
            // main rectangle with rounded corners
            translate([-sled_len/2 + 10, -sled_wide/2 + 10, 0]) cylinder(d = 20, h = sled_thick, $fn = 16);
            translate([ sled_len/2 - 10, -sled_wide/2 + 10, 0]) cylinder(d = 20, h = sled_thick, $fn = 16);
            translate([-sled_len/2 + 10,  sled_wide/2 - 10, 0]) cylinder(d = 20, h = sled_thick, $fn = 16);
            translate([ sled_len/2 - 10,  sled_wide/2 - 10, 0]) cylinder(d = 20, h = sled_thick, $fn = 16);
        }
        // weight saving pockets
        for (x = [-80, 0, 80], y = [-30, 30]) {
            if (x == 0 && y == 0) continue; // keep center solid for stiffness
            translate([x, y, sled_thick * 0.3])
                cylinder(d = 25, h = sled_thick * 0.5, $fn = 12);
        }
        // frame mount holes
        for (pcd = mount_holes) {
            for (a = [0, 90, 180, 270]) {
                rotate(a) translate([pcd/2, 0, -1])
                    cylinder(d = mount_hole_dia, h = sled_thick + 2, $fn = 16);
            }
        }
        // battery strap slots
        if (strap_slots) {
            for (x = [-100, 100]) {
                translate([x, 0, -1]) cube([8, 40, sled_thick + 2], center = true);
            }
        }
        // ventilation
        if (vent_holes) {
            for (x = [-60, 60], y = [-25, 25]) {
                translate([x, y, -1])
                    cylinder(d = 6, h = sled_thick + 2, $fn = 12);
            }
        }
    }
}

module side_walls() {
    // left and right rails
    for (side = [-1, 1]) {
        translate([0, side * (sled_wide/2 + rail_w/2), sled_thick + rail_h/2]) {
            difference() {
                cube([sled_len - 20, rail_w, rail_h], center = true);
                // T-slot groove for sliding into frame
                translate([0, -side * rail_w/2 + 2, 0])
                    cube([sled_len - 40, 4, rail_h], center = true);
            }
        }
    }
}

module battery_bay() {
    // recessed bay with strap loops
    difference() {
        translate([-battery_len/4, 0, sled_thick + wall_t + battery_h/2]) {
            cube([battery_len + 10, battery_wide + 10, battery_h + wall_t], center = true);
        }
        // battery cavity
        translate([-battery_len/4, 0, sled_thick + wall_t + battery_h/2])
            cube([battery_len, battery_wide, battery_h + 1], center = true);
        // strap channels
        if (strap_slots) {
            for (x = [-battery_len/4 - 30, -battery_len/4 + 30]) {
                translate([x, 0, sled_thick - 1])
                    cube([8, battery_wide + 20, sled_thick + wall_t + 2], center = true);
            }
        }
    }
}

module jetson_bay() {
    translate([battery_len/4 + 20, 0, sled_thick + wall_t + jetson_h/2]) {
        difference() {
            cube([jetson_len + 10, jetson_wide + 10, jetson_h + wall_t], center = true);
            translate([0, 0, -1]) cube([jetson_len, jetson_wide, jetson_h + 2], center = true);
            // M3 mount holes (Jetson carrier standard 4-hole)
            for (x = [-jetson_len/2 + 10, jetson_len/2 - 10], y = [-jetson_wide/2 + 10, jetson_wide/2 - 10]) {
                translate([x, y, -1]) cylinder(d = 3.2, h = jetson_h + wall_t + 2, $fn = 12);
            }
        }
    }
}

module radar_bay() {
    translate([battery_len/4 + 20 + jetson_len/2 + radar_len/2 + 15, 0, sled_thick + wall_t + radar_h/2]) {
        difference() {
            cube([radar_len + 10, radar_wide + 10, radar_h + wall_t], center = true);
            translate([0, 0, -1]) cube([radar_len, radar_wide, radar_h + 2], center = true);
            // 4-hole mount
            for (x = [-radar_len/2 + 15, radar_len/2 - 15], y = [-radar_wide/2 + 15, radar_wide/2 - 15]) {
                translate([x, y, -1]) cylinder(d = 4.2, h = radar_h + wall_t + 2, $fn = 12);
            }
        }
    }
}

module connector_panel() {
    // rear panel with XT90, RJ45, USB-C, HDMI cutouts
    translate([sled_len/2, 0, sled_thick/2]) {
        difference() {
            cube([8, sled_wide, sled_thick + rail_h + 20], center = true);
            // XT90
            translate([0, -20, sled_thick + 10]) rotate([90, 0, 0]) cylinder(d = 22, h = 12, $fn = 16, center = true);
            // RJ45
            translate([0, 0, sled_thick + 10]) rotate([90, 0, 0]) cylinder(d = 16, h = 12, $fn = 16, center = true);
            // USB-C
            translate([0, 20, sled_thick + 10]) rotate([90, 0, 0]) cylinder(d = 12, h = 12, $fn = 16, center = true);
        }
    }
}

// ===== ASSEMBLY =====
base_plate();
side_walls();
battery_bay();
jetson_bay();
radar_bay();
connector_panel();

// ===== PRINT NOTES =====
// Material: PETG (tough, heat resistant) or ASA (UV resistant)
// Orientation: base plate flat on bed (Z up)
// Supports: minimal - only connector panel overhangs
// Hardware:
//   - 4x M3x10 for frame mount
//   - 2x M3x20 for Jetson carrier
//   - 4x M4x12 for radar
//   - 2x velcro battery straps (25 mm)
//   - XT90 female panel mount, RJ45 keystone, USB-C panel mount
