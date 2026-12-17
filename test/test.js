// Test suite for the drone interceptor simulation.
// Run: node test/test.js

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) { passed++; console.log(`PASS: ${msg}`); }
  else { failed++; console.log(`FAIL: ${msg}`); }
}

// Load the simulate.js module (it runs run() on require, so we re-implement test logic there)
// Instead, we evaluate the module's exported classes.
// simulate.js runs run() immediately; for testability we re-require with a guard.

// Since simulate.js calls run() at the bottom, we instead test by requiring it
// but capture console output. Simpler: we re-create the classes here by
// requiring simulate.js and letting it run, then we check the printed output.

// We'll do a simpler approach: run the sim and inspect stdout lines.

const { execSync } = require('child_process');

const output = execSync('node src/simulate.js', { encoding: 'utf8', cwd: __dirname + '/..', maxBuffer: 1024 * 1024 });

// Assertions
assert(output.includes('=== Drone Interceptor Simulation Starting ==='), 'simulation starts');
assert(output.includes('[C2] ENGAGE REQUEST track=drone-hostile'), 'hostile drone triggers engagement request');
assert(output.includes('[C2] ENGAGE REQUEST track=drone-rogue'), 'rogue drone triggers engagement request');
assert(output.includes('[C2] AUTHORIZED track=drone-hostile'), 'hostile engagement authorized');
assert(output.includes('[C2] AUTHORIZED track=drone-rogue'), 'rogue engagement authorized');
assert(output.includes('[C2] TARGET NEUTRALIZED track=drone-hostile'), 'hostile target neutralized');
assert(output.includes('[C2] TARGET NEUTRALIZED track=drone-rogue'), 'rogue target neutralized');
assert(!output.includes('drone-coop'), 'cooperative drone is NOT engaged (correct)');
assert(!output.includes('drone-bird'), 'bird is NOT engaged (correct)');
assert(output.includes('"launches":2'), 'launch count is 2');
assert(output.includes('"denied":0'), 'no denials expected');

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
