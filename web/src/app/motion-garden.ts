import * as T from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export function garden(scene: T.Scene, renderer: T.WebGLRenderer) {
  const room = new RoomEnvironment();
  const generator = new T.PMREMGenerator(renderer);
  const environment = generator.fromScene(room, 0.04, 0.1, 50, { size: 64 });
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.42;
  room.dispose();
  generator.dispose();

  // A bounded mirror keeps the second render pass independent of device pixel ratio.
  const floor = new Reflector(new T.CircleGeometry(1.05, 96), {
    textureWidth: 384,
    textureHeight: 384,
    multisample: 0,
    color: 0x536879,
  });
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.004;
  scene.add(floor);
  const glaze = new T.Mesh(
    new T.CircleGeometry(1.05, 96),
    new T.MeshStandardMaterial({
      color: 0x15313e,
      roughness: 0.36,
      metalness: 0.38,
      transparent: true,
      opacity: 0.69,
      depthWrite: false,
    }),
  );
  glaze.rotation.x = -Math.PI / 2;
  glaze.position.y = -0.002;
  glaze.renderOrder = -2;
  scene.add(glaze);

  // Stage wings follow the viewing azimuth, keeping the centre clear on rotation.
  const wings = new T.Group();
  scene.add(wings);
  const blade = new T.PlaneGeometry(1, 1, 4, 12);
  const pos = blade.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i),
      h = pos.getY(i) + 0.5;
    pos.setXYZ(
      i,
      u * Math.sin(h * Math.PI) ** 0.8,
      h,
      0.38 * h * h - 0.08 * Math.abs(u),
    );
  }
  blade.computeVertexNormals();
  const leaves = new T.InstancedMesh(
    blade,
    new T.MeshStandardMaterial({
      side: T.DoubleSide,
      roughness: 0.87,
      envMapIntensity: 0.25,
    }),
    180,
  );
  const plant = new T.Group();
  plant.add(leaves);
  wings.add(plant);
  const dummy = new T.Object3D();
  let seed = 948;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < leaves.count; i++) {
    const side = i % 2 ? 1 : -1;
    const distance = random();
    dummy.position.set(
      side * (0.95 + 0.95 * distance),
      -0.06,
      -0.55 - random() * 0.85,
    );
    dummy.rotation.set(
      0.2 * random(),
      random() * Math.PI * 2,
      (random() - 0.5) * 1.5,
      "YXZ",
    );
    dummy.scale.set(
      0.065 + random() * 0.13,
      0.19 + random() * (0.29 + 0.6 * distance),
      0.64,
    );
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
    leaves.setColorAt(
      i,
      new T.Color().setHSL(
        0.42 + 0.08 * random(),
        0.5,
        0.028 + 0.082 * random(),
      ),
    );
  }
  // Scattered light behind the model. Use the same phase as playback, including pause.
  const shafts = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { phase: { value: 0 } },
    vertexShader: `varying vec2 p;
    void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;
    uniform float phase;
    void main(){
      float h=1.-p.y;
      float x=(p.x-.24-.25*h)/(1.+h);
      float beam=pow(.5+.5*cos(68.*x+.12*sin(phase)),5.);
      float dust=.6+.4*sin(239.*x+cos(phase)*.2);
      float fade=smoothstep(.22,.86,p.y)*exp(-23.*x*x);
      gl_FragColor=vec4(.56,.92,1.,fade*(.085+.18*beam*dust));
    }`,
  });
  const rays = new T.Mesh(new T.PlaneGeometry(5, 3.4), shafts);
  rays.position.set(0, 0.61, -2);
  wings.add(rays);
  return {
    update(yaw: number, phase: number, width: number) {
      wings.rotation.y = yaw;
      plant.scale.x = Math.max(0.97, width * 0.78);
      plant.rotation.z = 0.014 * Math.sin(phase);
      shafts.uniforms.phase.value = phase;
    },
    dispose() {
      leaves.dispose();
      floor.getRenderTarget().dispose();
      environment.dispose();
    },
  };
}
