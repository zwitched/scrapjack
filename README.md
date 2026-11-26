# SCRAPJACK: The Great Model Heist

A retro pixel-art side-scrolling space shooter for the browser. Plain HTML5 Canvas + JavaScript, no build step,
no external dependencies, no image or audio files: every sprite is drawn in code and all sound is synthesized with WebAudio.

**Story:** Year 3047. Salvager Dez "Scrapjack" Calloway's mint-in-box model of the freighter *Old Faithful* was stolen by
Captain Gideon Rustbeard (who also took the good spatula). Chase him through three systems and get it back.
All names, ships, places and art are original. It is inspired by the arcade-shooter mini-game genre only.

Play it at: **https://zwitched.github.io/scrapjack/**

## Play
Open `index.html` in a browser (double-click works, no server needed), or open the single-file `scrapjack-standalone.html`.
On a phone, add it to your home screen from the browser share menu (it is a small PWA). Landscape is recommended;
a rotate prompt appears in portrait, with a "play anyway" option.

### Keyboard
| Action | Keys |
|---|---|
| Move | Arrow keys or WASD |
| Fire (hold) | Space or J |
| Bomb | K or B |
| Pause | P or Esc |
| Mute / Fullscreen | M / F |

### Gamepad
Stick or d-pad to move, A to fire, B to bomb, Start to pause.

### Touch (phones and tablets)
On-screen controls appear only on touch devices (or with `?touch=1`):
- Drag anywhere on the **left half** to steer (a virtual joystick follows your thumb).
- **FIRE** (right) — hold to shoot. **A** toggles auto-fire (on by default, remembered).
- **B** — bomb. **||** — pause.
- Menus, the story intro, pause, game over, victory, and high-score initials are all tappable.
  Initials use an on-screen A–Z grid, arrow buttons, and a Confirm button.

Keyboard and gamepad keep working the same way when a keyboard or pad is attached.

* Three systems (Slag Belt, Verdigris Reach, The Dead Crown), each with its own palette, parallax starfield, wave script, level boss and enemy mix. The last boss is Captain Rustbeard.
* Weapon power-ups (4 levels), 3 hull pips, lives, 5 bombs max, combo multiplier up to x8, extra lives at score milestones.
* High-score table with initials, saved in `localStorage` (key `scrapjack.scores.v1`).
* The game renders at 320x180 and scales by whole-number factors (falls back to fractional only if the window is smaller than 320x180). It respects notch/safe-area insets.

## Debug URL parameters (for testing)
`?level=1|2|3` start directly in that system, `&boss=1` jump to the boss, `&t=SECONDS` skip into the wave script, `&god=1` invulnerable,
`&bot=1` autopilot, `&power=1..4` starting weapon, `&lives=N`, `&bombs=N`, `&touch=1` force the on-screen touch controls.
In the console, `VR.dbg.info()` prints state and `VR.dbg.step(n)` advances n fixed 1/60 s ticks without rendering.

## Files
`index.html`, `js/util.js` (palette, sprite builder, pixel font), `js/sprites.js` (all art), `js/audio.js` (SFX + chiptune sequencer),
`js/levels.js` (story, level data, wave scripts), `js/core.js` (gameplay), `js/bosses.js`, `js/main.js` (input, screens, loop, touch),
`manifest.webmanifest` and `icons/` (PWA / add-to-home-screen), `build_standalone.py` (makes the single-file build), `screenshots/`.
