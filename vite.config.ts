import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { productInputs, type InputManifest } from './scripts/cinna-build-inputs.mjs';
const root = fileURLToPath(new URL('./', import.meta.url));
let inputs: InputManifest;
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'cinna-build-inputs',
      async buildStart() {
        inputs = await productInputs(root, 'frontend');
      },
      async generateBundle() {
        if ((await productInputs(root, 'frontend')).digest !== inputs.digest)
          throw new Error('Frontend sources changed during the build.');
        this.emitFile({
          type: 'asset',
          fileName: 'build-info.json',
          source: JSON.stringify({ inputs }),
        });
      },
    },
  ],
  base: './',
  build: { sourcemap: false },
});
