// Interactive world objects: Documents, Power Cells, Relics, Power Junction Box,
// Ancient Cipher Terminal, and Resonance Core Beacon.
// Renders distinct pulsing glowing markers & proximity ring animations for crisp readability.

import * as THREE from '../vendor/three.module.min.js';
import { LANDMARKS, DOCUMENTS, ITEMS } from './config.js';
import { getTerrainHeight } from './island.js';

export function createInteractables(scene) {
  const group = new THREE.Group();
  group.name = 'interactables_root';

  const objects = [];

  function makeGlowRing(colorHex, radius = 0.85) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.72, radius, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    return ring;
  }

  function makeDocMesh() {
    const g = new THREE.Group();
    const page = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.05, 0.36),
      new THREE.MeshStandardMaterial({ color: '#f5ead1', emissive: '#ffcf6b', emissiveIntensity: 0.45, roughness: 0.6 })
    );
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.06, 0.08),
      new THREE.MeshStandardMaterial({ color: '#8f472d', roughness: 0.7 })
    );
    g.add(page, band);
    return g;
  }

  function makePowerCellMesh(colorHex = '#4df2ff') {
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.72, 10),
      new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 1.5, roughness: 0.15, metalness: 0.35 })
    );
    const capT = new THREE.Mesh(
      new THREE.CylinderGeometry(0.27, 0.27, 0.12, 10),
      new THREE.MeshStandardMaterial({ color: '#2b3438', metalness: 0.7, roughness: 0.35 })
    );
    capT.position.y = 0.38;
    const capB = capT.clone();
    capB.position.y = -0.38;
    g.add(core, capT, capB);
    return g;
  }

  function makeRelicMesh(colorHex = '#ffcb6b') {
    const g = new THREE.Group();
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 1.4, roughness: 0.12, metalness: 0.4 })
    );
    g.add(gem);
    return g;
  }

  function register({ id, type, label, x, y, z, radius = 3.2, mesh, ringColor = '#ffd06b', refId = null, floatHeight = 0 }) {
    const container = new THREE.Group();
    container.position.set(x, y, z);
    if (mesh) {
      mesh.position.y = floatHeight;
      container.add(mesh);
    }
    const ring = makeGlowRing(ringColor, type === 'document' ? 0.65 : type === 'beacon' ? 2.4 : 0.9);
    ring.position.y = 0.08;
    container.add(ring);

    // Subtle light pool for easy visibility at night
    const pt = new THREE.PointLight(ringColor, type === 'beacon' ? 0 : 1.35, 9, 1.6);
    pt.position.y = 0.9;
    container.add(pt);

    group.add(container);

    const obj = {
      id,
      type,      // 'document' | 'item' | 'junction' | 'terminal' | 'beacon'
      label,
      refId,
      pos: new THREE.Vector3(x, y, z),
      radius,
      mesh,
      ring,
      light: pt,
      container,
      floatHeight,
      collected: false,
      active: true,
    };
    objects.push(obj);
    return obj;
  }

  // ---- 1. CLUE #1: Dr. Vance's Torn Journal (on Survivor Camp crate) ----
  register({
    id: 'doc_journal',
    type: 'document',
    refId: 'journal',
    label: `Read ${DOCUMENTS.journal.title}`,
    x: LANDMARKS.camp.x + 2.5,
    y: LANDMARKS.camp.y + 0.88,
    z: LANDMARKS.camp.z + 0.3,
    radius: 3.4,
    mesh: makeDocMesh(),
    ringColor: '#ffcb6b',
    floatHeight: 0.16,
  });

  // ---- 2. Power Cell Alpha (Ruined Watchtower generator plinth) ----
  register({
    id: 'item_cellAlpha',
    type: 'item',
    refId: 'cellAlpha',
    label: `Pick up ${ITEMS.cellAlpha.name}`,
    x: LANDMARKS.watchtower.x + 2.4,
    y: LANDMARKS.watchtower.y + 1.35,
    z: LANDMARKS.watchtower.z + 1.9,
    radius: 3.5,
    mesh: makePowerCellMesh('#4df2ff'),
    ringColor: '#4df2ff',
    floatHeight: 0.48,
  });

  // ---- 3. CLUE #2: Watchtower Radio Log ----
  register({
    id: 'doc_watchtowerLog',
    type: 'document',
    refId: 'watchtowerLog',
    label: `Read ${DOCUMENTS.watchtowerLog.title}`,
    x: LANDMARKS.watchtower.x + 1.2,
    y: LANDMARKS.watchtower.y + 0.32,
    z: LANDMARKS.watchtower.z + 3.4,
    radius: 3.4,
    mesh: makeDocMesh(),
    ringColor: '#ffcb6b',
    floatHeight: 0.38,
  });

  // ---- 4. Power Cell Beta (Inside Hidden Crystal Cave on pedestal) ----
  register({
    id: 'item_cellBeta',
    type: 'item',
    refId: 'cellBeta',
    label: `Pick up ${ITEMS.cellBeta.name}`,
    x: -24,
    y: 2.15 + 1.15,
    z: -21.5 - 1.6,
    radius: 3.6,
    mesh: makePowerCellMesh('#52ffc8'),
    ringColor: '#52ffc8',
    floatHeight: 0.5,
  });

  // ---- 5. CLUE #3: Cave Expedition Note (beside cave pedestal) ----
  register({
    id: 'doc_caveNote',
    type: 'document',
    refId: 'caveNote',
    label: `Read ${DOCUMENTS.caveNote.title}`,
    x: -24 + 2.3,
    y: 2.15 + 0.2,
    z: -21.5 + 1.2,
    radius: 3.5,
    mesh: makeDocMesh(),
    ringColor: '#52ffc8',
    floatHeight: 0.48,
  });

  // ---- 6. CLUE #4: Cipher Fragment (Ancient Monolith Circle Altar) ----
  register({
    id: 'doc_monolithNote',
    type: 'document',
    refId: 'monolithNote',
    label: `Inspect ${DOCUMENTS.monolithNote.title}`,
    x: LANDMARKS.monolith.x - 0.55,
    y: LANDMARKS.monolith.y + 1.12,
    z: LANDMARKS.monolith.z + 0.2,
    radius: 3.8,
    mesh: makeDocMesh(),
    ringColor: '#ffcb6b',
    floatHeight: 0.16,
  });

  // ---- 7. Bonus Relic: Horizon Prism (Ancient Monolith Circle Altar) ----
  register({
    id: 'item_prism',
    type: 'item',
    refId: 'prism',
    label: `Take ${ITEMS.prism.name}`,
    x: LANDMARKS.monolith.x + 0.55,
    y: LANDMARKS.monolith.y + 1.12,
    z: LANDMARKS.monolith.z - 0.2,
    radius: 3.8,
    mesh: makeRelicMesh('#ffd97a'),
    ringColor: '#ffd97a',
    floatHeight: 0.42,
  });

  // ---- 8. Bonus Relic: Brass Pocket Compass (Amber Cove SW Beach) ----
  const swY = getTerrainHeight(LANDMARKS.swBeach.x, LANDMARKS.swBeach.z);
  register({
    id: 'item_compass',
    type: 'item',
    refId: 'compass',
    label: `Pick up ${ITEMS.compass.name}`,
    x: LANDMARKS.swBeach.x,
    y: swY + 0.2,
    z: LANDMARKS.swBeach.z,
    radius: 3.4,
    mesh: makeRelicMesh('#ffa654'),
    ringColor: '#ffa654',
    floatHeight: 0.55,
  });

  // ---- 9. Facility Exterior Power Junction Box ----
  register({
    id: 'fac_junction',
    type: 'junction',
    label: 'Restore Power (Junction Box)',
    x: LANDMARKS.facility.x + 4.6,
    y: LANDMARKS.facility.y + 0.2,
    z: LANDMARKS.facility.z + 9.45,
    radius: 3.4,
    mesh: null,
    ringColor: '#ff6452',
  });

  // ---- 10. Facility Exterior Cipher Security Terminal ----
  register({
    id: 'fac_terminal',
    type: 'terminal',
    label: 'Access Cipher Lock Terminal',
    x: LANDMARKS.facility.x - 3.4,
    y: LANDMARKS.facility.y + 0.2,
    z: LANDMARKS.facility.z + 9.45,
    radius: 3.4,
    mesh: null,
    ringColor: '#4de8ff',
  });

  // ---- 11. Interior Final Report (Lab Desk inside Station Helios-04) ----
  register({
    id: 'doc_finalReport',
    type: 'document',
    refId: 'finalReport',
    label: `Read ${DOCUMENTS.finalReport.title}`,
    x: LANDMARKS.facility.x - 5.2,
    y: LANDMARKS.facility.y + 1.08,
    z: LANDMARKS.facility.z + 1.5,
    radius: 3.4,
    mesh: makeDocMesh(),
    ringColor: '#6df6ff',
    floatHeight: 0.14,
  });

  // ---- 12. Interior Resonance Core Beacon Activation ----
  register({
    id: 'fac_beacon',
    type: 'beacon',
    label: 'Activate Resonance Beacon',
    x: LANDMARKS.facility.x,
    y: LANDMARKS.facility.y + 0.25,
    z: LANDMARKS.facility.z - 2.5,
    radius: 4.5,
    mesh: null,
    ringColor: '#6df6ff',
  });

  scene.add(group);

  return {
    group,
    objects,
    getById(id) {
      return objects.find((o) => o.id === id);
    },
    syncState(gameState) {
      for (const o of objects) {
        if (o.type === 'document') {
          o.collected = gameState.readDocs.has(o.refId);
          // Documents stay readable even after reading, just dimmer ring!
          o.ring.material.opacity = o.collected ? 0.2 : 0.72;
          o.light.intensity = o.collected ? 0.35 : 1.35;
        } else if (o.type === 'item') {
          o.collected = gameState.inventory.has(o.refId);
          o.active = !o.collected;
          o.container.visible = !o.collected;
        } else if (o.id === 'fac_junction') {
          o.active = !gameState.powered;
          o.ring.material.color.set(gameState.powered ? '#38ffbe' : '#ff6452');
          o.ring.visible = !gameState.powered;
          o.light.intensity = gameState.powered ? 0.2 : 1.5;
        } else if (o.id === 'fac_terminal') {
          o.active = !gameState.doorOpen;
          o.ring.visible = gameState.powered && !gameState.doorOpen;
          o.light.intensity = gameState.powered && !gameState.doorOpen ? 1.8 : 0.25;
        } else if (o.id === 'fac_beacon') {
          o.active = gameState.doorOpen && !gameState.beaconActive;
          o.ring.visible = gameState.doorOpen && !gameState.beaconActive;
        }
      }
    },
    findNearest(playerPos) {
      let best = null;
      let bestDist = Infinity;
      for (const o of objects) {
        if (!o.active) continue;
        const d = Math.hypot(playerPos.x - o.pos.x, playerPos.z - o.pos.z);
        if (d <= o.radius && d < bestDist && Math.abs(playerPos.y - o.pos.y) < 3.5) {
          best = o;
          bestDist = d;
        }
      }
      return best;
    },
    update(time) {
      for (const o of objects) {
        if (!o.container.visible) continue;
        if (o.mesh) {
          o.mesh.rotation.y = time * 1.15 + o.pos.x * 0.2;
          o.mesh.position.y = o.floatHeight + Math.sin(time * 2.2 + o.pos.z) * 0.08;
        }
        if (o.ring.visible) {
          const s = 1 + Math.sin(time * 2.8 + o.pos.x) * 0.1;
          o.ring.scale.set(s, s, 1);
        }
      }
    },
  };
}
