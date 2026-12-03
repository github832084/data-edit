import { defineConfig } from 'vite';
/// <reference types="node" />
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// "demo" mode builds one self-contained HTML file that runs on sample data only.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'demo' ? [react(), viteSingleFile()] : [react()],
  test: { environment: 'node', exclude: process.env.RULES ? ['**/node_modules/**', 'tests/flow.test.ts'] : ['**/node_modules/**', '**/*.emu.test.ts'] },
}));
