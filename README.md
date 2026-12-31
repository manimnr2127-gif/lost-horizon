# LOST HORIZON: The Island of Secrets

A playable browser-based 3D mystery and adventure game built with HTML, CSS, JavaScript, and Three.js (bundled offline in `vendor/three.module.min.js`).

## How to Run Locally

Because the game uses ES Modules (`<script type="module">`), open it through a local HTTP server rather than double-clicking `index.html`.

### Option 1 — One-Click Windows Launcher
Double-click **`run.bat`** in this folder. It will launch Python's local server on port `8000` and open the game in your default browser.

### Option 2 — Terminal (PowerShell / CMD)
```powershell
cd c:\Users\Admin\Documents\LOST-HORIZON
python -m http.server 8000
```
Then visit: **http://localhost:8000**

*(If port 8000 is busy, use `python -m http.server 8080` and visit http://localhost:8080.)*

---

## Controls

### Desktop
| Key / Input | Action |
|---|---|
| **WASD / Arrow Keys** | Move |
| **Mouse** | Look around (click canvas to lock pointer, or click-drag) |
| **Shift** | Sprint |
| **Space** | Jump |
| **E** | Interact (read clues, pick up items, use terminals) |
| **V** | Switch camera (First-Person / Third-Person) |
| **I / Tab** | Open Inventory, Documents & Mission Log |
| **F** | Toggle headlamp / lantern |
| **ESC** | Pause / Settings / Close modal |

### Mobile / Touch
- **Left Virtual Joystick**: Move
- **Right Screen Drag**: Camera look
- **Use**: Interact with nearby clues/objects
- **Cam**: Switch 1P / 3P camera
- **Jump**: Jump
- **Pack**: Open Inventory & Documents

---

## Mystery Guide (Spoiler-Light)
1. **Survivor Camp**: Read **Dr. Vance's Torn Journal** beside the campfire near the arrival pier.
2. **Power the Station**: Find **Power Cell Alpha** at the **Ruined Watchtower** (east) and **Power Cell Beta** inside the **Hidden Crystal Cave** beside the western waterfall. Insert both at the **Junction Box** outside **Station Helios-04**.
3. **Unseal the Vault**: Gather the **3 Cipher Clues** from the Watchtower, Crystal Cave, and Ancient Monolith Circle, then enter them at the security terminal outside Station Helios-04.
4. **Awaken the Beacon**: Enter the unlocked research chamber, read the final report, and activate the **Resonance Core**.

## Project Structure
```
LOST-HORIZON/
├── index.html                  # Game shell, HUD, modals, and mobile controls
├── run.bat                     # One-click Windows local server launcher
├── README.md                   # Instructions and controls
├── css/
│   └── style.css               # Responsive cinematic UI stylesheet
├── vendor/
│   └── three.module.min.js     # Bundled Three.js r169 (100% offline capable)
└── js/
    ├── main.js                 # Entry point, loop, input, mission state
    ├── config.js               # Constants, landmarks, documents, items, puzzle
    ├── textures.js             # Procedural canvas texture generators
    ├── audio.js                # Procedural Web Audio soundscape & SFX
    ├── island.js               # Terrain heightfield, ocean, lagoon & waterfall
    ├── environment.js          # Instanced forest, pier, watchtower, cave, monolith, facility
    ├── weather.js              # Day/night sky shader, clouds, rain, lightning & fireflies
    ├── player.js               # Articulated explorer character & collisions
    ├── camera.js               # First-person & third-person spring-arm camera
    ├── interactables.js        # Glowing pickups, clues, terminals & beacons
    ├── ui.js                   # Menu, HUD, compass, minimap, modals, mobile UI
    └── save.js                 # localStorage save/load system
```
