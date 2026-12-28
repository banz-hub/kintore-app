import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ACTIVITIES } from '../data/groups'
import { parseSteps } from '../lib/daily'
import { useApp } from '../state/AppContext'
import type { ActivityKind } from '../types'

interface Props {
  date: string
  /** 今日の日付。貼り付けた歩数に日付が無いときの記録先にも使う */
  today: string
}

export function StepsInput({ date, today }: Props) {
  const { daily, updateDaily } = useApp()
  const [value, setValue] = useState('')
  const [message, setMessage] = useState('')
  const steps = daily.find((d) => d.date === date)?.steps

  function save() {
    const n = Math.round(Number(value))
    if (value === '' || !Number.isFinite(n) || n < 0 || n > 200000) return
    updateDaily(date, { steps: n })
    setValue('')
    setMessage('記録しました')
  }

  async function paste() {
    try {
      const found = parseSteps(await navigator.clipboard.readText(), today)
      for (const f of found) updateDaily(f.date, { steps: f.steps })
      setMessage(
        found.length > 0
          ? found.map((f) => `${f.date.slice(5).replace('-', '/')}: ${f.steps.toLocaleString()}歩`).join('、')
          : 'コピーされた中に歩数が見つかりませんでした',
      )
    } catch {
      setMessage('貼り付けが許可されませんでした。数字を入力してください')
    }
  }

  return (
    <div className="day-input">
      <h3>
        👟 歩数 {steps != null && <strong>{steps.toLocaleString()} 歩</strong>}
      </h3>
      <form
        className="weight-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <input
          type="number"
          inputMode="numeric"
          min={0}
          placeholder={steps != null ? String(steps) : '例: 6000'}
          aria-label="歩数"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button type="submit" disabled={value === ''}>
          記録
        </button>
        {date === today && (
          <button type="button" onClick={() => void paste()}>
            貼り付け
          </button>
        )}
      </form>
      <span className="saved-note" role="status">
        {message}
      </span>
      {date === today && (
        <p className="muted">
          <Link to="/steps">ヘルスケアの歩数を自動でコピーする方法</Link>
        </p>
      )}
    </div>
  )
}

export function ActivityInput({ date }: { date: string }) {
  const { daily, updateDaily } = useApp()
  const [kind, setKind] = useState<ActivityKind>('walk')
  const [minutes, setMinutes] = useState('20')
  const list = daily.find((d) => d.date === date)?.activities ?? []

  function add() {
    const n = Math.round(Number(minutes))
    if (!Number.isFinite(n) || n <= 0 || n > 1440) return
    updateDaily(date, (prev) => ({
      activities: [...(prev.activities ?? []), { id: `ac_${Date.now()}`, kind, minutes: n }],
    }))
  }

  return (
    <div className="day-input">
      <h3>🏃 筋トレ以外の運動</h3>
      {list.length > 0 && (
        <ul className="activity-list">
          {list.map((a) => (
            <li key={a.id}>
              <span>
                {ACTIVITIES[a.kind].icon} {ACTIVITIES[a.kind].label} {a.minutes}分
              </span>
              <button
                type="button"
                className="ghost danger"
                aria-label={`${ACTIVITIES[a.kind].label} ${a.minutes}分を削除`}
                onClick={() =>
                  updateDaily(date, (prev) => ({
                    activities: (prev.activities ?? []).filter((x) => x.id !== a.id),
                  }))
                }
              >
                削除
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="weight-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <select aria-label="運動の種類" value={kind} onChange={(e) => setKind(e.target.value as ActivityKind)}>
          {(Object.keys(ACTIVITIES) as ActivityKind[]).map((k) => (
            <option key={k} value={k}>
              {ACTIVITIES[k].label}
            </option>
          ))}
        </select>
        <input
          className="is-short"
          type="number"
          inputMode="numeric"
          min={1}
          aria-label="時間 (分)"
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
        <span className="unit">分</span>
        <button type="submit" disabled={!(Number(minutes) > 0)}>
          追加
        </button>
      </form>
    </div>
  )
}

export function WeightInput({ date, placeholder }: { date: string; placeholder: number }) {
  const { weights, logWeight } = useApp()
  const [value, setValue] = useState('')
  const current = weights.find((w) => w.date === date)?.weightKg
  const n = Number(value)
  return (
    <div className="day-input">
      <h3>⚖️ 体重 {current != null && <strong>{current} kg</strong>}</h3>
      <form
        className="weight-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void logWeight(date, n)
          setValue('')
        }}
      >
        <input
          type="number"
          inputMode="decimal"
          step={0.1}
          min={25}
          max={300}
          placeholder={String(current ?? placeholder)}
          aria-label="体重 (kg)"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button type="submit" disabled={value === '' || !(n >= 25 && n <= 300)}>
          記録
        </button>
      </form>
    </div>
  )
}
