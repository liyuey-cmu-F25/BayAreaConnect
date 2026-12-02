import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the build works on GitHub Pages (/BayAreaConnect/), on the API server, and locally.
export default defineConfig({
  plugins: [react()],
  base: './',
  test: { include: ['src/**/*.test.js'] }, // backend tests run with node --test (they use node:sqlite)
});
