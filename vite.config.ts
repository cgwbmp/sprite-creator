import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' so dist/ works from a subdirectory or a local static serve.
export default defineConfig({
  base: './',
  plugins: [react()],
});
