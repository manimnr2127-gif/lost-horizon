// Detailed Realistic Island Environment & Landmarks (Full PBR Albedo + Normal + Roughness):
//  - 3 realistic tree species using alpha-cutout botanical foliage cards (Pines, Broadleaf, Palms)
//  - Instanced fern rosettes, wild grass, fallen mossy logs, normal-mapped boulders & forest god rays
//  - Detailed Wooden Pier (individual planks, bracing, ropes) & sculpted wooden skiff with oars
//  - Upgraded Survivor Camp, Ruined Watchtower, Hidden Crystal Cave (stalactites & wet basalt), Monolith Circle
//  - Complete AAA redesign of Station Helios-04 (buttresses, HVAC, solar panels, satellite dish,
//    mullioned glass, lab control console w/ telemetry monitors, specimen workbench, storage racks,
//    floor cables, octagonal Resonance Core containment chamber & safety rails!)

import * as THREE from '../vendor/three.module.min.js';
import { LANDMARKS } from './config.js';
import { getTerrainHeight, getTrailFactor } from './island.js';
import {
  createWoodPBR,
  createConcretePBR,
  createStonePBR,
  createLabTilePBR,
  createMetalPBR,
  createBarkPBR,
  createLeafClusterTexture,
  createFacilitySignTexture,
  createMonitorScreenTexture,
  createHazardStripeTexture,
  createSoftGlowTexture,
} from './textures.js';

function rand(seed) {
  const x = Math.sin(seed * 91.3458 + 13.7) * 47453.5453;
  return x - Math.floor(x);
}

function isClearZone(x, z) {
  const zones = [
    [0, 56, 13.5],
    [LANDMARKS.camp.x, LANDMARKS.camp.z, 9.8],
    [LANDMARKS.crossroads.x, LANDMARKS.crossroads.z, 7.6],
    [LANDMARKS.watchtower.x, LANDMARKS.watchtower.z, 10.8],
    [LANDMARKS.lagoon.x, LANDMARKS.lagoon.z, 11.8],
    [-38, -20, 10.2],
    [-24, -20, 12.8],
    [LANDMARKS.monolith.x, LANDMARKS.monolith.z, 11.8],
    [LANDMARKS.facility.x, LANDMARKS.facility.z, 18.0],
    [LANDMARKS.swBeach.x, LANDMARKS.swBeach.z, 7.8],
  ];
  for (const [cx, cz, r] of zones) {
    if (Math.hypot(x - cx, z - cz) < r) return true;
  }
  return false;
}

