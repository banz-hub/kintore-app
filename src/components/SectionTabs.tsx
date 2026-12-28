import { NavLink } from 'react-router-dom'

const TABS = {
  log: [
    { to: '/calendar', label: 'カレンダー' },
    { to: '/history', label: '履歴' },
  ],
  growth: [
    { to: '/loadout', label: 'ロードアウト' },
    { to: '/growth', label: 'グラフ' },
    { to: '/stats', label: '統計' },
    { to: '/achievements', label: '実績' },
  ],
}

/** 下部ナビの1項目の中で画面を行き来する */
export default function SectionTabs({ group }: { group: keyof typeof TABS }) {
  return (
    <nav className="section-tabs" aria-label="表示の切り替え">
      {TABS[group].map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          className={({ isActive }) => `section-tab${isActive ? ' is-active' : ''}`}
        >
          {t.label}
        </NavLink>
      ))}
    </nav>
  )
}
