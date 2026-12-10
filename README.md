# Mountain Climb

A physics hill-climb driving game for the browser. Drive as far as you can over endless generated hills. Keep the driver's head off the ground, grab fuel cans before the tank runs dry, and spend the coins you collect on new vehicles, stages and upgrades.

Plain HTML, CSS and JavaScript, with no build step and no dependencies.

## Play

**Play online: https://robertorenz.github.io/mountainClimb/** (test mode: https://robertorenz.github.io/mountainClimb/?test)

To run it locally, open `index.html` through any static web server, for example:

```sh
npx http-server .        # or: python -m http.server
```

Then browse to the printed address. Opening the file directly from disk also works in most browsers.

| Action | Keyboard | Touch / mouse |
| --- | --- | --- |
| Gas (also leans forward) | `→` `D` `↑` `W` | Right pedal |
| Brake / reverse (also tilts back, lifting the nose) | `←` `A` `↓` `S` | Left pedal |
| Pause | `Esc` `P` | Pause button |
| Restart run | `R` | Pause menu |
| Start from the garage | `Enter` | Drive button |

### Test mode

Add `?test` to the address (for example `index.html?test`), or `#test` on the hosted artifact. Test mode:

- unlocks every stage and vehicle
- tops coins up to 9,999,999
- adds **Max all** and **Clear all** upgrade buttons under Settings
- shows a "Test mode" badge

It uses a separate save (`mountainclimb.test.v1`), so real progress is never touched. Remove the flag to go back.

## Features

- **Physics**: rigid-body chassis with spring-damper suspension per wheel, wheel spin and inertia, load-dependent tire friction, and a softened motor reaction torque on the ground. In the air, gas tilts the vehicle forward and brake tilts it back. On the ground, brake lifts the nose into a wheelie and gas leans gently forward (`AIR_TILT`, `GROUND_LEAN_BACK`, `GROUND_LEAN_FWD` and `MOTOR_PITCH` in `game.js`). The game also has body/ground collisions and a fixed 600 Hz physics step.
- **Six vehicles**: Ridgeback 4x4, Dune Hopper buggy, Trail Bike, Hay Mover tractor, Rally Hatch and Boulder Basher monster truck. Each has its own mass, drivetrain, suspension and grip.
- **Four stages**:
  - Meadow Ridge
  - Red Canyon (terraced mesas)
  - Glacier Pass (low grip)
  - Lunar Basin (low gravity, craters)
- **Progression**: four upgrades per vehicle (engine, suspension, tires, fuel tank) with 10 levels each. Best distance is saved per stage and vehicle.
- **Scoring**: coins in tiers of 5, 25, 100 and 500 that grow with distance, fuel cans spaced further apart as you go, and bonuses for flips and air time.
- **Endings**: a run ends when the driver is down, you run out of fuel, or the vehicle lands on its back.
- **Saving**: progress is stored in `localStorage` under `mountainclimb.save.v1`.
- **Sound**: synthesized engine and effects through Web Audio, with no audio files.

## Project layout

| File | Contents |
| --- | --- |
| `index.html` | Page shell: HUD, pedals, garage menu |
| `style.css` | UI styling |
| `game.js` | Everything else: terrain, physics, vehicles and their drawings, rendering, audio, input, menus, modals |

### Tuning

All balance values live in data tables at the top of `game.js`:

- `STAGES`: gravity, grip, terrain octaves, difficulty growth, colours
- `VEHICLES`: mass, inertia, torque, top wheel speed, suspension, wheel layout, collision hull, crash points, drawing
- `UPGRADES` and `upgradeCost()`: upgrade effects and prices

`window.MountainClimb` exposes the current world, save data and input for debugging from the console.