export function buildEnvironment(scene, qualityPreset) {
  const envGroup = new THREE.Group();
  envGroup.name = 'environment_root';

  const colliders = { cylinders: [], boxes: [] };
  const animated = {
    fireLights: [],
    flameSprites: [],
    beaconRingOuter: null,
    beaconRingInner: null,
    beaconCore: null,
    beaconBeam: null,
    beaconLight: null,
    blastDoor: null,
    blastDoorCollider: null,
    facilityStripMats: [],
    facilityInteriorLights: [],
    roofBeacon: null,
    crystalLights: [],
    lanternLights: [],
    lanternBulbs: [],
    birds: [],
    palmTops: [],
    godRays: [],
  };

  // ---- Shared PBR Material Library ----
  const woodPBR = createWoodPBR('#725339', '#3f2b1c', 2, 2);
  const darkWoodPBR = createWoodPBR('#4c3523', '#27190e', 2, 2);
  const concPBR = createConcretePBR(3, 2);
  const stonePBR = createStonePBR(2, 2, true);
  const labTilePBR = createLabTilePBR(6, 5);
  const metalPBR = createMetalPBR(2, 2);
  const barkPBR = createBarkPBR(1, 3);

  const woodMat = new THREE.MeshStandardMaterial({ map: woodPBR.map, normalMap: woodPBR.normalMap, roughnessMap: woodPBR.roughnessMap, roughness: 0.86 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ map: darkWoodPBR.map, normalMap: darkWoodPBR.normalMap, roughnessMap: darkWoodPBR.roughnessMap, roughness: 0.9 });
  const concreteMat = new THREE.MeshStandardMaterial({ map: concPBR.map, normalMap: concPBR.normalMap, roughnessMap: concPBR.roughnessMap, roughness: 0.84, metalness: 0.04 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stonePBR.map, normalMap: stonePBR.normalMap, roughnessMap: stonePBR.roughnessMap, roughness: 0.88, normalScale: new THREE.Vector2(1.2, 1.2) });
  const labFloorMat = new THREE.MeshStandardMaterial({ map: labTilePBR.map, normalMap: labTilePBR.normalMap, roughnessMap: labTilePBR.roughnessMap, roughness: 0.36, metalness: 0.14 });
  const metalMat = new THREE.MeshStandardMaterial({ map: metalPBR.map, normalMap: metalPBR.normalMap, roughnessMap: metalPBR.roughnessMap, roughness: 0.52, metalness: 0.72 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#242e33', normalMap: metalPBR.normalMap, roughness: 0.42, metalness: 0.78 });
  const rustyMat = new THREE.MeshStandardMaterial({ color: '#6b4735', normalMap: metalPBR.normalMap, roughness: 0.72, metalness: 0.48 });
  const hazardMat = new THREE.MeshStandardMaterial({ map: createHazardStripeTexture(), roughness: 0.65, metalness: 0.12 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#cfa24e', roughness: 0.25, metalness: 0.88 });
  const barkMat = new THREE.MeshStandardMaterial({ map: barkPBR.map, normalMap: barkPBR.normalMap, roughness: 0.95, normalScale: new THREE.Vector2(1.4, 1.4) });

  // Outdoor materials whose glossiness responds to rain wetness!
  const outdoorWetMats = [woodMat, darkWoodMat, concreteMat, stoneMat, metalMat];

  // =========================================================================
  // 1. ARRIVAL WOODEN PIER (INDIVIDUAL PLANKS, CROSS-BRACING, ROPES & BOAT)
  // =========================================================================
  const pierGroup = new THREE.Group();
  // Stringer beams under planks
  [-1.9, 0, 1.9].forEach((sx) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 22), darkWoodMat);
    beam.position.set(sx, 1.72, 60.2);
    pierGroup.add(beam);
  });
  // Spaced timber planks for crisp gap shadows
  const plankGeo = new THREE.BoxGeometry(4.8, 0.12, 0.52);
  for (let z = 49.6; z <= 70.8; z += 0.62) {
    const pl = new THREE.Mesh(plankGeo, Math.random() > 0.25 ? woodMat : darkWoodMat);
    pl.position.set(0, 1.98 + (Math.random() - 0.5) * 0.025, z);
    pl.rotation.z = (Math.random() - 0.5) * 0.014;
    pl.receiveShadow = true;
    pl.castShadow = true;
    pierGroup.add(pl);
  }
  // Pilings, rope wraps, bollards & diagonal bracing
  const pilingGeo = new THREE.CylinderGeometry(0.2, 0.25, 6.4, 10);
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#b89e72', roughness: 0.96 });
  for (let z = 51; z <= 70; z += 4.7) {
    for (const sx of [-2.12, 2.12]) {
      const p = new THREE.Mesh(pilingGeo, darkWoodMat);
      p.position.set(sx, -0.35, z);
      p.castShadow = true;
      pierGroup.add(p);
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 6, 12), ropeMat);
      wrap.rotation.x = Math.PI / 2;
      wrap.position.set(sx, 2.38, z);
      pierGroup.add(wrap);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.72, 10), darkWoodMat);
      cap.position.set(sx, 2.42, z);
      pierGroup.add(cap);
    }
    // Cross brace
    const brace = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 0.14), darkWoodMat);
    brace.position.set(0, 0.9, z);
    pierGroup.add(brace);
  }
  // Pier rope cargo coil & welcome lantern posts
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.1, 8, 16), ropeMat);
  coil.rotation.x = Math.PI / 2;
  coil.position.set(1.5, 2.1, 66.2);
  pierGroup.add(coil);
  addLanternPost(pierGroup, -2.12, 2.04, 55.8, '#ffbe6b', false);
  addLanternPost(pierGroup, 2.12, 2.04, 65.0, '#ffbe6b', false);
  envGroup.add(pierGroup);

  // Sculpted Stranded Wooden Skiff with curved gunwales, benches & oars
  const boat = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ map: woodPBR.map, normalMap: woodPBR.normalMap, color: '#6b4730', roughness: 0.85 });
  const hullBody = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.82, 4.4, 12, 1, true, 0, Math.PI), hullMat);
  hullBody.rotation.set(Math.PI / 2, Math.PI / 2, 0);
  hullBody.rotation.z = Math.PI / 2;
  hullBody.scale.set(0.88, 1, 1.0);
  hullBody.material.side = THREE.DoubleSide;
  hullBody.castShadow = true;
  boat.add(hullBody);
  const keel = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 4.2), darkWoodMat);
  keel.position.y = -0.35;
  boat.add(keel);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.75, 8), hullMat);
  bow.rotation.x = -Math.PI / 2;
  bow.position.set(0, 0.18, -2.85);
  boat.add(bow);
  [-1.0, 0.45, 1.6].forEach((bz) => {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.1, 0.42), woodMat);
    bench.position.set(0, 0.34, bz);
    boat.add(bench);
  });
  // Oar resting diagonally across bench
  const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 3.1, 6), woodMat);
  oar.rotation.set(Math.PI / 2, 0.25, 0.08);
  oar.position.set(0.28, 0.44, 0.2);
  boat.add(oar);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.72), woodMat);
  blade.position.set(-0.08, 0.38, -1.25);
  blade.rotation.y = 0.25;
  boat.add(blade);

  const boatY = getTerrainHeight(-10.5, 52.5);
  boat.position.set(-10.5, boatY + 0.5, 52.5);
  boat.rotation.set(0.08, 0.58, -0.18);
  envGroup.add(boat);
  colliders.cylinders.push({ x: -10.5, z: 52.5, r: 2.0 });

  // =========================================================================
  // 2. SURVIVOR CAMP (CAMPFIRE, DETAILED A-FRAME TENT, CRATES & LANTERN)
  // =========================================================================
  const campX = LANDMARKS.camp.x;
  const campZ = LANDMARKS.camp.z;
  const campY = LANDMARKS.camp.y;

  const fireGroup = new THREE.Group();
  fireGroup.position.set(campX, campY, campZ);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25 + (i % 2) * 0.06, 1), stoneMat);
    s.position.set(Math.cos(a) * 0.88, 0.12, Math.sin(a) * 0.88);
    s.castShadow = true;
    fireGroup.add(s);
  }
  const emberBed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.7, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: '#2b1208', emissive: '#ff480a', emissiveIntensity: 1.4, roughness: 0.9 })
  );
  emberBed.position.y = 0.04;
  fireGroup.add(emberBed);
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.38, 7), barkMat);
    log.rotation.z = Math.PI / 2 - 0.18;
    log.rotation.y = (i / 4) * Math.PI;
    log.position.y = 0.2;
    fireGroup.add(log);
  }
  const glowTex = createSoftGlowTexture('rgba(255,190,90,1)', 'rgba(255,60,10,0)');
  const flame = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  flame.position.y = 0.88;
  flame.scale.set(2.1, 2.5, 1);
  fireGroup.add(flame);
  animated.flameSprites.push(flame);

  const fireLight = new THREE.PointLight('#ff943b', 5.2, 24, 1.45);
  fireLight.position.set(0, 1.45, 0);
  fireGroup.add(fireLight);
  animated.fireLights.push({ light: fireLight, base: 5.2, phase: 0 });
  envGroup.add(fireGroup);

  // Canvas expedition A-frame tent with ridge pole
  const tentGroup = new THREE.Group();
  tentGroup.position.set(campX + 4.8, campY, campZ - 2.6);
  tentGroup.rotation.y = 0.52;
  const tentMat = new THREE.MeshStandardMaterial({ color: '#b58450', roughness: 0.94, side: THREE.DoubleSide });
  const tentBody = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 2.0, 3.6, 3), tentMat);
  tentBody.rotation.z = Math.PI / 2;
  tentBody.scale.set(1.0, 1.0, 1.0);
  tentBody.position.y = 1.0;
  tentBody.castShadow = true;
  tentBody.receiveShadow = true;
  tentGroup.add(tentBody);
  [-1.82, 1.82].forEach((tx) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.15, 6), woodMat);
    pole.position.set(tx, 1.05, 0);
    tentGroup.add(pole);
  });
  envGroup.add(tentGroup);
  colliders.cylinders.push({ x: campX + 4.8, z: campZ - 2.6, r: 1.8 });

  // Camp supply crates (Dr. Vance's journal sits here!)
  const crate = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.86, 0.96), woodMat);
  crate.position.set(campX + 2.5, campY + 0.43, campZ + 0.3);
  crate.rotation.y = -0.35;
  crate.castShadow = true;
  crate.receiveShadow = true;
  envGroup.add(crate);
  colliders.cylinders.push({ x: campX + 2.5, z: campZ + 0.3, r: 0.8 });

  // Barrel & camp bench log
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.95, 12), rustyMat);
  barrel.position.set(campX + 1.5, campY + 0.48, campZ - 1.2);
  barrel.castShadow = true;
  envGroup.add(barrel);
  const sitLog = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 2.6, 8), barkMat);
  sitLog.rotation.z = Math.PI / 2;
  sitLog.rotation.y = -0.5;
  sitLog.position.set(campX - 2.2, campY + 0.22, campZ + 1.2);
  sitLog.castShadow = true;
  envGroup.add(sitLog);

  // =========================================================================
  // 3. GUIDING IRON-BRACKET LANTERN POSTS
  // =========================================================================
  function addLanternPost(parent, x, baseY, z, colorHex = '#ffbe6b', addLight = true) {
    const g = new THREE.Group();
    g.position.set(x, baseY, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.115, 2.45, 8), darkWoodMat);
    post.position.y = 1.22;
    post.castShadow = true;
    g.add(post);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.08), darkMetalMat);
    arm.position.set(0.28, 2.32, 0);
    g.add(arm);

    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 8), darkMetalMat);
    hood.position.set(0.52, 2.2, 0);
    g.add(hood);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 1.85,
      roughness: 0.18,
    });
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 8), bulbMat);
    bulb.position.set(0.52, 2.02, 0);
    g.add(bulb);
    animated.lanternBulbs.push(bulbMat);

    if (addLight) {
      const lt = new THREE.PointLight(colorHex, 2.2, 14, 1.55);
      lt.position.set(0.52, 2.0, 0);
      g.add(lt);
      animated.lanternLights.push(lt);
    }
    parent.add(g);
  }

  [
    [3.8, 38, '#ffbe6b'],
    [-3.6, 27, '#ffbe6b'],
    [3.4, 16, '#ffbe6b'],
    [16, 13.5, '#ffbe6b'],
    [32, 10.5, '#ffbe6b'],
    [-12, 8.0, '#6ce5e8'],
    [-21, -4.0, '#6ce5e8'],
    [-3.6, 2.0, '#ffbe6b'],
    [14, -15.5, '#ffd089'],
  ].forEach(([lx, lz, col]) => {
    addLanternPost(envGroup, lx, getTerrainHeight(lx, lz), lz, col, true);
  });

  // =========================================================================
  // 4. RUINED WATCHTOWER (EASTERN HEADLAND)
  // =========================================================================
  const wtX = LANDMARKS.watchtower.x;
  const wtZ = LANDMARKS.watchtower.z;
  const wtY = LANDMARKS.watchtower.y;
  const wtGroup = new THREE.Group();
  wtGroup.position.set(wtX, wtY, wtZ);

  const wtBase = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.4, 0.65, 16), stoneMat);
  wtBase.position.y = 0.04;
  wtBase.receiveShadow = true;
  wtGroup.add(wtBase);

  const wtTower = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 3.35, 11.4, 16), stoneMat);
  wtTower.position.set(-1.1, 5.7, -1.6);
  wtTower.castShadow = true;
  wtTower.receiveShadow = true;
  wtGroup.add(wtTower);
  colliders.cylinders.push({ x: wtX - 1.1, z: wtZ - 1.6, r: 3.2 });

  // Stone banding rings & dark slit window recesses
  [3.6, 7.6].forEach((ry) => {
    const band = new THREE.Mesh(new THREE.TorusGeometry(ry < 5 ? 3.16 : 2.94, 0.14, 8, 18), stoneMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(-1.1, ry, -1.6);
    wtGroup.add(band);
  });
  const slitMat = new THREE.MeshStandardMaterial({ color: '#0c1418', roughness: 0.95 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.35, 0.25), slitMat);
    slit.position.set(-1.1 + Math.cos(a) * 2.92, 6.2, -1.6 + Math.sin(a) * 2.92);
    slit.rotation.y = -a + Math.PI / 2;
    wtGroup.add(slit);
  }

  // Steel climb ladder along exterior
  [-0.25, 0.25].forEach((lx) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 10.6, 6), rustyMat);
    rail.position.set(1.85 + lx * 0.2, 5.6, -1.1 + lx);
    wtGroup.add(rail);
  });
  for (let ry = 1.0; ry <= 10.4; ry += 0.72) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.56, 6), rustyMat);
    rung.rotation.x = Math.PI / 2;
    rung.position.set(1.85, ry, -1.1);
    wtGroup.add(rung);
  }

  const parapet = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 2.85, 1.3, 14), stoneMat);
  parapet.position.set(-1.1, 11.5, -1.6);
  wtGroup.add(parapet);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.1, 0.7), stoneMat);
    merlon.position.set(-1.1 + Math.cos(a) * 2.9, 12.5, -1.6 + Math.sin(a) * 2.9);
    merlon.rotation.y = -a + Math.PI / 2;
    wtGroup.add(merlon);
  }

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.14, 5.2, 8), rustyMat);
  mast.position.set(-1.1, 14.6, -1.6);
  wtGroup.add(mast);
  const wtDish = new THREE.Mesh(new THREE.SphereGeometry(1.55, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), rustyMat);
  wtDish.material.side = THREE.DoubleSide;
  wtDish.position.set(-0.2, 13.8, -0.7);
  wtDish.rotation.set(1.9, 0.5, 0);
  wtGroup.add(wtDish);

  // Generator cabinet (Power Cell Alpha spot)
  const genBox = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.08, 1.12), metalMat);
  genBox.position.set(2.4, 0.82, 1.9);
  genBox.castShadow = true;
  wtGroup.add(genBox);
  const genPanel = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.08), hazardMat);
  genPanel.position.set(2.4, 0.82, 2.48);
  wtGroup.add(genPanel);
  colliders.cylinders.push({ x: wtX + 2.4, z: wtZ + 1.9, r: 0.95 });

  // Ruined wall & oil drum storytelling
  const ruinWall = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 0.8), stoneMat);
  ruinWall.position.set(-4.3, 1.1, 2.8);
  ruinWall.rotation.y = 0.6;
  ruinWall.castShadow = true;
  wtGroup.add(ruinWall);

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.92, 12), rustyMat);
  drum.position.set(3.6, 0.72, -1.0);
  drum.castShadow = true;
  wtGroup.add(drum);

  const wtLantern = new THREE.PointLight('#ffaa55', 2.8, 20, 1.45);
  wtLantern.position.set(2.5, 2.7, -0.5);
  wtGroup.add(wtLantern);
  envGroup.add(wtGroup);

  // =========================================================================
  // 5. HIDDEN CRYSTAL CAVE (BASALT RIBS, STALACTITES, WET FLOOR & CRYSTALS)
  // =========================================================================
  const caveGroup = new THREE.Group();
  const caveX = -24;
  const caveZ = -21.5;
  const caveY = 2.15;
  caveGroup.position.set(caveX, caveY, caveZ);

  const caveRockMat = new THREE.MeshStandardMaterial({
    color: '#2e3c42',
    normalMap: stonePBR.normalMap,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughness: 0.42, // Wet cave stone catches crystal specular sheen!
    metalness: 0.08,
  });

  const caveFloor = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.0, 0.42, 18), caveRockMat);
  caveFloor.position.y = -0.1;
  caveFloor.receiveShadow = true;
  caveGroup.add(caveFloor);

  const wallArc = [
    [-6.6, 3.0,  6.2, 2.8, 6.2, 3.2],
    [ 6.6, 3.0,  6.2, 2.8, 6.2, 3.2],
    [ 0.0, 6.4,  6.5, 8.6, 2.8, 3.2],
    [-7.8, 3.4,  0.2, 3.4, 7.2, 7.8],
    [ 7.8, 3.4,  0.2, 3.4, 7.2, 7.8],
    [ 0.0, 3.8, -6.8, 14.8, 8.2, 4.2],
    [ 0.0, 7.2, -0.4, 15.6, 2.8, 13.8],
  ];
  wallArc.forEach(([x, y, z, w, h, d]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), caveRockMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    caveGroup.add(m);
  });

  // Hanging basalt stalactites inside cavern roof
  for (let i = 0; i < 14; i++) {
    const sx = (rand(i * 3.1) - 0.5) * 10.5;
    const sz = (rand(i * 7.4) - 0.5) * 9.0 - 0.8;
    const len = 1.0 + rand(i * 5.2) * 1.65;
    const st = new THREE.Mesh(new THREE.ConeGeometry(0.32 + rand(i) * 0.25, len, 7), caveRockMat);
    st.rotation.x = Math.PI;
    st.position.set(sx, 5.95 - len * 0.42, sz);
    caveGroup.add(st);
  }

  colliders.boxes.push(
    { minX: caveX - 9.4, maxX: caveX - 6.0, minZ: caveZ - 8.5, maxZ: caveZ + 7.5, active: true },
    { minX: caveX + 6.0, maxX: caveX + 9.4, minZ: caveZ - 8.5, maxZ: caveZ + 7.5, active: true },
    { minX: caveX - 8.0, maxX: caveX + 8.0, minZ: caveZ - 8.8, maxZ: caveZ - 4.7, active: true }
  );

  for (let i = 0; i < 8; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35 + (i % 3) * 0.42, 1), stoneMat);
    b.position.set(side * (4.1 + (i % 4) * 0.72), 0.7 + (i % 2) * 1.25, 7.8 - (i % 2) * 1.0);
    b.castShadow = true;
    caveGroup.add(b);
  }

  // Translucent glossy Aquamarine Crystals
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: '#5cf2ff',
    emissive: '#13c4dc',
    emissiveIntensity: 1.65,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.9,
  });
  [
    [-4.8, 0.2, 1.5, 1.3], [4.7, 0.2, 2.2, 1.15],
    [-3.5, 0.2, -3.4, 1.6], [3.8, 0.2, -3.1, 1.4],
    [0.0, 0.2, -4.1, 1.1],
    [-4.1, 0.2, 7.3, 0.95], [4.1, 0.2, 7.3, 0.95],
  ].forEach(([cx, cy, cz, s], idx) => {
    const cluster = new THREE.Group();
    cluster.position.set(cx, cy, cz);
    for (let k = 0; k < 4; k++) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.24 * s, (1.2 + k * 0.48) * s, 6), crystalMat);
      shard.position.set((k - 1.5) * 0.24 * s, 0.65 * s, (k % 2 - 0.5) * 0.24 * s);
      shard.rotation.set((k - 1.5) * 0.22, idx + k, (k - 1.5) * 0.26);
      cluster.add(shard);
    }
    caveGroup.add(cluster);
  });

  const cavePedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 1.08, 1.15, 8), stoneMat);
  cavePedestal.position.set(0, 0.55, -1.6);
  caveGroup.add(cavePedestal);
  colliders.cylinders.push({ x: caveX, z: caveZ - 1.6, r: 0.9 });

  const caveLight1 = new THREE.PointLight('#2ee8ff', 5.6, 24, 1.35);
  caveLight1.position.set(0, 3.6, -1.4);
  const caveLight2 = new THREE.PointLight('#1ccde6', 3.4, 16, 1.45);
  caveLight2.position.set(0, 2.8, 6.2);
  caveGroup.add(caveLight1, caveLight2);
  animated.crystalLights.push(caveLight1, caveLight2);
  envGroup.add(caveGroup);

  // =========================================================================
  // 6. ANCIENT MONOLITH STONE CIRCLE
  // =========================================================================
  const mx = LANDMARKS.monolith.x;
  const mz = LANDMARKS.monolith.z;
  const my = LANDMARKS.monolith.y;
  const monoGroup = new THREE.Group();
  monoGroup.position.set(mx, my, mz);

  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.2, 0.48, 28), stoneMat);
  plaza.position.y = -0.04;
  plaza.receiveShadow = true;
  monoGroup.add(plaza);

  const runeGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffe29c',
    emissive: '#f5b042',
    emissiveIntensity: 1.75,
    roughness: 0.2,
  });

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const px = Math.cos(a) * 6.4;
    const pz = Math.sin(a) * 6.4;
    const h = 4.6 + (i % 3) * 1.15;
    const stone = new THREE.Mesh(new THREE.BoxGeometry(1.48, h, 0.96), stoneMat);
    stone.position.set(px, h / 2 - 0.1, pz);
    stone.rotation.y = -a + Math.PI / 2;
    stone.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.04;
    stone.castShadow = true;
    stone.receiveShadow = true;
    monoGroup.add(stone);
    colliders.cylinders.push({ x: mx + px, z: mz + pz, r: 0.85 });

    // Beveled cap stone
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.95, 0.4, 4), stoneMat);
    cap.position.set(px, h - 0.05, pz);
    cap.rotation.y = -a + Math.PI / 4;
    monoGroup.add(cap);

    const glyph = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.45, 0.12), runeGlowMat);
    glyph.position.set(Math.cos(a) * 5.9, 2.25, Math.sin(a) * 5.9);
    glyph.rotation.y = -a + Math.PI / 2;
    monoGroup.add(glyph);
  }

  // Ceremonial stone arch lintel on north pair
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.85, 1.15), stoneMat);
  lintel.position.set(-1.5, 5.15, -5.6);
  lintel.rotation.y = -0.25;
  lintel.castShadow = true;
  monoGroup.add(lintel);

  const altar = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.62, 1.1, 10), stoneMat);
  altar.position.y = 0.55;
  altar.castShadow = true;
  monoGroup.add(altar);
  colliders.cylinders.push({ x: mx, z: mz, r: 1.35 });

  const monoLight = new THREE.PointLight('#ffcb6b', 3.8, 22, 1.4);
  monoLight.position.set(0, 3.1, 0);
  monoGroup.add(monoLight);
  envGroup.add(monoGroup);

  // =========================================================================
  // 7. ABANDONED RESEARCH FACILITY ("STATION HELIOS-04") — FULL AAA REDESIGN
  // =========================================================================
  const fx = LANDMARKS.facility.x;
  const fz = LANDMARKS.facility.z;
  const fy = LANDMARKS.facility.y;
  const facGroup = new THREE.Group();
  facGroup.position.set(fx, fy, fz);

  // Concrete exterior apron + hazard border
  const apron = new THREE.Mesh(new THREE.BoxGeometry(21.4, 0.36, 22.8), concreteMat);
  apron.position.set(0, -0.02, 2.2);
  apron.receiveShadow = true;
  facGroup.add(apron);

  const hazApron = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.03, 1.4), hazardMat);
  hazApron.position.set(0, 0.175, 9.65);
  facGroup.add(hazApron);

  // Glossy interior epoxy tiled lab floor
  const labFloor = new THREE.Mesh(new THREE.BoxGeometry(17.8, 0.06, 15.6), labFloorMat);
  labFloor.position.set(0, 0.17, 0.0);
  labFloor.receiveShadow = true;
  facGroup.add(labFloor);

  // Front entrance steps
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.25, 1.6), concreteMat);
  step1.position.set(0, -0.08, 14.0);
  facGroup.add(step1);

  const wallH = 6.2;
  const addWall = (x, y, z, w, h, d, mat = concreteMat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    facGroup.add(m);
    return m;
  };

  // Core structure shell
  addWall(0, wallH / 2, -8.0, 18.8, wallH, 0.65);
  addWall(-9.1, wallH / 2, 0.0, 0.65, wallH, 16.4);
  addWall( 9.1, wallH / 2, 0.0, 0.65, wallH, 16.4);
  addWall(0, wallH + 0.3, 0.0, 19.8, 0.6, 17.8);
  // Roof parapet fascia trim
  addWall(0, wallH + 0.72, -8.65, 19.8, 0.35, 0.5, darkMetalMat);
  addWall(0, wallH + 0.72,  8.65, 19.8, 0.35, 0.5, darkMetalMat);
  addWall(-9.65, wallH + 0.72, 0, 0.5, 0.35, 17.8, darkMetalMat);
  addWall( 9.65, wallH + 0.72, 0, 0.5, 0.35, 17.8, darkMetalMat);

  // Exterior structural concrete buttress pilasters
  [-9.1, -4.6, 4.6, 9.1].forEach((bx) => {
    addWall(bx, wallH / 2, 8.35, 0.72, wallH + 0.1, 0.7, concreteMat);
    addWall(bx, wallH / 2, -8.35, 0.72, wallH + 0.1, 0.7, concreteMat);
  });

  // Cantilevered industrial entrance awning with diagonal steel support struts
  addWall(0, 4.95, 9.75, 13.0, 0.42, 3.8, metalMat);
  [-5.6, 5.6].forEach((sx) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.95, 10), darkMetalMat);
    col.position.set(sx, 2.48, 11.2);
    col.castShadow = true;
    facGroup.add(col);
  });

  // Front left & right walls leaving wide doorway (x in [-2.05, +2.05])
  addWall(-5.65, wallH / 2, 8.0, 7.2, wallH, 0.65);
  addWall( 5.65, wallH / 2, 8.0, 7.2, wallH, 0.65);
  addWall(0, 5.2, 8.0, 4.2, 2.0, 0.65);

  // Framed & mullioned reflective observation windows
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#1b4752',
    emissive: '#0a2933',
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.25,
    reflectivity: 1.0,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.68,
  });
  [-5.7, 5.7].forEach((wx) => {
    addWall(wx, 2.9, 8.36, 4.0, 2.0, 0.14, glassMat);
    addWall(wx, 3.9, 8.42, 4.2, 0.14, 0.2, darkMetalMat);
    addWall(wx, 1.9, 8.42, 4.2, 0.14, 0.2, darkMetalMat);
    addWall(wx, 2.9, 8.42, 0.12, 2.0, 0.2, darkMetalMat); // Center mullion
  });

  // Crisp illuminated Station Helios-04 Signage
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(7.6, 1.9),
    new THREE.MeshBasicMaterial({ map: createFacilitySignTexture() })
  );
  signMesh.position.set(0, 6.02, 11.72);
  facGroup.add(signMesh);
  addWall(0, 6.02, 11.58, 7.9, 2.15, 0.24, darkMetalMat);

  // Rooftop Architecture: HVAC units, angled solar panel array, satellite dish & aviation mast
  [[-6.0, -3.5], [1.8, -5.2]].forEach(([hx, hz]) => {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 1.8), metalMat);
    hvac.position.set(hx, wallH + 1.18, hz);
    hvac.castShadow = true;
    facGroup.add(hvac);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 14), darkMetalMat);
    fan.position.set(hx, wallH + 1.8, hz);
    facGroup.add(fan);
  });
  const solarMat = new THREE.MeshStandardMaterial({ color: '#112c4d', roughness: 0.18, metalness: 0.72 });
  [-1.8, 1.8, 5.2].forEach((px) => {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 1.5), solarMat);
    panel.position.set(px, wallH + 1.35, 3.6);
    panel.rotation.x = 0.42;
    facGroup.add(panel);
  });
  const roofPole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.24, 6.8, 10), darkMetalMat);
  roofPole.position.set(6.2, wallH + 3.7, -3.2);
  facGroup.add(roofPole);
  const roofBeaconMat = new THREE.MeshBasicMaterial({ color: '#ff3b3b' });
  const roofBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), roofBeaconMat);
  roofBeacon.position.set(6.2, wallH + 7.2, -3.2);
  facGroup.add(roofBeacon);
  animated.roofBeacon = roofBeaconMat;

  const roofDish = new THREE.Mesh(new THREE.SphereGeometry(2.55, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.44), metalMat);
  roofDish.material.side = THREE.DoubleSide;
  roofDish.position.set(-4.6, wallH + 2.2, 2.2);
  roofDish.rotation.set(Math.PI * 0.78, 0.45, 0);
  facGroup.add(roofDish);

  // Exterior Emergency Light Strips (Red -> Cyan when powered!)
  const stripMat = new THREE.MeshStandardMaterial({
    color: '#ff4848',
    emissive: '#ff2b2b',
    emissiveIntensity: 1.75,
    roughness: 0.22,
  });
  animated.facilityStripMats.push(stripMat);
  addWall(-2.35, 2.4, 8.38, 0.22, 3.6, 0.15, stripMat);
  addWall( 2.35, 2.4, 8.38, 0.22, 3.6, 0.15, stripMat);
  addWall(0, 4.35, 8.38, 4.9, 0.22, 0.15, stripMat);

  // Reinforced Hydraulic Blast Door
  const blastDoor = new THREE.Mesh(new THREE.BoxGeometry(4.1, 4.2, 0.44), metalMat);
  blastDoor.position.set(0, 2.1, 8.0);
  const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.34, 0.5), stripMat);
  doorStripe.position.set(0, 0.25, 0);
  const doorHaz = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.42, 0.48), hazardMat);
  doorHaz.position.set(0, -1.65, 0);
  blastDoor.add(doorStripe, doorHaz);
  facGroup.add(blastDoor);
  animated.blastDoor = blastDoor;

  const doorCollider = { minX: fx - 2.15, maxX: fx + 2.15, minZ: fz + 7.5, maxZ: fz + 8.5, active: true, id: 'blastDoor' };
  colliders.boxes.push(doorCollider);
  animated.blastDoorCollider = doorCollider;

  // Facility outer wall colliders
  colliders.boxes.push(
    { minX: fx - 9.6, maxX: fx + 9.6, minZ: fz - 8.5, maxZ: fz - 7.5, active: true },
    { minX: fx - 9.6, maxX: fx - 8.6, minZ: fz - 8.5, maxZ: fz + 8.5, active: true },
    { minX: fx + 8.6, maxX: fx + 9.6, minZ: fz - 8.5, maxZ: fz + 8.5, active: true },
    { minX: fx - 9.5, maxX: fx - 2.05, minZ: fz + 7.5, maxZ: fz + 8.5, active: true },
    { minX: fx + 2.05, maxX: fx + 9.5, minZ: fz + 7.5, maxZ: fz + 8.5, active: true }
  );

  // Exterior Power Junction Box (Right of entrance)
  const juncBox = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.85, 0.78), rustyMat);
  juncBox.position.set(4.6, 1.05, 8.78);
  juncBox.castShadow = true;
  facGroup.add(juncBox);
  const juncHaz = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.28, 0.08), hazardMat);
  juncHaz.position.set(4.6, 1.65, 9.18);
  facGroup.add(juncHaz);

  // Exterior Cipher Security Terminal (Left of entrance)
  const termStand = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.68, 0.76), darkMetalMat);
  termStand.position.set(-3.4, 0.92, 8.78);
  termStand.castShadow = true;
  facGroup.add(termStand);
  const termScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.56), stripMat);
  termScreen.position.set(-3.4, 1.35, 9.17);
  facGroup.add(termScreen);

  // ---- DETAILED INTERIOR: LAB CONSOLES, MONITORS, SPECIMEN BENCH & STORAGE ----
  const waveTex = createMonitorScreenTexture('waveform');
  const radarTex = createMonitorScreenTexture('radar');
  const waveMat = new THREE.MeshBasicMaterial({ map: waveTex });
  const radarMat = new THREE.MeshBasicMaterial({ map: radarTex });

  // Main Lab Desk with Final Report + Telemetry Monitors + Swivel Chair
  const labDesk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.92, 1.32), metalMat);
  labDesk.position.set(-5.2, 0.62, 1.5);
  labDesk.castShadow = true;
  facGroup.add(labDesk);
  colliders.cylinders.push({ x: fx - 5.2, z: fz + 1.5, r: 1.5 });

  [[-6.0, waveMat], [-4.5, radarMat]].forEach(([mx, smat], i) => {
    const mon = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.68, 0.1), darkMetalMat);
    mon.position.set(mx, 1.48, 1.15);
    mon.rotation.y = i === 0 ? 0.25 : -0.18;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.58), smat);
    screen.position.z = 0.056;
    mon.add(screen);
    facGroup.add(mon);
  });

  // Tipped swivel chair (environmental storytelling!)
  const chairSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.08, 12), darkMetalMat);
  chairSeat.position.set(-5.1, 0.48, 2.75);
  chairSeat.rotation.z = 0.2;
  facGroup.add(chairSeat);

  // Right-side Scientific Specimen Workbench + Glowing Glass Containment Jars
  const bench = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.92, 1.25), metalMat);
  bench.position.set(5.4, 0.62, 1.8);
  bench.castShadow = true;
  facGroup.add(bench);
  colliders.cylinders.push({ x: fx + 5.4, z: fz + 1.8, r: 1.45 });

  const jarGlassMat = new THREE.MeshPhysicalMaterial({ color: '#8af4ff', roughness: 0.05, transparent: true, opacity: 0.52, clearcoat: 1 });
  const sampleMat = new THREE.MeshStandardMaterial({ color: '#52ffc8', emissive: '#1ccda0', emissiveIntensity: 1.5 });
  [4.3, 5.4, 6.5].forEach((jx, idx) => {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.62, 12), jarGlassMat);
    jar.position.set(jx, 1.38, 1.8);
    facGroup.add(jar);
    const coreS = new THREE.Mesh(new THREE.OctahedronGeometry(0.08 + idx * 0.015, 0), sampleMat);
    coreS.position.set(jx, 1.35, 1.8);
    facGroup.add(coreS);
  });

  // Back-left Storage Rack & Supply Crates
  const rack = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.9, 0.85), darkMetalMat);
  rack.position.set(-6.8, 1.6, -6.5);
  facGroup.add(rack);
  [-7.5, -6.2].forEach((cx, i) => {
    const sc = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.65, 0.72), i === 0 ? woodMat : rustyMat);
    sc.position.set(cx, 0.52, -5.2);
    sc.rotation.y = i * 0.35;
    facGroup.add(sc);
  });
  // Compressed gas cylinders
  [6.6, 7.2, 7.8].forEach((gx) => {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.45, 10), new THREE.MeshStandardMaterial({ color: '#2b5f70', roughness: 0.38, metalness: 0.6 }));
    tank.position.set(gx, 0.9, -6.4);
    facGroup.add(tank);
  });

  // Floor power cables snaking into Resonance Core
  [-1.6, 1.6].forEach((kx) => {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5.4, 8), darkMetalMat);
    cable.rotation.x = Math.PI / 2;
    cable.position.set(kx, 0.22, -5.0);
    facGroup.add(cable);
  });

  // Overhead suspended fluorescent light bars
  [-4.2, 0, 4.2].forEach((lx) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 0.28), stripMat);
    bar.position.set(lx, 5.72, -1.8);
    facGroup.add(bar);
  });

  // Octagonal Resonance Core Containment Platform + 4 Pylons + Gyroscope Rings
  const coreBase = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.9, 0.85, 8), darkMetalMat);
  coreBase.position.set(0, 0.52, -2.5);
  facGroup.add(coreBase);
  colliders.cylinders.push({ x: fx, z: fz - 2.5, r: 2.0 });

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.8, 0.32), metalMat);
    pylon.position.set(Math.cos(a) * 2.1, 2.3, -2.5 + Math.sin(a) * 2.1);
    pylon.rotation.z = Math.cos(a) * 0.16;
    pylon.rotation.x = -Math.sin(a) * 0.16;
    facGroup.add(pylon);
  }

  const coreMat = new THREE.MeshPhysicalMaterial({
    color: '#6df6ff',
    emissive: '#1bd0ea',
    emissiveIntensity: 1.85,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
  });
  const beaconCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), coreMat);
  beaconCore.position.set(0, 2.95, -2.5);
  facGroup.add(beaconCore);
  animated.beaconCore = beaconCore;

  const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.095, 12, 36), brassMat);
  ringOuter.position.set(0, 2.95, -2.5);
  facGroup.add(ringOuter);
  animated.beaconRingOuter = ringOuter;

  const ringInner = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.075, 12, 32), coreMat);
  ringInner.position.set(0, 2.95, -2.5);
  facGroup.add(ringInner);
  animated.beaconRingInner = ringInner;

  const beamGeo = new THREE.CylinderGeometry(0.65, 1.8, 180, 24, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#7ef8ff',
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beaconBeam = new THREE.Mesh(beamGeo, beamMat);
  beaconBeam.position.set(0, 92, -2.5);
  facGroup.add(beaconBeam);
  animated.beaconBeam = beaconBeam;

  const beaconLight = new THREE.PointLight('#4de8ff', 2.8, 28, 1.3);
  beaconLight.position.set(0, 4.0, -2.5);
  facGroup.add(beaconLight);
  animated.beaconLight = beaconLight;

  const entryLight = new THREE.PointLight('#ff4a4a', 3.8, 20, 1.45);
  entryLight.position.set(0, 4.1, 10.4);
  facGroup.add(entryLight);
  animated.facilityInteriorLights.push(entryLight);

  envGroup.add(facGroup);

  // =========================================================================
  // 8. REALISTIC MULTI-SPECIES FOREST (ALPHA-CUTOUT FOLIAGE, FERNS & GOD RAYS)
  // =========================================================================
  const pineLeafTex = createLeafClusterTexture('pine');
  const broadLeafTex = createLeafClusterTexture('broad');
  const palmFrondTex = createLeafClusterTexture('palm');
  const fernTex = createLeafClusterTexture('fern');

  const pineCardMat = new THREE.MeshStandardMaterial({
    map: pineLeafTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.85,
  });
  const broadCardMat = new THREE.MeshStandardMaterial({
    map: broadLeafTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.82,
  });
  const palmFrondMat = new THREE.MeshStandardMaterial({
    map: palmFrondTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.72,
  });
  const fernMat = new THREE.MeshStandardMaterial({
    map: fernTex,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.86,
  });

  const treeCount = qualityPreset.treeCount;
  const pineSpots = [];
  const broadSpots = [];
  let attempts = 0;
  while (pineSpots.length + broadSpots.length < treeCount && attempts < treeCount * 16) {
    attempts++;
    const x = (rand(attempts * 1.13) - 0.5) * 150;
    const z = (rand(attempts * 2.71 + 4) - 0.5) * 140 - 2;
    const y = getTerrainHeight(x, z);
    if (y < 2.35 || y > 22.5) continue;
    if (isClearZone(x, z) || getTrailFactor(x, z) > 0.25) continue;

    let tooClose = false;
    const recent = pineSpots.slice(-28).concat(broadSpots.slice(-28));
    for (const o of recent) {
      if (Math.hypot(x - o.x, z - o.z) < 3.9) { tooClose = true; break; }
    }
    if (tooClose) continue;

    const scale = 0.8 + rand(attempts * 3.9) * 0.75;
    const rotY = rand(attempts * 5.2) * Math.PI * 2;
    if (y > 9.5 || rand(attempts * 7.7) > 0.42) pineSpots.push({ x, y, z, scale, rotY });
    else broadSpots.push({ x, y, z, scale, rotY });
    colliders.cylinders.push({ x, z, r: 0.55 * scale });
  }

  const dummy = new THREE.Object3D();

  // Species 1: Realistic Coastal Pines (furrowed trunks + tiered horizontal feathered needle boughs!)
  const pineTrunkGeo = new THREE.CylinderGeometry(0.14, 0.42, 8.2, 8);
  const pineBoughGeo = new THREE.PlaneGeometry(5.6, 5.6);
  pineBoughGeo.rotateX(-Math.PI / 2);

  const pTrunksIM = new THREE.InstancedMesh(pineTrunkGeo, barkMat, pineSpots.length);
  const pLayers = 5;
  const pBoughsIM = new THREE.InstancedMesh(pineBoughGeo, pineCardMat, pineSpots.length * pLayers);
  pTrunksIM.castShadow = true;
  pBoughsIM.castShadow = true;
  pBoughsIM.receiveShadow = true;

  pineSpots.forEach((t, i) => {
    dummy.position.set(t.x, t.y + 3.9 * t.scale, t.z);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    pTrunksIM.setMatrixAt(i, dummy.matrix);

    for (let l = 0; l < pLayers; l++) {
      const f = l / (pLayers - 1);
      const sz = (1.12 - f * 0.62) * t.scale;
      dummy.position.set(t.x, t.y + (3.6 + f * 4.8) * t.scale, t.z);
      dummy.rotation.set((rand(i * 7 + l) - 0.5) * 0.16, t.rotY + l * 1.15, (rand(i * 9 + l) - 0.5) * 0.16);
      dummy.scale.set(sz, sz, sz);
      dummy.updateMatrix();
      pBoughsIM.setMatrixAt(i * pLayers + l, dummy.matrix);
    }
  });
  envGroup.add(pTrunksIM, pBoughsIM);

  // Species 2: Broadleaf Tropical Canopy Trees (forked trunks + crossed organic foliage puffs!)
  const bTrunkGeo = new THREE.CylinderGeometry(0.18, 0.44, 5.4, 8);
  const bCardGeo = new THREE.PlaneGeometry(5.2, 4.4);
  const bTrunksIM = new THREE.InstancedMesh(bTrunkGeo, barkMat, broadSpots.length);
  const bCardsPerTree = 5;
  const bCardsIM = new THREE.InstancedMesh(bCardGeo, broadCardMat, broadSpots.length * bCardsPerTree);
  bTrunksIM.castShadow = true;
  bCardsIM.castShadow = true;
  bCardsIM.receiveShadow = true;

  broadSpots.forEach((t, i) => {
    dummy.position.set(t.x, t.y + 2.4 * t.scale, t.z);
    dummy.rotation.set(0.06, t.rotY, 0.04);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    bTrunksIM.setMatrixAt(i, dummy.matrix);

    for (let k = 0; k < bCardsPerTree; k++) {
      const a = (k / bCardsPerTree) * Math.PI * 2 + t.rotY;
      const off = (k === 0 ? 0 : 1.15) * t.scale;
      dummy.position.set(t.x + Math.cos(a) * off, t.y + (5.2 + (k % 2) * 1.1) * t.scale, t.z + Math.sin(a) * off);
      dummy.rotation.set((k % 2 === 0 ? 0.45 : -0.35), a, (k - 2) * 0.14);
      dummy.scale.setScalar((0.88 + (k % 3) * 0.16) * t.scale);
      dummy.updateMatrix();
      bCardsIM.setMatrixAt(i * bCardsPerTree + k, dummy.matrix);
    }
  });
  envGroup.add(bTrunksIM, bCardsIM);

  // Species 3: Curved Tropical Beach Palms (segmented curved trunk + arching alpha fronds swaying!)
  const palmSpots = [
    [-16, 48], [-22, 46], [-32, 42], [-46, 39], [-39, 30],
    [16, 46], [23, 44], [32, 41], [41, 39], [48, 32],
  ];
  palmSpots.forEach(([px, pz], idx) => {
    const py = getTerrainHeight(px, pz);
    if (py < 0.7) return;
    const palm = new THREE.Group();
    palm.position.set(px, py, pz);
    const lean = 0.055 + (idx % 3) * 0.015;
    let curX = 0, curY = 0;
    for (let s = 0; s < 6; s++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.15 + (5 - s) * 0.025, 0.18 + (5 - s) * 0.028, 1.4, 8), barkMat);
      seg.position.set(curX, curY + 0.65, 0);
      seg.rotation.z = lean * s;
      seg.castShadow = true;
      palm.add(seg);
      curX -= Math.sin(lean * s) * 1.25;
      curY += Math.cos(lean * s) * 1.25;
    }

    const top = new THREE.Group();
    top.position.set(curX, curY + 0.1, 0);
    // Coconuts
    for (let cn = 0; cn < 3; cn++) {
      const nut = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 7), darkWoodMat);
      nut.position.set(Math.cos(cn * 2.1) * 0.2, -0.15, Math.sin(cn * 2.1) * 0.2);
      top.add(nut);
    }
    // 10 arching feathered alpha-cutout fronds
    for (let f = 0; f < 10; f++) {
      const frond = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 4.4), palmFrondMat);
      const a = (f / 10) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.y = a;
      frond.rotation.x = -Math.PI * 0.36 - (f % 2) * 0.16;
      frond.position.set(0, 0.25, 1.9);
      pivot.add(frond);
      top.add(pivot);
    }
    top.userData = { phase: idx * 1.2 };
    palm.add(top);
    palm.rotation.y = idx * 1.3;
    envGroup.add(palm);
    animated.palmTops.push(top);
    colliders.cylinders.push({ x: px, z: pz, r: 0.45 });
  });

  // Instanced Fern Rosettes (lush tropical undergrowth!)
  const fernGeo = new THREE.PlaneGeometry(1.5, 1.5);
  const fernPositions = [];
  for (let i = 0; i < qualityPreset.fernCount * 2 && fernPositions.length < qualityPreset.fernCount; i++) {
    const x = (rand(i * 3.17 + 44) - 0.5) * 130;
    const z = (rand(i * 5.83 + 19) - 0.5) * 124;
    const y = getTerrainHeight(x, z);
    if (y < 2.25 || y > 16 || isClearZone(x, z) || getTrailFactor(x, z) > 0.32) continue;
    fernPositions.push({ x, y, z, s: 0.72 + rand(i * 6.4) * 0.65, r: rand(i * 2.1) * Math.PI });
  }
  const fernIM = new THREE.InstancedMesh(fernGeo, fernMat, fernPositions.length * 2);
  fernPositions.forEach((f, i) => {
    for (let k = 0; k < 2; k++) {
      dummy.position.set(f.x, f.y + 0.5 * f.s, f.z);
      dummy.rotation.set(0.22, f.r + k * (Math.PI / 2), 0);
      dummy.scale.setScalar(f.s);
      dummy.updateMatrix();
      fernIM.setMatrixAt(i * 2 + k, dummy.matrix);
    }
  });
  envGroup.add(fernIM);

  // Wild grass tufts
  const grassGeo = new THREE.ConeGeometry(0.22, 0.9, 4);
  const grassMat = new THREE.MeshStandardMaterial({ color: '#397336', roughness: 0.9 });
  const grassPos = [];
  for (let i = 0; i < qualityPreset.grassCount * 2 && grassPos.length < qualityPreset.grassCount; i++) {
    const x = (rand(i * 4.13 + 77) - 0.5) * 130;
    const z = (rand(i * 6.27 + 23) - 0.5) * 124;
    const y = getTerrainHeight(x, z);
    if (y < 2.2 || y > 16 || getTrailFactor(x, z) > 0.35 || isClearZone(x, z)) continue;
    grassPos.push({ x, y, z, s: 0.65 + rand(i * 8.1) * 0.85, r: rand(i * 3.1) * Math.PI });
  }
  const grassIM = new THREE.InstancedMesh(grassGeo, grassMat, grassPos.length);
  grassPos.forEach((g, i) => {
    dummy.position.set(g.x, g.y + 0.28 * g.s, g.z);
    dummy.rotation.set(0, g.r, 0);
    dummy.scale.set(g.s, g.s, g.s);
    dummy.updateMatrix();
    grassIM.setMatrixAt(i, dummy.matrix);
  });
  envGroup.add(grassIM);

  // Normal-mapped mossy rocks & coastal boulders
  const boulderGeo = new THREE.DodecahedronGeometry(1.18, 1);
  const boulderPos = [];
  for (let i = 0; i < 180 && boulderPos.length < 52; i++) {
    const x = (rand(i * 9.7 + 12) - 0.5) * 145;
    const z = (rand(i * 3.4 + 91) - 0.5) * 135;
    const y = getTerrainHeight(x, z);
    if (y < 0.8 || y > 24 || isClearZone(x, z) || getTrailFactor(x, z) > 0.28) continue;
    const s = 0.7 + rand(i * 5.6) * 1.45;
    boulderPos.push({ x, y, z, s, rx: rand(i * 1.4), ry: rand(i * 2.5) });
    if (s > 1.1) colliders.cylinders.push({ x, z, r: s * 0.82 });
  }
  const boulderIM = new THREE.InstancedMesh(boulderGeo, stoneMat, boulderPos.length);
  boulderIM.castShadow = true;
  boulderIM.receiveShadow = true;
  boulderPos.forEach((b, i) => {
    dummy.position.set(b.x, b.y + b.s * 0.26, b.z);
    dummy.rotation.set(b.rx * 2, b.ry * 6, 0);
    dummy.scale.set(b.s, b.s * 0.72, b.s * 1.1);
    dummy.updateMatrix();
    boulderIM.setMatrixAt(i, dummy.matrix);
  });
  envGroup.add(boulderIM);

  // Atmospheric Sunlight God-Ray Shafts slanting through the forest!
  if (qualityPreset.godRays !== false) {
    const rayTex = createSoftGlowTexture('rgba(255,238,195,1)', 'rgba(255,220,150,0)');
    const rayMat = new THREE.MeshBasicMaterial({
      map: rayTex,
      transparent: true,
      opacity: 0.085,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    [[8, 22], [-10, 12], [18, -6], [-18, -2], [2, 30]].forEach(([rx, rz]) => {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 24), rayMat);
      ray.position.set(rx, getTerrainHeight(rx, rz) + 10.5, rz);
      ray.rotation.set(0.18, 0.35, -0.34);
      envGroup.add(ray);
      animated.godRays.push(ray);
    });
    animated.rayMat = rayMat;
  }

  // Circling Seabirds
  const birdMat = new THREE.MeshBasicMaterial({ color: '#eef4f7', side: THREE.DoubleSide });
  for (let i = 0; i < 10; i++) {
    const b = new THREE.Group();
    const lw = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.26), birdMat);
    lw.position.x = -0.46; lw.rotation.x = Math.PI / 2;
    const rw = lw.clone(); rw.position.x = 0.46;
    b.add(lw, rw);
    b.userData = { radius: 28 + (i % 4) * 14, height: 24 + (i % 3) * 7, speed: 0.16 + (i % 3) * 0.05, phase: (i / 10) * Math.PI * 2, lw, rw };
    envGroup.add(b);
    animated.birds.push(b);
  }

  scene.add(envGroup);

  return {
    group: envGroup,
    colliders,
    animated,
    setFacilityPowered(powered) {
      const col = powered ? '#34e8ff' : '#ff2b2b';
      for (const m of animated.facilityStripMats) {
        m.color.set(col);
        m.emissive.set(col);
        m.emissiveIntensity = powered ? 2.2 : 1.7;
      }
      for (const lt of animated.facilityInteriorLights) {
        lt.color.set(col);
        lt.intensity = powered ? 4.8 : 3.8;
      }
      if (animated.roofBeacon) animated.roofBeacon.color.set(powered ? '#45f5c6' : '#ff3b3b');
    },
    setWetness(wet) {
      const targetRoughBoost = wet * 0.38;
      woodMat.roughness = 0.86 - targetRoughBoost;
      darkWoodMat.roughness = 0.9 - targetRoughBoost;
      concreteMat.roughness = 0.84 - targetRoughBoost;
      stoneMat.roughness = 0.88 - targetRoughBoost * 1.1;
      metalMat.roughness = 0.52 - targetRoughBoost * 0.45;
      outdoorWetMats.forEach((m) => { m.envMapIntensity = 0.8 + wet * 0.95; });
    },
    setGodRaysVisible(vis) {
      for (const r of animated.godRays) r.visible = vis;
    },
    update(time, dt, state) {
      for (const f of animated.fireLights) {
        f.light.intensity = f.base + Math.sin(time * 9.3 + f.phase) * 0.85 + Math.cos(time * 14.7) * 0.45;
      }
      for (const sp of animated.flameSprites) {
        const s = 1 + Math.sin(time * 12.1) * 0.14;
        sp.scale.set(2.0 * s, 2.4 * (1 + Math.cos(time * 9.7) * 0.16), 1);
      }
      if (animated.roofBeacon) {
        const blink = Math.sin(time * (state.powered ? 2.2 : 4.2)) > 0.25;
        animated.roofBeacon.color.set(state.powered ? (blink ? '#58ffd0' : '#104438') : (blink ? '#ff4444' : '#401111'));
      }
      if (animated.blastDoor) {
        const targetX = state.doorOpen ? 4.35 : 0;
        animated.blastDoor.position.x += (targetX - animated.blastDoor.position.x) * Math.min(1, dt * 2.2);
        if (animated.blastDoorCollider) animated.blastDoorCollider.active = !state.doorOpen;
      }

      const spinMult = state.beaconActive ? 3.8 : state.powered ? 1.5 : 0.4;
      if (animated.beaconCore) {
        animated.beaconCore.rotation.y += dt * 1.1 * spinMult;
        animated.beaconCore.position.y = 2.95 + Math.sin(time * 2.1) * 0.16;
      }
      if (animated.beaconRingOuter) {
        animated.beaconRingOuter.rotation.x += dt * 0.55 * spinMult;
        animated.beaconRingOuter.rotation.y += dt * 0.4 * spinMult;
      }
      if (animated.beaconRingInner) {
        animated.beaconRingInner.rotation.z -= dt * 0.8 * spinMult;
        animated.beaconRingInner.rotation.x += dt * 0.35 * spinMult;
      }
      if (animated.beaconBeam) {
        const targetOp = state.beaconActive ? 0.58 : 0.0;
        animated.beaconBeam.material.opacity += (targetOp - animated.beaconBeam.material.opacity) * Math.min(1, dt * 1.4);
        if (state.beaconActive) {
          const pulse = 1 + Math.sin(time * 3.5) * 0.12;
          animated.beaconBeam.scale.set(pulse, 1, pulse);
        }
      }
      if (animated.beaconLight) {
        animated.beaconLight.intensity = state.beaconActive ? 9.5 + Math.sin(time * 4.2) * 1.8 : (state.powered ? 4.6 : 2.2);
      }

      // Fade god rays gently at night or during rain
      if (animated.rayMat) {
        const targetRay = (!state.isNight && (state.rainIntensity || 0) < 0.35) ? 0.075 : 0.0;
        animated.rayMat.opacity += (targetRay - animated.rayMat.opacity) * Math.min(1, dt * 1.6);
      }

      // Gentle breeze swaying tropical palm fronds
      for (const top of animated.palmTops) {
        top.rotation.z = Math.sin(time * 1.35 + top.userData.phase) * 0.045;
        top.rotation.x = Math.cos(time * 1.05 + top.userData.phase) * 0.03;
      }

      animated.crystalLights.forEach((lt, i) => {
        lt.intensity = (i === 0 ? 5.2 : 3.2) + Math.sin(time * 1.8 + i) * 0.65;
      });
      const lanternMult = state.isNight ? 1.55 : 0.65;
      for (const lt of animated.lanternLights) lt.intensity = 2.1 * lanternMult;

      for (const b of animated.birds) {
        const u = b.userData;
        const a = time * u.speed + u.phase;
        b.position.set(Math.cos(a) * u.radius, u.height + Math.sin(time * 0.6 + u.phase) * 1.5, Math.sin(a) * u.radius - 10);
        b.rotation.y = -a;
        const flap = Math.sin(time * 5.2 + u.phase * 4) * 0.38;
        u.lw.rotation.y = flap;
        u.rw.rotation.y = -flap;
      }
    },
  };
}
