import { defineConfig } from 'vitest/config';

// テストは日本時間で動かす（朝4:00の境界などを、どのPCでも同じ結果にするため）
process.env.TZ = 'Asia/Tokyo';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    env: { TZ: 'Asia/Tokyo' },
  },
});
