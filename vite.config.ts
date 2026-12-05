import { defineConfig } from 'vite';
import glsl from 'vite-plugin-glsl';

// `#import` dipakai untuk potongan shader milik kita sendiri, supaya tidak
// bentrok dengan `#include <...>` milik Three.js.
export default defineConfig({
  base: './',
  plugins: [
    glsl({
      include: ['**/*.glsl', '**/*.vert', '**/*.frag'],
      importKeywords: ['#import'],
      warnDuplicatedImports: false,
      removeDuplicatedImports: true,
      minify: false,
    }),
  ],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    assetsInlineLimit: 0,
  },
  server: { host: true, port: 5173 },
  preview: { host: true },
});
