import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import SectionTabs from '../components/SectionTabs'
import { exerciseNameFrom } from '../data/exercises'
import { groupOf } from '../data/groups'
import { TIER_LABEL, buildLoadout } from '../lib/game'
import { WEEKLY_SETS } from '../lib/recommend'
import { useApp } from '../state/AppContext'
import { useRecords } from '../state/useRecords'

function Sparkline({ values }: { values: number[] }) {
  const W = 120
  const H = 32
  const max = Math.max(...values, 1)
  const at = (v: number, i: number) =>
    [4 + (i / (values.length - 1)) * (W - 8), H - 4 - (v / max) * (H - 8)] as const
  const [cx, cy] = at(values[values.length - 1], values.length - 1)
  return (
    <svg
      className="sparkline"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`直近8週のセット数: ${values.join('、')}`}
    >
      <polyline className="chart-line" points={values.map((v, i) => at(v, i).join(',')).join(' ')} />
      <circle className="chart-dot" cx={cx} cy={cy} r={3} />
    </svg>
  )
}

export default function LoadoutPage() {
  const { sessions, exerciseMap } = useApp()
  const { today, level } = useRecords()
  const slots = useMemo(() => buildLoadout(sessions, exerciseMap, today), [sessions, exerciseMap, today])

  return (
    <div className="page">
      <h1>
        <span className="only-narrow">成長</span>
        <span className="only-wide">ロードアウト</span>
      </h1>
      <SectionTabs group="growth" />
      <p>
        Lv{level.level} {level.title}
        <span className="muted"> 累計 {level.totalXp.toLocaleString()} XP</span>
      </p>
      <ul className="loadout">
        {slots.map((s) => {
          const g = groupOf(s.id)
          const timed = s.mainExerciseId ? exerciseMap[s.mainExerciseId]?.timed : false
          return (
            <li key={s.id} className={`card slot tier-${s.tier}`}>
              <div className="slot-head">
                <span className="slot-icon" aria-hidden>
                  {g.icon}
                </span>
                <div className="slot-title">
                  <h2>{g.name}</h2>
                  <span className="slot-tier">{TIER_LABEL[s.tier]}</span>
                </div>
                <span className="slot-level">Lv{s.level}</span>
              </div>
              <p className="slot-main">
                {s.mainExerciseId ? (
                  <>
                    {exerciseNameFrom(exerciseMap, s.mainExerciseId)}
                    {s.best && (
                      <strong>
                        {' '}
                        最高 {s.best.weightKg != null ? `${s.best.weightKg}kg×` : ''}
                        {s.best.reps}
                        {timed ? '秒' : '回'}
                      </strong>
                    )}
                  </>
                ) : (
                  <span className="muted">{s.totalSets > 0 ? '補助で使っただけです。主役の種目はまだありません' : 'まだ鍛えていません'}</span>
                )}
              </p>
              <span className="week-bar" aria-hidden>
                <span className="week-bar-fill" style={{ width: `${s.ratio * 100}%` }} />
              </span>
              <span className="muted">
                次のLvまで {Math.ceil((s.nextAt - s.totalSets) * 10) / 10} セット
              </span>
              <div className="slot-foot">
                <Sparkline values={s.weekly} />
                <span className="muted">
                  回復 {s.recovery}%
                  <br />
                  今週 {s.weekSets} / {WEEKLY_SETS}
                </span>
              </div>
            </li>
          )
        })}
      </ul>
      <p className="muted">
        折れ線は直近8週のセット数です。部位が主役の種目は1セット、補助で使う種目は0.5セットとして数えます。ランクは
        Lv4でシルバー、Lv7でゴールド、Lv11でプラチナになります。
      </p>
      <div className="form-actions">
        <Link className="button primary" to="/workout">
          今日のメニューを決める
        </Link>
      </div>
    </div>
  )
}
