import { garden } from "./motion-garden.ts";
import * as T from "three";

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const tau = Math.PI * 2;
const up = v(0, 1, 0);
const ease = (x: number) =>
  0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));

// Solve the knee from fixed-length thigh and shin segments in the sagittal plane.
function leg(hip: T.Vector3, foot: T.Vector3) {
  const delta = foot.clone().sub(hip);
  const bend = Math.sqrt(Math.max(0, 0.443 ** 2 - delta.lengthSq() / 4));
  return hip
    .clone()
    .lerp(foot, 0.5)
    .addScaledVector(v(-delta.y, delta.x, 0).normalize(), bend);
}
export function posture(action: number, t: number) {
  const walk = action === 0,
    chair = action === 2;
  const cycle = (1 - Math.cos(t * tau)) / 2;
  const depth = chair ? 1 - cycle : cycle;
  const pelvis = walk
    ? v(0, 0.918 - 0.028 * Math.cos(2 * t * tau), 0.025 * Math.sin(t * tau))
    : v(
        -(chair ? 0.39 : 0.295) * depth,
        0.954 - (chair ? 0.415 : 0.335) * depth,
        0,
      );
  const lean = walk
    ? 0.09
    : chair
      ? 0.05 + 0.48 * Math.sin(Math.PI * depth)
      : 0.05 + 0.54 * depth;
  const neck = pelvis
    .clone()
    .add(v(0.56 * Math.sin(lean), 0.56 * Math.cos(lean), 0));
  const head = neck.clone().add(v(0.048, 0.184, 0));
  const sides = [1, -1].map((side) => {
    const u = (t + (side === 1 ? 0 : 0.5)) % 1;
    const swing = Math.max(0, (u - 0.6) / 0.4);
    const x = walk ? (u < 0.6 ? 0.3 - u : 0.3 * -1 + 0.6 * ease(swing)) : 0;
    const height = walk ? 0.136 * Math.sin(swing * Math.PI) ** 2 : 0;
    const z = side * (walk ? 0.101 : 0.145);
    const hip = pelvis.clone().add(v(0, 0, z));
    const ankle = v(x, 0.08 + height, z);
    const knee = leg(hip, ankle);
    const shoulder = neck
      .clone()
      .add(v(walk ? -0.036 * Math.cos(u * tau) : 0, -0.045, side * 0.201));
    const arm = walk ? -0.47 * Math.cos(u * tau) : 1.45 * depth;
    const elbow = shoulder
      .clone()
      .add(v(0.295 * Math.sin(arm), -0.295 * Math.cos(arm), side * 0.022));
    const fore = arm + (walk ? 0.46 : 0.15);
    const hand = elbow
      .clone()
      .add(v(0.32 * Math.sin(fore), -0.32 * Math.cos(fore), 0));
    const toe = ankle
      .clone()
      .add(v(0.159, -0.037 - 0.045 * Math.sin(swing * Math.PI) ** 2, 0));
    return { hip, knee, ankle, toe, shoulder, elbow, hand };
  });
  return { pelvis, neck, head, sides, lean };
}

