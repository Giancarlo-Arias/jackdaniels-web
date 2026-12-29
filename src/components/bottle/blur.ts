import * as Shading from 'three/tsl';
import * as THREE from 'three/webgpu';

const { texture, uniform } = Shading as unknown as Record<string, any>;

export type Layer = { node: THREE.Object3D; turn: number; shift: number };

export function createBlur() {
  const size = new THREE.Vector2();
  const frame = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const total = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const weight = uniform(1);

  const gather = new THREE.NodeMaterial();
  gather.fragmentNode = texture(frame.texture).mul(weight);
  Object.assign(gather, {
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });

  const present = new THREE.NodeMaterial();
  present.fragmentNode = texture(total.texture);
  Object.assign(present, { depthTest: false, depthWrite: false, blending: THREE.NoBlending });

  const add = new THREE.QuadMesh(gather);
  const show = new THREE.QuadMesh(present);
  return {
    render(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera, layers: Layer[]) {
      const reach = Math.max(0, ...layers.map((layer) => Math.max(Math.abs(layer.turn) / 0.03, Math.abs(layer.shift) / 0.012)));
      const samples = Math.min(6, Math.ceil(reach));
      if (samples <= 1) {
        renderer.render(scene, camera);
        return;
      }
      renderer.getDrawingBufferSize(size);
      frame.setSize(size.x, size.y);
      total.setSize(size.x, size.y);
      weight.value = 1 / samples;
      renderer.setRenderTarget(total);
      renderer.clear();
      const rest = layers.map(({ node }) => [node.rotation.y, node.position.x] as const);
      for (let i = 0; i < samples; i++) {
        const back = 0.35 * (1 - (i + 1) / samples);
        layers.forEach(({ node, turn, shift }, index) => {
          node.rotation.y = rest[index]![0] - turn * back;
          node.position.x = rest[index]![1] - shift * back;
        });
        renderer.setRenderTarget(frame);
        renderer.render(scene, camera);
        renderer.setRenderTarget(total);
        renderer.autoClear = false;
        add.render(renderer);
        renderer.autoClear = true;
      }
      layers.forEach(({ node }, index) => {
        node.rotation.y = rest[index]![0];
        node.position.x = rest[index]![1];
      });
      renderer.setRenderTarget(null);
      show.render(renderer);
    },
    dispose() {
      frame.dispose();
      total.dispose();
      gather.dispose();
      present.dispose();
    },
  };
}
