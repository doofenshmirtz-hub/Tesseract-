// Quad Frame Arms — parametric OpenSCAD
// Open in OpenSCAD, tweak params, F6 to render, F7 to export STL/STEP

// ===== USER PARAMETERS =====
frame_size_mm      = 550;        // motor-to-motor diagonal
tube_od_mm         = 25;         // carbon tube outer diameter
tube_wall_mm       = 1.5;        // carbon tube wall thickness
arm_length_mm      = frame_size_mm / 2 * 1.05;  // center to motor mount
motor_mount_holes  = [16, 19, 22]; // common motor bolt circles (mm)
motor_hole_dia     = 4.2;        // M4 clearance
mount_thickness    = 8;          // motor mount plate thickness
center_plate_size  = 120;        // center plate square size
center_plate_thick = 6;          // center plate thickness
landing_leg_len    = 120;        // landing gear length
landing_leg_wide   = 80;         // landing gear spread
wall_thick         = 3;          // 3D print wall thickness
fillet_r           = 2;          // fillet radius for prints

// ===== DERIVED =====
tube_id = tube_od_mm - 2 * tube_wall_mm;

// ===== MODULES =====
module carbon_tube(len) {
    difference() {
        cylinder(d = tube_od_mm, h = len, $fn = 60);
        translate([0, 0, -1]) cylinder(d = tube_id, h = len + 2, $fn = 60);
    }
}

module motor_mount() {
    difference() {
        // base plate
        hull() {
            for (a = [0, 90, 180, 270]) {
                rotate(a) translate([tube_od_mm/2 + wall_thick, 0, 0])
                    cylinder(d = motor_hole_dia * 2 + wall_thick * 2, h = mount_thickness, $fn = 8);
            }
        }
        // motor bolt holes
        for (bc = motor_mount_holes) {
            for (a = [0, 90, 180, 270]) {
                rotate(a) translate([bc/2, 0, -1])
                    cylinder(d = motor_hole_dia, h = mount_thickness + 2, $fn = 16);
            }
        }
        // tube pass-through
        translate([0, 0, -1]) cylinder(d = tube_id + 0.4, h = mount_thickness + 2, $fn = 60);
    }
}

module center_plate() {
    difference() {
        // main plate
        cube([center_plate_size, center_plate_size, center_plate_thick], center = true);
        // 4 arm tube holes
        for (a = [45, 135, 225, 315]) {
            rotate(a) translate([center_plate_size/2 - tube_od_mm/2 - wall_thick, 0, -1])
                cylinder(d = tube_id + 0.4, h = center_plate_thick + 2, $fn = 60);
        }
        // FC mounting holes (30.5 mm standard)
        for (x = [-15.25, 15.25], y = [-15.25, 15.25]) {
            translate([x, y, -1]) cylinder(d = 3.2, h = center_plate_thick + 2, $fn = 16);
        }
        // battery strap slots
        for (x = [-30, 30]) {
            translate([x, 0, -1]) cube([6, 60, center_plate_thick + 2], center = true);
        }
    }
}

module landing_leg() {
    // simple curved leg
    hull() {
        translate([0, landing_leg_wide/2, 0]) cylinder(d = 10, h = landing_leg_len, $fn = 8);
        translate([0, landing_leg_wide/2, landing_leg_len]) sphere(d = 12, $fn = 16);
    }
}

// ===== ASSEMBLY =====
// Center plate
translate([0, 0, center_plate_thick/2]) center_plate();

// 4 arms
for (a = [45, 135, 225, 315]) {
    rotate(a) {
        // carbon tube
        translate([0, 0, center_plate_thick + arm_length_mm/2])
            carbon_tube(arm_length_mm);
        // motor mount at tip
        translate([0, 0, center_plate_thick + arm_length_mm])
            motor_mount();
        // landing leg at ~60% out
        translate([0, 0, center_plate_thick + arm_length_mm * 0.6])
            rotate([90, 0, 0]) landing_leg();
    }
}

// ===== EXPORT HINTS =====
// F6 = render | F7 = export STL | Design → Export → STEP (OpenSCAD 2021.01+)
