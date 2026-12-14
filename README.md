# Perigee

**A celestial slingshot.**

A tiny gravity game drawn on a paper star chart. One probe, a handful of planets, and a gate on the far side of the field. Pull back, let go, and let gravity do the steering.

[**Play Perigee →**](https://kasyou.github.io/perigee/) &nbsp;·&nbsp; [Report an issue](https://github.com/Kasyou/perigee/issues)

![Perigee, a paper star chart with planets and a gate](preview.png)

## The idea

In orbital mechanics, the *perigee* is the point in an orbit closest to the body. This is a small game about that moment: you don't steer the probe after launch. You choose a direction and a speed, trust the planets, and find out whether you fall toward the gate or into the dark.

It is also an excuse to draw planets, dashed orbits, a compass and a lot of very nice paper.

## How to play

1. **Pull back from the launch pad.** The dashed ring on the left is the launch pad. Drag away from it in the opposite direction of your intended launch.
2. **Release.** The probe flies under the gravity of every planet. The dotted path shows the first part of the flight; the rest is up to gravity.
3. **Reach the gate.** The teal ring on the right is the way out. Hit a planet or leave the chart and the attempt is over.
4. **Collect the stars.** Three gold stars are scattered around the system. They are optional, but a run with all three is a *Perfect orbit*.

There is no mid-flight steering. If a route goes wrong, retry and try a different arc.

| Input | Action |
| --- | --- |
| Drag from the launch pad, then release | Aim and launch |
| `R` | Retry this system |
| `N` | Generate a new system |
| `M` | Mute / unmute |
| Buttons | Next system, replay, retry, new system |

The system number is saved in your browser, so a reload resumes the same chart.

## Systems

Every system is generated on the spot:

- **2 to 4 planets**, placed away from the launch pad and the gate, with varying size, mass and color.
- **3 stars** scattered across the field.
- A gate at the far side, at a slightly different height each time.
- A solver tests hundreds of launch angles and speeds against the same physics before the system is accepted. Every chart has at least one way through.

Systems get a little busier as the number climbs: two planets for the first few, then three, then four. The name in the HUD comes from a small list of celestial-sounding words.

## Under the hood

- A 1000 × 625 world drawn on a canvas, scaled to fit the card at any size.
- Fixed 60 Hz simulation; four physics substeps per tick; gravity with distance softening and collision checks every substep.
- The probe leaves a dotted trail, the launch preview runs the same integrator forward for 80 frames, and the solver runs it for up to 950 frames per candidate.
- No sprite sheets or images: the paper, grid, planets, stars, gate, compass and labels are all Canvas 2D.
- Small WebAudio chimes for launch, starlight, the gate and a crash. Nothing loads until you touch the field.
- No dependencies. The only storage is one localStorage key for the current system.

## Notes

- Best played in landscape on a phone; the field is an 8:5 chart.
- Sound is on by default. The browser only creates the audio context after your first touch of the launch pad, as browsers require.
- The gate is the goal; the stars are the reason to try again.

## Run it locally

```bash
python -m http.server 4176
```

Open <http://localhost:4176>. Opening `index.html` directly also works.

## Project layout

```
perigee/
├── index.html      # markup, HUD and overlay
├── styles.css      # paper/serif UI
├── app.js          # physics, level generation, solver, renderer, sound
├── favicon.svg
├── preview.png
└── LICENSE
```

## License

MIT — see [LICENSE](LICENSE). Aim for the gate.
