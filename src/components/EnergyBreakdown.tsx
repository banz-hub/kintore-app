import type { DayEnergy } from '../lib/energy'

export default function EnergyBreakdown({ energy }: { energy: DayEnergy }) {
  const rows: Array<[string, number]> = [
    ['生活（基礎代謝など）', energy.living],
    ['歩数', energy.steps],
    ['筋トレ', energy.workout],
    ['その他の運動', energy.activity],
  ]
  return (
    <div className="energy">
      <p className="energy-total">
        <strong>{energy.total.toLocaleString()}</strong> kcal
        <span className="muted"> うち運動 {energy.exercise.toLocaleString()} kcal</span>
      </p>
      <dl className="energy-rows">
        {rows.map(([label, v]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{v.toLocaleString()} kcal</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
