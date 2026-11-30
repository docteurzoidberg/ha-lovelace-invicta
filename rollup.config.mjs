// Build the card as a single ES module in dist/.
// `rollup -c --watch` (yarn start) also serves dist/ on port 5000, the dev resource URL
// http://localhost:5000/invicta-fontica-card.js used by the Home Assistant dashboard.
import json from '@rollup/plugin-json';
import nodeResolve from '@rollup/plugin-node-resolve';
import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import serve from 'rollup-plugin-serve';

const dev = Boolean(process.env.ROLLUP_WATCH);

export default {
  input: 'src/invicta-fontica-card.ts',
  output: {
    dir: 'dist',
    format: 'es',
    sourcemap: dev,
  },
  plugins: [
    nodeResolve(),
    json(),
    typescript({ sourceMap: dev, inlineSources: dev }),
    !dev && terser(),
    dev &&
      serve({
        contentBase: 'dist',
        host: '0.0.0.0',
        port: 5000,
        headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' },
      }),
  ],
};
