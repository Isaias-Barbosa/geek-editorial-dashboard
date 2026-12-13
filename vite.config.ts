import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Em dev e em preview, o frontend fala com a API Express em localhost:3001.
// Em produção o próprio Express serve o build, então o proxy não é usado.
const apiProxy = {
  '/api': 'http://localhost:3001',
  '/media': 'http://localhost:3001',
};

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: apiProxy,
  },
  preview: {
    proxy: apiProxy,
  },
});
