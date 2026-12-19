import {
  BoxGeometry,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  DirectionalLight,
  HemisphereLight,
  WebGLRenderer,
  GridHelper,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mmToMeters as m } from '@/domain';
import { boxes, door, windowOpening } from './opening';

const scene = new Scene();
const camera = new PerspectiveCamera(39, 1, 0.02, 60);
camera.position.set(6, 4.4, 7.2);
const renderer = new WebGLRenderer({ antialias: true });
renderer.setClearColor(0xf2f6f3);
document.body.append(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(1.45, 1.1, 1.45);
controls.update();
const light = new DirectionalLight(0xfff5e2, 2.1);
light.position.set(4, 7, 2);
scene.add(
  light,
  new HemisphereLight(0xffffff, 0xbecad5, 1.8),
  new GridHelper(12, 24, 0x91aaa0, 0xd4e0da),
);
const cube = new BoxGeometry();
const material = new MeshStandardMaterial({ color: 0xceae88 });
const thickness = 120;
for (const opening of [door, windowOpening]) {
  for (const p of boxes(3600, 2700, opening)) {
    // Extend the back wall behind the return wall by half its thickness.
    const back = opening === door;
    const extra = back && p.x === 0 ? thickness / 2 : 0;
    const mesh = new Mesh(cube, material);
    const axis = m(p.x + (p.width - extra) / 2);
    mesh.scale.set(m(p.width + extra), m(p.height), m(thickness));
    mesh.position.set(back ? axis : 0, m(p.y + p.height / 2), back ? 0 : axis);
    if (!back) mesh.rotation.y = -Math.PI / 2;
    scene.add(mesh);
  }
}
const draw = () => renderer.render(scene, camera);
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  draw();
}
controls.addEventListener('change', draw);
window.addEventListener('resize', resize);
window.addEventListener(
  'pagehide',
  () => {
    window.removeEventListener('resize', resize);
    controls.removeEventListener('change', draw);
    controls.dispose();
    cube.dispose();
    material.dispose();
    renderer.dispose();
  },
  { once: true },
);
resize();
