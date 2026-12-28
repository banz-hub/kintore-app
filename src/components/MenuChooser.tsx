import { GROUPS, MOODS } from '../data/groups'
import type { MoodId, PartChoice } from '../types'

const MINUTE_CHOICES = [10, 15, 20, 30, 45, 60, 90]

interface Props {
  mood: MoodId
  part: PartChoice
  minutes: number
  onChange: (next: { mood: MoodId; part: PartChoice; minutes: number }) => void
}

const PARTS: Array<{ id: PartChoice; label: string }> = [
  { id: 'auto', label: 'おまかせ' },
  ...GROUPS.map((g) => ({ id: g.id, label: g.name })),
  { id: 'full', label: '全身' },
]

/** 気分・部位・時間を選ぶ。選ぶたびに下の提案が組み直される */
export default function MenuChooser({ mood, part, minutes, onChange }: Props) {
  const choices = MINUTE_CHOICES.includes(minutes)
    ? MINUTE_CHOICES
    : [...MINUTE_CHOICES, minutes].sort((a, b) => a - b)
  return (
    <section className="card">
      <h2>今日の気分</h2>
      <div className="mood-row" role="group" aria-label="今日の気分">
        {MOODS.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`mood${m.id === mood ? ' is-on' : ''}`}
            aria-pressed={m.id === mood}
            onClick={() => onChange({ mood: m.id, part, minutes })}
          >
            <span className="mood-icon" aria-hidden>
              {m.icon}
            </span>
            <span>{m.label}</span>
          </button>
        ))}
      </div>
      <h3>鍛える部位</h3>
      <div className="preset-row" role="group" aria-label="鍛える部位">
        {PARTS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`chip-button${p.id === part ? ' is-on' : ''}`}
            aria-pressed={p.id === part}
            onClick={() => onChange({ mood, part: p.id, minutes })}
          >
            {p.label}
          </button>
        ))}
      </div>
      <h3>使える時間</h3>
      <div className="preset-row" role="group" aria-label="使える時間">
        {choices.map((m) => (
          <button
            key={m}
            type="button"
            className={`chip-button${m === minutes ? ' is-on' : ''}`}
            aria-pressed={m === minutes}
            onClick={() => onChange({ mood, part, minutes: m })}
          >
            {m}分
          </button>
        ))}
      </div>
    </section>
  )
}
