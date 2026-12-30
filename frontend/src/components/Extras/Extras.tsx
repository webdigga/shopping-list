import { plan } from '@/plan/data'
import type { ExtraItem } from '@shared/planTypes'
import { extraTickKey } from '@shared/ticks'
import ui from '@/styles/ui.module.css'

interface TickProps {
  ticks: Record<string, true>
  onTick: (key: string, ticked: boolean) => void
}

function ExtraRow({ item, ticks, onTick }: TickProps & { item: ExtraItem }) {
  const key = extraTickKey(item.id)
  const ticked = !!ticks[key]
  return (
    <li>
      <label className={`${ui.check} ${ticked ? ui.checkDone : ''}`} data-testid={`shop-${key}`}>
        <input type="checkbox" checked={ticked} onChange={e => onTick(key, e.target.checked)} />
        <span className={ui.checkBody}>
          <span className={ui.checkMain}>{item.name}</span>
        </span>
      </label>
    </li>
  )
}

/** Extras shelved with a plan ingredient (Brazil nuts with the mixed nuts), shown straight after it. */
export function ExtrasAfter({ ingredient, ...tickProps }: TickProps & { ingredient: string }) {
  return plan.extras
    .filter(item => item.after === ingredient)
    .map(item => <ExtraRow key={item.id} item={item} {...tickProps} />)
}

/** Household items and other everyday extras. Fixed in the plan data, so every addition is agreed first. */
export function Extras(tickProps: TickProps) {
  return (
    <section className={ui.section} aria-labelledby="extras">
      <h2 id="extras" className={ui.sectionTitle}>Household &amp; extras</h2>
      <ul className={ui.list} data-testid="extras">
        {plan.extras.filter(item => !item.after).map(item => <ExtraRow key={item.id} item={item} {...tickProps} />)}
      </ul>
    </section>
  )
}
