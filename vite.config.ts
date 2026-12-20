import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// GitHub Pages project site: https://<user>.github.io/booksmith2/
// Local dev/preview also serve under /booksmith2/ — open that path.
export default defineConfig({ plugins: [react()], base: '/booksmith2/' });