export function createScene(host: HTMLDivElement) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { antialias: true, alpha: true });
  const renderer = context
    ? new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
    : null;
  const flat = renderer ? null : canvas.getContext("2d");
  host.prepend(canvas);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 30);
  const geometries = new Set<T.BufferGeometry>(),
    materials = new Set<T.Material>();
  const stage = renderer ? garden(scene, renderer) : null;
  const sphere = new T.SphereGeometry(1, 24, 18);
  const unit = new T.CylinderGeometry(1, 1, 1, 20);
  const paint = (color: number) =>
    new T.MeshPhysicalMaterial({
      color,
      roughness: 0.84,
      metalness: 0,
      clearcoat: 0,
      clearcoatRoughness: 0.21,
    });
  const ivory = paint(0xd7e7f4),
    dark = paint(0x203349),
    mint = paint(0x69dfbf),
    blue = paint(0x94a8cc);
  const gold = new T.MeshBasicMaterial({ color: 0xffd679 });
  const ink = new T.MeshBasicMaterial({ color: 0x347078 });
  function mesh(g: T.BufferGeometry, m: T.Material) {
    const obj = new T.Mesh(g, m);
    scene.add(obj);
    return obj;
  }
  const ellipsoid = (m: T.Material, x: number, y = x, z = x) => {
    const obj = mesh(sphere, m);
    obj.scale.set(x, y, z);
    return obj;
  };
  // Each profile runs along the local Y axis, from proximal to distal joint.
  function shell(material: T.Material, profile: number[][]) {
    return mesh(
      new T.LatheGeometry(
        profile.map(([y, r]) => new T.Vector2(r, y)),
        32,
      ),
      material,
    );
  }
  function segment(m: T.Material, r: number) {
    const obj = mesh(unit, m);
    return (a: T.Vector3, b: T.Vector3) => {
      obj.position.copy(a).lerp(b, 0.5);
      obj.scale.set(r, a.distanceTo(b), r);
      obj.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    };
  }
  function limb(m: T.Material, profile: number[][]) {
    const obj = shell(m, profile);
    return (a: T.Vector3, b: T.Vector3) => {
      obj.position.copy(a);
      obj.scale.y = a.distanceTo(b);
      obj.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    };
  }
  function attach(
    parent: T.Object3D,
    part: T.Mesh,
    x: number,
    y: number,
    z: number,
  ) {
    parent.add(part);
    part.position.set(x, y, z);
    return part;
  }
  function assembly() {
    const group = new T.Group();
    scene.add(group);
    return group;
  }
  const grid = new T.GridHelper(6, 30, 0x4c8189, 0x30505f);
  grid.material.transparent = true;
  grid.material.opacity = 0.26;
  scene.add(grid);
  const rim = mesh(new T.RingGeometry(0.771, 0.778, 96), ink);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.002;
  const seat = new T.Group();
  scene.add(seat);
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const obj = mesh(new T.BoxGeometry(w, h, d), dark);
    obj.position.set(x, y, z);
    seat.add(obj);
  }
  box(-0.46, 0.427, 0, 0.44, 0.046, 0.52);
  box(-0.675, 0.69, 0, 0.035, 0.51, 0.51);
  for (const x of [-0.65, -0.28])
    for (const z of [-0.22, 0.22]) box(x, 0.21, z, 0.035, 0.42, 0.035);
  scene.add(new T.HemisphereLight(0xeaffff, 0x7896ba, 1.24));
  const light = new T.DirectionalLight(0xffffff, 2.1);
  light.position.set(3, 5, 4);
  scene.add(light);
  const back = new T.DirectionalLight(0x7affeb, 2);
  back.position.set(-2, 3, -3);
  scene.add(back);
  const sensor = new T.MeshBasicMaterial({ color: 0x77ffed });
  const skull = assembly();
  attach(skull, ellipsoid(ivory, 0.114, 0.125, 0.108), 0, 0, 0);
  attach(skull, ellipsoid(dark, 0.087, 0.071, 0.11), 0.048, 0.004, 0);
  for (const sign of [-1, 1]) {
    attach(
      skull,
      ellipsoid(sensor, 0.012, 0.028, 0.012),
      0.128,
      0.008,
      sign * 0.04,
    );
    attach(
      skull,
      ellipsoid(dark, 0.047, 0.047, 0.018),
      -0.023,
      0,
      sign * 0.104,
    );
    attach(
      skull,
      ellipsoid(ivory, 0.035, 0.035, 0.013),
      -0.023,
      0,
      sign * 0.116,
    );
    attach(
      skull,
      ellipsoid(sensor, 0.018, 0.018, 0.006),
      -0.023,
      0,
      sign * 0.128,
    );
  }
  const spine = segment(dark, 0.09),
    shoulderBar = segment(dark, 0.056),
    collar = segment(dark, 0.049);
  const chest = assembly();
  const plate = attach(
    chest,
    shell(ivory, [
      [-0.18, 0],
      [-0.17, 0.084],
      [-0.13, 0.098],
      [-0.05, 0.116],
      [0.035, 0.133],
      [0.098, 0.13],
      [0.132, 0.114],
      [0.16, 0.064],
      [0.16, 0],
    ]),
    0,
    0,
    0,
  );
  plate.scale.z = 1.39;
  attach(chest, ellipsoid(dark, 0.019, 0.049, 0.049), 0.13, 0.04, 0);
  attach(chest, ellipsoid(sensor, 0.01, 0.031, 0.031), 0.145, 0.04, 0);
  for (let i = 0; i < 3; i++)
    attach(
      chest,
      ellipsoid(i === 1 ? ivory : dark, 0.106, 0.043, 0.143),
      0,
      -0.16 - i * 0.05,
      0,
    );

  const waist = ellipsoid(dark, 0.128, 0.118, 0.177);
  const limbs = [mint, blue].map((m, i) => {
    const hand = assembly(),
      shoe = assembly(),
      side = i === 0 ? 1 : -1;
    attach(hand, ellipsoid(dark, 0.042, 0.05, 0.026), 0, 0, 0);
    for (let j = 0; j < 4; j++)
      attach(
        hand,
        ellipsoid(dark, 0.009, 0.028 - (j === 0 ? 0.006 : 0), 0.012),
        (j - 1.5) * 0.019,
        -0.049,
        0,
      );
    attach(
      hand,
      ellipsoid(dark, 0.014, 0.03, 0.014),
      0.032,
      -0.012,
      -side * 0.02,
    ).rotation.z = 0.47;
    attach(shoe, ellipsoid(ivory, 0.132, 0.045, 0.056), 0, 0, 0);
    attach(shoe, ellipsoid(dark, 0.136, 0.019, 0.059), 0, -0.043, 0);
    attach(shoe, ellipsoid(ivory, 0.069, 0.046, 0.053), -0.05, 0.019, 0);
    attach(
      shoe,
      ellipsoid(m, 0.067, 0.012, 0.006),
      -0.012,
      0.002,
      side * 0.053,
    ).rotation.z = 0.21;
    for (let j = 0; j < 3; j++)
      attach(
        shoe,
        ellipsoid(dark, 0.005, 0.007, 0.033),
        j * 0.016,
        0.05 - j * 0.006,
        0,
      );
    return {
      thigh: limb(m, [
        [0.06, 0],
        [0.12, 0.074],
        [0.25, 0.084],
        [0.44, 0.081],
        [0.69, 0.066],
        [0.88, 0.052],
        [0.96, 0.049],
        [0.96, 0],
      ]),
      shin: limb(m, [
        [0, 0],
        [0.045, 0.052],
        [0.25, 0.062],
        [0.38, 0.061],
        [0.68, 0.042],
        [0.88, 0.033],
        [0.95, 0.032],
        [0.95, 0],
      ]),
      upper: limb(ivory, [
        [0.08, 0],
        [0.1, 0.055],
        [0.38, 0.059],
        [0.61, 0.055],
        [0.88, 0.044],
        [1, 0.042],
        [1, 0],
      ]),
      lower: limb(ivory, [
        [0.04, 0],
        [0.04, 0.042],
        [0.24, 0.048],
        [0.44, 0.043],
        [0.88, 0.027],
        [0.95, 0.026],
        [0.95, 0],
      ]),
      hip: ellipsoid(m, 0.073),
      knee: ellipsoid(dark, 0.057),
      ankle: ellipsoid(dark, 0.041),
      shoulder: ellipsoid(ivory, 0.071),
      elbow: ellipsoid(dark, 0.046),
      hand,
      shoe,
      shadow: ellipsoid(
        new T.MeshBasicMaterial({
          color: 0x040f19,
          transparent: true,
          opacity: 0.54,
        }),
        0.16,
        0.003,
        0.084,
      ),
    };
  });
  const marker = ellipsoid(gold, 0.025);
  const arc = mesh(new T.TorusGeometry(0.135, 0.005, 8, 48, Math.PI), gold);
  // Keep the tracked knee visible when the other leg passes in front.
  marker.material = new T.MeshBasicMaterial({
    color: 0xffd679,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  marker.renderOrder = 5;
  const arcPositions = arc.geometry.attributes.position;
  const readings = host.parentElement?.querySelector(".model-readout");
  const labels = Array.from(host.querySelectorAll<HTMLElement>("[data-joint]"));
  let width = 1,
    height = 1;
  function resize() {
    width = host.clientWidth;
    height = host.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2);
    if (renderer) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
    } else {
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      flat?.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    const half = Math.max(1.12, (1.05 * height) / width);
    camera.top = half;
    camera.bottom = -half;
    camera.right = (half * width) / height;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
  }
  resize();
  const project = (p: T.Vector3) => {
    const q = p.clone().project(camera);
    return [((1 + q.x) * width) / 2, ((1 - q.y) * height) / 2] as const;
  };
  function draw(action: number, t: number, yaw: number) {
    const { pelvis, neck, head, sides, lean } = posture(action, t);
    camera.position.set(4 * Math.sin(yaw), 1.65, 4 * Math.cos(yaw));
    camera.lookAt(0, 0.87, 0);
    camera.updateMatrixWorld();
    seat.visible = action === 2;
    skull.position.copy(head);
    const phase = t * tau;
    stage?.update(yaw, phase, camera.right);
    const twist = action === 0 ? 0.14 * Math.cos(phase) : 0;
    skull.rotation.set(
      0,
      -twist * 0.35,
      -lean * 0.3 + 0.017 * Math.sin(2 * phase),
    );
    waist.rotation.y = twist * 0.55;
    chest.rotation.y = -twist;
    chest.scale.x = 1 + 0.015 * Math.sin(phase);
    waist.position.copy(pelvis);
    spine(pelvis, neck);
    collar(neck, head);
    shoulderBar(sides[0].shoulder, sides[1].shoulder);
    chest.position.copy(pelvis).lerp(neck, 0.645);
    chest.rotation.z = -lean;
    sides.forEach((p, i) => {
      const l = limbs[i];
      for (const name of [
        "hip",
        "knee",
        "ankle",
        "shoulder",
        "elbow",
        "hand",
      ] as const)
        l[name].position.copy(p[name]);
      l.hand.rotation.z = Math.atan2(
        p.hand.x - p.elbow.x,
        p.elbow.y - p.hand.y,
      );
      l.thigh(p.hip, p.knee);
      l.shin(p.knee, p.ankle);
      l.upper(p.shoulder, p.elbow);
      l.lower(p.elbow, p.hand);
      l.shoe.position.copy(p.ankle).lerp(p.toe, 0.35);
      l.shoe.position.y -= 0.017;
      l.shoe.rotation.z = Math.atan2(p.toe.y - p.ankle.y + 0.037, 0.159);
      l.shadow.position.set(p.ankle.x + 0.05, 0.005, p.ankle.z);
    });
    const { hip, knee, ankle } = sides[0];
    const a = hip.clone().sub(knee),
      b = ankle.clone().sub(knee);
    const angle = a.angleTo(b);
    marker.position.copy(knee);
    marker.position.z += 0.052 * Math.cos(yaw);
    arc.visible = Math.abs(Math.cos(yaw)) > 0.28;
    arc.position.copy(marker.position);
    const start = Math.atan2(a.y, a.x);
    for (let j = 0; j <= 8; j++)
      for (let i = 0; i <= 48; i++) {
        const theta = start + (angle * i) / 48,
          r = 0.135 + 0.005 * Math.cos((j * tau) / 8);
        arcPositions.setXYZ(
          j * 49 + i,
          r * Math.cos(theta),
          r * Math.sin(theta),
          0.005 * Math.sin((j * tau) / 8),
        );
      }
    arcPositions.needsUpdate = true;
    if (renderer) renderer.render(scene, camera);
    else if (flat) {
      flat.clearRect(0, 0, width, height);
      flat.lineCap = "round";
      flat.lineJoin = "round";
      function line(
        ctx: CanvasRenderingContext2D,
        points: T.Vector3[],
        color: string,
        size: number,
      ) {
        ctx.strokeStyle = color;
        ctx.lineWidth = size;
        ctx.beginPath();
        points.forEach((p) => ctx.lineTo(...project(p)));
        ctx.stroke();
      }
      line(flat, [v(-0.9, 0, 0), v(0.9, 0, 0)], "#51848c", 2);
      if (action === 2)
        line(
          flat,
          [v(-0.68, 0.95), v(-0.68, 0.43), v(-0.25, 0.43), v(-0.25, 0)],
          "#7796ab",
          8,
        );
      line(flat, [pelvis, neck, head], "#e1f2f8", 18);
      for (const i of [1, 0]) {
        const p = sides[i];
        line(
          flat,
          [p.toe, p.ankle, p.knee, p.hip, p.shoulder, p.elbow, p.hand],
          i ? "#7195ff" : "#41e9c6",
          9,
        );
      }
      flat.fillStyle = "#e1f2f8";
      flat.beginPath();
      const [hx, hy] = project(head),
        r = height * 0.055;
      flat.arc(hx, hy, r, 0, tau);
      flat.fill();
      flat.fillStyle = "#203349";
      flat.beginPath();
      flat.roundRect(hx - r, hy - r * 0.52, 2 * r, r * 0.94, r * 0.4);
      flat.fill();
      flat.fillStyle = "#77ffed";
      for (const sign of [-1, 1]) {
        flat.beginPath();
        flat.ellipse(hx + sign * r * 0.38, hy, r * 0.11, r * 0.22, 0, 0, tau);
        flat.fill();
      }
    }
    const degrees = Math.round((angle * 180) / Math.PI);
    if (readings)
      readings.textContent = `Knee flexion ${180 - degrees}° · Trunk lean ${Math.round((lean * 180) / Math.PI)}°`;
    labels.forEach((el, i) => {
      const [x, y] = project(i ? knee : pelvis);
      const gap = i
        ? Math.min(68, Math.max(25, innerWidth * 0.04))
        : Math.min(84, Math.max(32, innerWidth * 0.05));
      el.style.left =
        (i ? Math.min(x, width - gap - 76) : Math.max(x, gap + 76)) + "px";
      el.style.top = y + "px";
      if (i) el.textContent = "Knee " + degrees + "°";
    });
  }
  return {
    draw,
    resize,
    webgl: !!renderer,
    dispose() {
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.LineSegments) {
          geometries.add(o.geometry);
          materials.add(o.material);
        }
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      stage?.dispose();
      renderer?.dispose();
      canvas.remove();
    },
  };
}
