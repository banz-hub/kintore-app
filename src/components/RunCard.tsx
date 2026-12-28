import { useMemo } from 'react'
import { parseDateKey, shortDateLabel } from '../lib/calc'
import { runAdvice, type RunVerdict } from '../lib/running'
import { useApp } from '../state/AppContext'
import { useRecords } from '../state/useRecords'

const ICON: Record<RunVerdict, string> = { go: '🏃', easy: '🚶', rest: '🛌', late: '🌙', done: '✅' }

/** 今日走るとよいか、いつ・何分・どのくらいの強さか */
export default function RunCard() {
  const { profile, goal, sessions, exerciseMap, updateDaily } = useApp()
  const { today, days } = useRecords()
  // 時間帯の案内は1時間単位なので、時が変わったときだけ計算し直す
  const hour = new Date().getHours()
  const advice = useMemo(
    () =>
      profile &&
      runAdvice({
        profile,
        goal,
        sessions,
        days,
        exerciseMap,
        today,
        mood: days.get(today)?.log?.mood ?? 'normal',
        now: new Date(new Date().setHours(hour)),
      }),
    [profile, goal, sessions, days, exerciseMap, today, hour],
  )
  if (!advice) return null
  const { minutes, heartRate, when } = advice

  return (
    <section className="card run-card">
      <h2>走るタイミング</h2>
      <p className="run-headline">
        <span className="run-icon" aria-hidden>
          {ICON[advice.verdict]}
        </span>
        <strong>{advice.headline}</strong>
      </p>
      {minutes != null && heartRate && (
        <dl className="energy-rows">
          <div>
            <dt>いつ</dt>
            <dd>{when}</dd>
          </div>
          <div>
            <dt>時間</dt>
            <dd>{minutes}分</dd>
          </div>
          <div>
            <dt>強さ</dt>
            <dd>
              会話できる速さ（心拍 {heartRate[0]}〜{heartRate[1]}）
            </dd>
          </div>
        </dl>
      )}
      <ol className="week-strip" aria-label="これから7日の見通し">
        {advice.week.map((d) => (
          <li key={d.date} className={d.date === today ? 'is-today' : ''}>
            <span className="week-strip-icon" aria-hidden>
              {d.run ? '🏃' : '・'}
            </span>
            <span className="muted" aria-hidden>
              {'日月火水木金土'[parseDateKey(d.date).getDay()]}
            </span>
            <span className="sr-only">
              {shortDateLabel(d.date)} {d.run ? '走る' : '休む'}
            </span>
          </li>
        ))}
      </ol>
      <details>
        <summary>理由と注意</summary>
        <ul className="reason-list">
          {advice.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
          <li>筋トレもする日は、筋トレのあとに走ると力を残せます。食後は1〜2時間空けてください。</li>
        </ul>
        <p className="muted">
          天気は見ていません。雨や猛暑の日、痛みや体調不良があるときは休んでください。
        </p>
      </details>
      {minutes != null && (
        <div className="form-actions">
          <button
            type="button"
            onClick={() =>
              updateDaily(today, (prev) => ({
                activities: [...(prev.activities ?? []), { id: `ac_${Date.now()}`, kind: 'run', minutes }],
              }))
            }
          >
            {minutes}分走ったと記録
          </button>
        </div>
      )}
    </section>
  )
}
