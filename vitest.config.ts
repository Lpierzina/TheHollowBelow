import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tests/unit/**/*.test.ts'], environment: 'node', testTimeout: 60000, hookTimeout: 60000, maxWorkers: 3, fileParallelism: true } });
