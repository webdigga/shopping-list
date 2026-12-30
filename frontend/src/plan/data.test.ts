import { describe, expect, it } from 'vitest'
import { TICK_KEY_RE, extraTickKey } from '@shared/ticks'
import { getIngredient, getRecipe, plan } from './data'

describe('meal-plan-data.json', () => {
  const linkedRecipes = plan.weeks.flatMap(w =>
    w.days.flatMap(d => d.prep.flatMap(p => (typeof p === 'string' ? [] : [p.recipe])))
  )

  it('links every batch-cook prep line to a recipe that exists', () => {
    for (const id of linkedRecipes) expect(getRecipe(id), id).toBeDefined()
  })

  it('links every batch-cook recipe from a prep line', () => {
    const batch = plan.recipes.filter(r => r.meal === 'batch').map(r => r.id)
    expect(batch.sort()).toEqual([...new Set(linkedRecipes)].sort())
  })

  it('uses only known ingredients and recipes', () => {
    for (const r of plan.recipes) for (const i of r.ingredients) expect(getIngredient(i.ingredient), i.ingredient).toBeDefined()
    for (const w of plan.weeks) for (const d of w.days) for (const m of d.meals) {
      if (m.recipe) expect(getRecipe(m.recipe), m.recipe).toBeDefined()
    }
  })
})

