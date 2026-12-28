/** テストの設定。vitest は自前の vite を持つので vite.config.ts とは分けてある */
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // 端末の時計をそのまま使う作りなので、テストの時間帯も日本に固定する
    env: { TZ: 'Asia/Tokyo' },
  },
})
