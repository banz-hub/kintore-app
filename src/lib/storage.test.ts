import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { exportBackup, importBackup, repository } from './storage'

it('歩数などの記録も書き出し・読み込みで残り、古いファイルを読んでも消えない', async () => {
  const daily = [{ date: '2026-12-27', steps: 8000 }]
  await repository.saveDaily(daily)
  const file = JSON.parse(JSON.stringify(await exportBackup()))
  await repository.clearAll()
  expect(await repository.loadDaily()).toEqual([])
  await importBackup(file)
  expect(await repository.loadDaily()).toEqual(daily)

  await importBackup({ version: 3, sessions: [] })
  expect(await repository.loadDaily()).toEqual(daily)
})
