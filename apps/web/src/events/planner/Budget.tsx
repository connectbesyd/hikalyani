import { useEffect, useState } from 'react'
import { ApiError, budgetApi, type Budget, type EventDetail, type Expense, type ExpenseBody } from '../../api'
import { Field } from '../../components/Field'
import { formatDate } from '../eventTypes'
import { EXPENSE_CATEGORIES, categoryLabel, rupees } from './planner'

/**
 * E18: the host's budget. A total to aim for, and what each cost is expected to
 * be and how much has been paid, with what is left.
 */
export function BudgetPage({ event }: { event: EventDetail }) {
  const [budget, setBudget] = useState<Budget | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [filter, setFilter] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    budgetApi
      .get(event.id)
      .then(setBudget)
      .catch(() => setLoadError(true))
  }, [event.id])

  if (loadError) return <p className="error">Could not load the budget. Check your connection and refresh the page.</p>
  if (!budget) return <p className="loading">Loading…</p>

  const { summary } = budget
  const shown = budget.expenses.filter((e) => !filter || e.category === filter)

  const remove = async (e: Expense) => {
    if (!window.confirm(`Delete “${e.title}”?`)) return
    setActionError(null)
    try {
      setBudget(await budgetApi.remove(event.id, e.id))
    } catch {
      setActionError('Could not delete. Check your connection.')
    }
  }

  return (
    <div className="step-body">
      <h2>Budget</h2>
      <p className="muted">Set what you plan to spend, then add each cost: what you expect, and what you have paid so far.</p>

      <TotalForm key={budget.total ?? 'none'} eventId={event.id} total={budget.total} onSaved={setBudget} />

      <dl className="register-counts" aria-label="Budget summary">
        <div>
          <dt>Planned</dt>
          <dd>{rupees(summary.planned)}</dd>
        </div>
        <div>
          <dt>Paid</dt>
          <dd>{rupees(summary.paid)}</dd>
        </div>
        <div>
          <dt>Still to pay</dt>
          <dd>{rupees(summary.toPay)}</dd>
        </div>
        {summary.left !== null && (
          <div>
            <dt>{summary.overBudget ? 'Over budget by' : 'Left in budget'}</dt>
            <dd>{rupees(Math.abs(summary.left))}</dd>
          </div>
        )}
      </dl>
      {summary.overBudget && (
        <p className="note over-budget" role="status">
          Your planned costs are more than your budget. Raise the budget, or trim a cost.
        </p>
      )}

      {summary.byCategory.length > 0 && (
        <table className="replies-table" aria-label="By category">
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col">Planned</th>
              <th scope="col">Paid</th>
            </tr>
          </thead>
          <tbody>
            {summary.byCategory.map((c) => (
              <tr key={c.category}>
                <th scope="row">{categoryLabel(c.category)}</th>
                <td>{rupees(c.planned)}</td>
                <td>{rupees(c.paid)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {actionError && (
        <p role="alert" className="error">
          {actionError}
        </p>
      )}

      {editing === 'new' ? (
        <ExpenseForm
          eventId={event.id}
          onSaved={(b) => {
            setBudget(b)
            setEditing(null)
          }}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
          + Add a cost
        </button>
      )}

      {budget.expenses.length === 0 ? (
        <p className="empty-inline">No costs yet. Add the venue, the caterer, the photographer and the rest as you book them.</p>
      ) : (
        <>
          <select aria-label="Category" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
          <table className="replies-table" aria-label="Costs">
            <thead>
              <tr>
                <th scope="col">Cost</th>
                <th scope="col">Planned</th>
                <th scope="col">Paid</th>
                <th scope="col">To pay</th>
                <th scope="col">Due</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e) =>
                editing === e.id ? (
                  <tr key={e.id}>
                    <td colSpan={6}>
                      <ExpenseForm
                        eventId={event.id}
                        expense={e}
                        onSaved={(b) => {
                          setBudget(b)
                          setEditing(null)
                        }}
                        onCancel={() => setEditing(null)}
                      />
                    </td>
                  </tr>
                ) : (
                  <tr key={e.id}>
                    <th scope="row">
                      {e.title}
                      <span className="muted small block">{[categoryLabel(e.category), e.vendor].filter(Boolean).join(' · ')}</span>
                      {e.notes && <span className="muted small block">{e.notes}</span>}
                    </th>
                    <td>{rupees(e.planned)}</td>
                    <td>{rupees(e.paid)}</td>
                    <td>
                      {e.toPay > 0 ? rupees(e.toPay) : <span className="pill pill-yes">Paid</span>}
                    </td>
                    <td className="muted">{e.dueDate ? formatDate(e.dueDate) : '—'}</td>
                    <td>
                      <button type="button" className="btn-link" aria-label={`Edit ${e.title}`} onClick={() => setEditing(e.id)}>
                        Edit
                      </button>{' '}
                      <button type="button" className="btn-link danger" aria-label={`Delete ${e.title}`} onClick={() => void remove(e)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
          {shown.length === 0 && <p className="muted">No costs in this category.</p>}
        </>
      )}
    </div>
  )
}

/** The total the host plans to spend. */
function TotalForm({ eventId, total, onSaved }: { eventId: string; total: number | null; onSaved: (b: Budget) => void }) {
  const [value, setValue] = useState(total === null ? '' : String(total))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const n = value.trim() === '' ? null : Number(value)
    if (n !== null && (!Number.isInteger(n) || n < 0)) return setError('Enter a whole number of rupees')
    setBusy(true)
    setError(null)
    try {
      onSaved(await budgetApi.setTotal(eventId, n))
    } catch (e) {
      setError(e instanceof ApiError ? (e.fieldErrors.total ?? e.message) : 'Could not save. Check your connection.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="form-section total-form"
      aria-label="Total budget"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <Field id="budget-total" label="Total budget (₹)" hint="What you plan to spend in all. Leave empty if you have not decided." error={error ?? undefined}>
        <input id="budget-total" type="number" min={0} step={1} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} />
      </Field>
      <button type="submit" className="btn btn-outline" disabled={busy}>
        {busy ? 'Saving…' : 'Save budget'}
      </button>
    </form>
  )
}

function ExpenseForm({
  eventId,
  expense,
  onSaved,
  onCancel,
}: {
  eventId: string
  expense?: Expense
  onSaved: (b: Budget) => void
  onCancel: () => void
}) {
  const id = expense?.id ?? 'new'
  const [category, setCategory] = useState(expense?.category ?? 'venue')
  const [title, setTitle] = useState(expense?.title ?? '')
  const [vendor, setVendor] = useState(expense?.vendor ?? '')
  const [planned, setPlanned] = useState(String(expense?.planned ?? ''))
  const [paid, setPaid] = useState(String(expense?.paid ?? ''))
  const [dueDate, setDueDate] = useState(expense?.dueDate ?? '')
  const [notes, setNotes] = useState(expense?.notes ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const amount = (v: string) => (v.trim() === '' ? 0 : Number(v))

  const save = async () => {
    const found: Record<string, string> = {}
    if (!title.trim()) found.title = 'Enter what it is for'
    for (const [key, v] of [
      ['planned', planned],
      ['paid', paid],
    ] as const) {
      const n = amount(v)
      if (!Number.isInteger(n) || n < 0) found[key] = 'Enter a whole number of rupees'
    }
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    const body: ExpenseBody = { category, title: title.trim(), vendor, planned: amount(planned), paid: amount(paid), dueDate: dueDate || null, notes }
    try {
      onSaved(await (expense ? budgetApi.update(eventId, expense.id, body) : budgetApi.add(eventId, body)))
    } catch (e) {
      setErrors(
        e instanceof ApiError
          ? Object.keys(e.fieldErrors).length
            ? e.fieldErrors
            : { form: e.message }
          : { form: 'Could not save. Check your connection.' },
      )
      setBusy(false)
    }
  }

  return (
    <form
      className="form-section invite-form"
      aria-label={expense ? `Edit ${expense.title}` : 'Add a cost'}
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div className="grid-2">
        <Field id={`exp-title-${id}`} label="What is it for?" error={errors.title}>
          <input id={`exp-title-${id}`} value={title} maxLength={120} placeholder="e.g. Auditorium booking" onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field id={`exp-category-${id}`} label="Category" error={errors.category}>
          <select id={`exp-category-${id}`} value={category} onChange={(e) => setCategory(e.target.value)}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="grid-2">
        <Field id={`exp-planned-${id}`} label="Planned (₹)" hint="What you expect or have agreed." error={errors.planned}>
          <input id={`exp-planned-${id}`} type="number" min={0} step={1} inputMode="numeric" value={planned} onChange={(e) => setPlanned(e.target.value)} />
        </Field>
        <Field id={`exp-paid-${id}`} label="Paid so far (₹)" error={errors.paid}>
          <input id={`exp-paid-${id}`} type="number" min={0} step={1} inputMode="numeric" value={paid} onChange={(e) => setPaid(e.target.value)} />
        </Field>
      </div>
      <div className="grid-2">
        <Field id={`exp-vendor-${id}`} label="Who is it paid to? (optional)" error={errors.vendor}>
          <input id={`exp-vendor-${id}`} value={vendor} maxLength={80} onChange={(e) => setVendor(e.target.value)} />
        </Field>
        <Field id={`exp-due-${id}`} label="Balance due on (optional)" error={errors.dueDate}>
          <input id={`exp-due-${id}`} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
      </div>
      <Field id={`exp-notes-${id}`} label="Notes (optional)" error={errors.notes}>
        <input id={`exp-notes-${id}`} value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {errors.form && (
        <p role="alert" className="error">
          {errors.form}
        </p>
      )}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : expense ? 'Save' : 'Add cost'}
        </button>
        <button type="button" className="btn btn-outline" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
