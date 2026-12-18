// Background removal, run in a worker so the page stays responsive.
// Uses BiRefNet lite (MIT licence) through Transformers.js. The model
// downloads once from Hugging Face and the browser caches it. The photo
// is processed here, on the device, and never uploaded.

import { AutoModel, AutoProcessor, RawImage, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

env.allowLocalModels = false;
const MODEL = 'onnx-community/BiRefNet_lite-ONNX';
let loading;

async function load() {
  if (!loading) {
    loading = (async () => {
      const files = new Map();
      const progress_callback = (p) => {
        if (p.status === 'progress' && p.total) {
          files.set(p.file, [p.loaded, p.total]);
          let l = 0, t = 0;
          files.forEach(([a, b]) => { l += a; t += b; });
          self.postMessage({ type: 'progress', value: l / t });
        }
      };
      const processor = await AutoProcessor.from_pretrained(MODEL);
      // WebGPU with half precision is fast and half the download.
      // Without WebGPU, fall back to full precision on the CPU.
      let model;
      if (self.navigator?.gpu) {
        try {
          model = await AutoModel.from_pretrained(MODEL, { device: 'webgpu', dtype: 'fp16', progress_callback });
        } catch (e) {
          model = null;
        }
      }
      if (!model) model = await AutoModel.from_pretrained(MODEL, { device: 'wasm', dtype: 'fp32', progress_callback });
      return { processor, model };
    })();
    loading.catch(() => { loading = undefined; });
  }
  return loading;
}

self.onmessage = async ({ data }) => {
  const { id, blob } = data;
  try {
    const { processor, model } = await load();
    self.postMessage({ type: 'status', id, text: 'Removing the background…' });
    const image = await RawImage.fromBlob(blob);
    const { pixel_values } = await processor(image);
    const out = await model({ input_image: pixel_values });
    const tensor = out.output_image ?? Object.values(out)[0];
    const mask = await RawImage
      .fromTensor(tensor[0].sigmoid().mul(255).to('uint8'))
      .resize(image.width, image.height);
    self.postMessage({ type: 'done', id, mask: mask.data, width: image.width, height: image.height });
  } catch (err) {
    self.postMessage({ type: 'error', id, message: String(err?.message || err) });
  }
};