describe('extras', () => {
  it('have unique tick-safe ids, in alphabetical order', () => {
    const ids = plan.extras.map(e => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    const names = plan.extras.map(e => e.name)
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en-GB', { sensitivity: 'base' })))
  })

  it('shelved after an ingredient always show, because that ingredient is on every week’s list', () => {
    for (const e of plan.extras) {
      if (!e.after) continue
      for (const w of plan.weeks) expect(w.shopping.map(s => s.ingredient), `${e.id} W${w.week}`).toContain(e.after)
    }
  })
})

describe('shopping tick keys', () => {
  const keys = [
    ...new Set(plan.weeks.flatMap(w => w.shopping.map(s => s.ingredient))),
    ...plan.extras.map(e => extraTickKey(e.id)),
  ]

  it('are accepted by the worker', () => {
    for (const key of keys) expect(key, key).toMatch(TICK_KEY_RE)
  })

  it('are unique, even ignoring case, so no two items tick together', () => {
    const lower = keys.map(k => k.toLowerCase())
    expect(new Set(lower).size).toBe(keys.length)
  })

  it('give white and brown rice pouches their own keys', () => {
    expect(keys).toContain('riceW')
    expect(keys).toContain('riceB')
  })
})

describe('daily nuts', () => {
  it('come straight after lunch every day, Saturday included', () => {
    for (const w of plan.weeks) for (const d of w.days) {
      const lunch = d.meals.findIndex(m => m.slot === 'lunch')
      expect(d.meals[lunch + 1]?.recipe, `W${w.week} ${d.day}`).toBe('daily-nuts')
    }
  })
})

describe('recipe labels', () => {
  it('match the slot the recipe is eaten in', () => {
    for (const w of plan.weeks) for (const d of w.days) for (const m of d.meals) {
      if (m.recipe) expect(getRecipe(m.recipe)?.meal, `${m.recipe} on W${w.week} ${d.day}`).toBe(m.slot)
    }
  })
})

// Guards hand edits to meal-plan-data.json: run scripts/recompute-plan.py after changing recipes.
describe('pre-computed numbers', () => {
  const ingredient = (id: string) => getIngredient(id)!
  const grams = (id: string, qty: number, unit: string) =>
    unit === 'g' || unit === 'ml' ? qty : qty * (ingredient(id).unitWeight ?? 0)

  it('recipe macros match the per-100g values', () => {
    for (const r of plan.recipes) {
      if (!r.macros) continue
      for (const k of ['kcal', 'protein', 'carbs', 'fat'] as const) {
        const sum = r.ingredients.reduce((t, x) => t + (grams(x.ingredient, x.qty, x.unit) * ingredient(x.ingredient).per100g[k]) / 100, 0)
        expect(Math.abs(Math.round(sum) - r.macros[k]), `${r.id} ${k}`).toBeLessThanOrEqual(1)
      }
    }
  })

  it('day totals add up the day’s meals', () => {
    for (const w of plan.weeks) for (const d of w.days) {
      for (const k of ['kcal', 'protein', 'carbs', 'fat'] as const) {
        const sum = d.meals.reduce((t, m) => t + (m.recipe ? getRecipe(m.recipe)!.macros![k] : 0), 0)
        expect(sum, `W${w.week} ${d.day} ${k}`).toBe(d.totals[k])
      }
    }
  })

  it('shopping quantities add up the week’s recipes', () => {
    for (const w of plan.weeks) {
      const need = new Map<string, number>()
      for (const d of w.days) for (const m of d.meals) {
        if (!m.recipe) continue
        for (const x of getRecipe(m.recipe)!.ingredients) need.set(x.ingredient, (need.get(x.ingredient) ?? 0) + x.qty)
      }
      expect(new Set(w.shopping.map(s => s.ingredient)), `W${w.week}`).toEqual(new Set(need.keys()))
      for (const s of w.shopping) expect(Math.abs(s.totalQty - need.get(s.ingredient)!), `W${w.week} ${s.ingredient}`).toBeLessThan(0.01)
    }
  })
})

describe('recipe methods', () => {
  it('stand on their own, never pointing at another recipe', () => {
    for (const r of plan.recipes) {
      expect(r.method.join(' '), r.id).not.toMatch(/same as|as above|^as /i)
    }
  })
})

describe('counted amounts', () => {
  // A portion's share of a batch can be a third: the page shows it as one portion of the batch.
  it('are halves or wholes, never thirds or quarters', () => {
    for (const r of plan.recipes) for (const i of r.ingredients) {
      if (i.unit !== 'g' && i.unit !== 'ml' && i.note !== 'batch-cooked') expect(Number.isInteger(i.qty * 2), `${r.id} ${i.ingredient} ${i.qty}`).toBe(true)
    }
  })
})

describe('batch-cook days', () => {
  it('give every portion of a batch its share, so nothing on the page hides an amount', () => {
    for (const r of plan.recipes) {
      if (!r.fromBatch) continue
      expect(r.ingredients.some(i => i.note === 'batch-cooked'), r.id).toBe(true)
    }
  })

  it('lead with the batch recipe when the meal eaten that day cooks it', () => {
    for (const w of plan.weeks) for (const d of w.days) {
      const linked = d.prep.flatMap(p => (typeof p === 'string' ? [] : [p.recipe]))
      for (const m of d.meals) {
        const r = m.recipe ? getRecipe(m.recipe)! : null
        if (!r || r.batchCookedOn !== d.day) continue
        expect(r.cooksBatch, `${r.id} on W${w.week} ${d.day}`).toBeDefined()
        expect(linked, `${r.id} on W${w.week} ${d.day}`).toContain(r.cooksBatch)
      }
    }
  })

  it('mark only ingredients the batch recipe uses as batch-cooked', () => {
    for (const r of plan.recipes) {
      const batchId = r.cooksBatch ?? r.fromBatch
      if (!batchId) continue
      const batch = getRecipe(batchId)!
      expect(batch.meal, r.id).toBe('batch')
      const inBatch = new Set(batch.ingredients.map(i => i.ingredient))
      for (const i of r.ingredients) {
        if (i.note === 'batch-cooked') expect(inBatch, `${r.id} ${i.ingredient}`).toContain(i.ingredient)
      }
    }
  })
})

describe('boiled eggs', () => {
  it('are boiled on the day, never as prep the night before', () => {
    for (const w of plan.weeks) for (const d of w.days) for (const p of d.prep) {
      expect(typeof p === 'string' ? p : p.text, `W${w.week} ${d.day}`).not.toMatch(/boil \d+ eggs?/i)
    }
    for (const r of plan.recipes) expect(r.method.join(' '), r.id).not.toMatch(/night before to save time|boiled the night before/i)
  })
})
