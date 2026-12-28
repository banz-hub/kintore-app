import { useMemo, useState } from 'react'
import { LineChart } from '../components/Chart'
import SectionTabs from '../components/SectionTabs'
import { exerciseNameFrom } from '../data/exercises'
import {
  DAY_METRICS,
  daySeries,
  exerciseSeries,
  isWeekly,
  xpSeries,
  type DayMetric,
  type ExerciseMetric,
} from '../lib/growth'
import { dayXp } from '../lib/game'
import { useApp } from '../state/AppContext'
import { useRecords } from '../state/useRecords'

const RANGES: Array<{ days: number | null; label: string }> = [
  { days: 14, label: '2週間' },
  { days: 30, label: '1か月' },
  { days: 90, label: '3か月' },
  { days: null, label: 'すべて' },
]

export default function GrowthPage() {
  const { sessions, goal, exerciseMap } = useApp()
  const { today, days, records } = useRecords()
  const [range, setRange] = useState<number | null>(30)
  const [metric, setMetric] = useState<DayMetric | 'xp'>('xp')

  // やったことのある種目を、よくやる順に
  const done = useMemo(() => {
    const counts = new Map<string, number>()
    for (const s of sessions)
      for (const e of s.exercises)
        if (e.sets.some((x) => x.done)) counts.set(e.exerciseId, (counts.get(e.exerciseId) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  }, [sessions])
  const [picked, setPicked] = useState<string | null>(null)
  const exerciseId = picked ?? done[0] ?? null
  const [exMetric, setExMetric] = useState<ExerciseMetric>('reps')

  const timed = exerciseId ? exerciseMap[exerciseId]?.timed : false
  const unit = timed ? '秒' : '回'
  const exMetrics: Array<{ id: ExerciseMetric; label: string; unit: string }> = [
    { id: 'reps', label: timed ? '合計秒数' : '合計回数', unit },
    { id: 'maxReps', label: timed ? '1セットの最長' : '1セットの最高回数', unit },
  ]
  // 重さを使ったことのある種目だけ、重さの指標を出す
  if (exerciseId && exerciseSeries(sessions, exerciseId, 'weight', null, today).length > 0) {
    exMetrics.push({ id: 'weight', label: '最大重量', unit: 'kg' })
    if (!timed) exMetrics.push({ id: 'oneRm', label: '推定1RM', unit: 'kg' })
  }
  const currentEx = exMetrics.find((m) => m.id === exMetric) ?? exMetrics[0]

  const shown = metric === 'xp' ? { label: '累計経験値', unit: 'XP' } : DAY_METRICS[metric]
  const dayPoints =
    metric === 'xp'
      ? xpSeries(new Map([...days].map(([d, v]) => [d, dayXp(v, records)])), range, today)
      : daySeries(days, metric, range, today)
  const weekly = isWeekly(dayPoints)
  const summed = metric === 'reps' || metric === 'sets' || metric === 'volume'
  const caption =
    metric === 'xp'
      ? 'これまでに積み上げた経験値です。急なところほど、よく動いた時期です。'
      : weekly
    ? `7日ごとの${summed ? '合計' : '平均'}です。`
    : summed
      ? '1日ごとの合計です。休んだ日は0になります。'
      : '記録のある日をつないでいます。'

  return (
    <div className="page">
      <h1>
        <span className="only-narrow">成長</span>
        <span className="only-wide">グラフ</span>
      </h1>
      <SectionTabs group="growth" />

      <div className="segmented" role="group" aria-label="期間">
        {RANGES.map((r) => (
          <button
            key={r.label}
            type="button"
            className={range === r.days ? 'is-on' : ''}
            aria-pressed={range === r.days}
            onClick={() => setRange(r.days)}
          >
            {r.label}
          </button>
        ))}
      </div>

      <div className="wide-grid">
      <section className="card">
        <h2>全体の推移</h2>
        <div className="preset-row" role="group" aria-label="全体のグラフに出すもの">
          <button
            type="button"
            className={`chip-button${metric === 'xp' ? ' is-on' : ''}`}
            aria-pressed={metric === 'xp'}
            onClick={() => setMetric('xp')}
          >
            累計経験値
          </button>
          {(Object.keys(DAY_METRICS) as DayMetric[]).map((m) => (
            <button
              key={m}
              type="button"
              className={`chip-button${m === metric ? ' is-on' : ''}`}
              aria-pressed={m === metric}
              onClick={() => setMetric(m)}
            >
              {DAY_METRICS[m].label}
            </button>
          ))}
        </div>
        <LineChart
          title={shown.label}
          caption={caption}
          points={dayPoints}
          unit={shown.unit}
          floor={summed || metric === 'steps' ? 0 : undefined}
          reference={
            metric === 'weight' && goal?.targetWeightKg != null
              ? { value: goal.targetWeightKg, label: `目標 ${goal.targetWeightKg}kg` }
              : undefined
          }
        />
      </section>

      <section className="card">
        <h2>種目ごとの伸び</h2>
        {exerciseId ? (
          <>
            <label>
              種目
              <select value={exerciseId} onChange={(e) => setPicked(e.target.value)}>
                {done.map((id) => (
                  <option key={id} value={id}>
                    {exerciseNameFrom(exerciseMap, id)}
                  </option>
                ))}
              </select>
            </label>
            <div className="preset-row" role="group" aria-label="種目のグラフに出すもの">
              {exMetrics.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`chip-button${m.id === currentEx.id ? ' is-on' : ''}`}
                  aria-pressed={m.id === currentEx.id}
                  onClick={() => setExMetric(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <LineChart
              title={currentEx.label}
              caption="この種目をやった日をつないでいます。"
              points={exerciseSeries(sessions, exerciseId, currentEx.id, range, today)}
              unit={currentEx.unit}
            />
          </>
        ) : (
          <p className="muted">筋トレを記録すると、種目ごとの伸びがここに出ます。</p>
        )}
      </section>
      </div>
    </div>
  )
}
