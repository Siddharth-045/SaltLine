import * as THREE from 'three';
import { clamp } from './math';

export class Atmosphere {
  readonly sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  readonly sun = new THREE.DirectionalLight(0xffc19a, 2.3);
  readonly ambient = new THREE.HemisphereLight(0xd1e4ff, 0xb1969e, 2.2);
  hours = 17.8;
  private sunDirection = new THREE.Vector3();
  constructor(private scene: THREE.Scene) {
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: {
        sunDir: { value: this.sunDirection },
        horizon: { value: new THREE.Color() },
        zenith: { value: new THREE.Color() },
        lower: { value: new THREE.Color() },
        daylight: { value: 1 }
      },
      vertexShader: `varying vec3 vDir;
        void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 sunDir; uniform vec3 horizon; uniform vec3 zenith; uniform vec3 lower;
        uniform float daylight; varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 col = mix(horizon, zenith, pow(clamp(d.y * 1.8, 0.0, 1.0), 0.72));
          col = mix(col, lower, smoothstep(0.0, 0.35, -d.y));
          float s = max(dot(d, sunDir), 0.0);
          col += vec3(1.0, 0.46, 0.19) * (pow(s, 22.0) * 0.28 + pow(s, 140.0) * 0.25) * daylight;
          col += vec3(1.0, 0.72, 0.42) * smoothstep(0.9978, 0.9981, s) * daylight * 2.0;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(650, 32, 16), material);
    this.sky.frustumCulled = false; scene.add(this.sky, this.sun, this.sun.target, this.ambient);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 240 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.bias = -.0003; this.sun.shadow.normalBias = .035;
    scene.fog = new THREE.FogExp2(0xc99a94, .0055);
    this.update(0, new THREE.Vector3());
  }
  update(dt: number, focus: THREE.Vector3) {
    this.hours = (this.hours + dt * .018) % 24;
    const elevation = Math.sin((this.hours - 6) * Math.PI / 12);
    const day = clamp(elevation * 3 + .35, 0, 1);
    const dusk = 1 - clamp(elevation * 2.2, 0, 1);
    this.sunDirection.set(-.56, elevation * .85, -.83).normalize();
    const u = this.sky.material.uniforms;
    u.horizon.value.copy(new THREE.Color(0x85bbdb).lerp(new THREE.Color(0xe2a18b), dusk).lerp(new THREE.Color(0x344261), 1 - day));
    u.zenith.value.copy(new THREE.Color(0x427ea9).lerp(new THREE.Color(0x45577e), dusk).lerp(new THREE.Color(0x101b37), 1 - day));
    u.lower.value.copy(u.horizon.value).multiplyScalar(.65);
    u.daylight.value = day;
    (this.scene.fog as THREE.FogExp2).color.copy(u.horizon.value);
    this.sun.color.set(0xffc29a).lerp(new THREE.Color(0xfff1db), 1 - dusk);
    this.sun.intensity = .12 + day * (1.6 + (1 - dusk) * 1.1);
    this.ambient.intensity = .85 + day * 1.4;
    const lightDirection = this.sunDirection.clone(); lightDirection.y = Math.max(.38, lightDirection.y); lightDirection.normalize();
    this.sun.position.copy(focus).addScaledVector(lightDirection, 95);
    this.sun.target.position.copy(focus);
    this.sky.position.copy(focus);
  }
}

export function createRenderer() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  return renderer;
}
