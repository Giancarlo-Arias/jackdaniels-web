import * as THREE from 'three/webgpu';
import { lite } from './device';

const options: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };

const size: ImageBitmapOptions = lite ? { ...options, resizeWidth: 768, resizeQuality: 'high' } : options;

async function read(url: string) {
  return createImageBitmap(await (await fetch(url)).blob(), size);
}

export class LabelLoader extends THREE.Loader<THREE.Texture> {
  load(url: string, onLoad: (texture: THREE.Texture) => void, _onProgress?: unknown, onError?: (error: unknown) => void) {
    read(url).then((image) => {
      const texture = new THREE.Texture(image);
      texture.needsUpdate = true;
      onLoad(texture);
    }, onError);
  }
}
