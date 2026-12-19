'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil } from 'lucide-react';
import { updateBarbriMonthlyBudget } from '@/app/dashboard/barbri-brands-actions';
import { MAX_EDITABLE_BUDGET } from '@/lib/budget-update';
import type { Brand } from '@/services/barbri-brand-core';

export default function BarbriBudgetEditor({ brand, current, monthStart }: { brand: Brand; current: number | null; monthStart: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function open() {
    setValue(current === null ? '' : String(current));
    setError(null);
    setEditing(true);
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    // Some browsers sanitize malformed number input to ''. Never turn badInput into a clear.
    const input = event.currentTarget.elements.namedItem('budget') as HTMLInputElement;
    if (input.validity.badInput || (value !== '' && !input.validity.valid)) {
      setError('Invalid budget amount');
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const result = await updateBarbriMonthlyBudget(brand, monthStart, value);
        if (result.error) { setError(result.error); return; }
        setEditing(false);
        router.refresh();
      } catch {
        setError('Unable to save monthly budget. Please try again.');
      }
    });
  }

  if (!editing) return <button type="button" aria-label="Edit monthly budget" title="Edit monthly budget" onClick={open} className="inline-flex rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-brand-forest"><Pencil size={14} aria-hidden="true" /></button>;
  return <form onSubmit={save} noValidate className="inline-flex flex-wrap items-center gap-2" aria-busy={pending}>
    <input autoFocus type="number" name="budget" aria-label="Monthly budget" aria-invalid={!!error} value={value} onChange={event => setValue(event.target.value)} disabled={pending} min="0" max={MAX_EDITABLE_BUDGET} step="any" placeholder="Not set" className="w-36 rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900" />
    <button type="submit" aria-label="Save budget" disabled={pending} className="rounded bg-brand-forest px-2 py-1 text-xs font-semibold text-white disabled:opacity-50">{pending ? 'Saving…' : 'Save'}</button>
    <button type="button" aria-label="Cancel editing" disabled={pending} onClick={() => { setEditing(false); setError(null); }} className="rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-50">Cancel</button>
    {error && <span role="alert" className="w-full text-xs text-red-600">{error}</span>}
  </form>;
}
