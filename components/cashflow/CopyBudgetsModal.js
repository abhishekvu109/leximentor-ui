import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Copy, Loader2, X } from "lucide-react";
import householdService from "../../services/household.service";

// Copies one month's category budgets into another month. Shows a preview where each
// budget can be unticked or given a new amount; categories already budgeted in the
// target month are unticked by default and replaced only if ticked.

const MONTHS = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];

// Budget dates arrive as [y, m, d] arrays or "yyyy-MM-dd" strings; parse without timezone shifts.
export const budgetYearMonth = (budget) => {
    const d = budget?.budgetDate;
    if (Array.isArray(d)) return { year: d[0], month: d[1] };
    if (typeof d === 'string' && /^\d{4}-\d{2}/.test(d)) return { year: Number(d.slice(0, 4)), month: Number(d.slice(5, 7)) };
    return null;
};

const pad = (n) => String(n).padStart(2, '0');

// Budget date as "yyyy-MM-dd" from either API shape.
const toIsoDate = (d) => {
    if (Array.isArray(d)) return `${d[0]}-${pad(d[1])}-${pad(d[2] || 1)}`;
    if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10);
    return '';
};

const ymIndex = (year, month) => year * 12 + (month - 1);
const fromIndex = (idx) => ({ year: Math.floor(idx / 12), month: (idx % 12) + 1 });

const CopyBudgetsModal = ({ isOpen, onClose, onDone, budgets = [], householdRefId, currency, targetMonth, targetYear }) => {
    const target = { year: Number(targetYear), month: Number(targetMonth) };
    const targetIdx = ymIndex(target.year, target.month);

    // Same day of month as the source budget, clamped to the target month's length (31st -> 30th).
    const targetDateFor = (sourceBudget) => {
        const day = Number(toIsoDate(sourceBudget.budgetDate).slice(8, 10)) || 1;
        const lastDay = new Date(target.year, target.month, 0).getDate();
        return `${target.year}-${pad(target.month)}-${pad(Math.min(day, lastDay))}`;
    };

    // Default source: the latest month before the target that has budgets, else the previous month.
    const defaultSource = useMemo(() => {
        let best = -1;
        budgets.forEach(b => {
            const ym = budgetYearMonth(b);
            if (!ym) return;
            const idx = ymIndex(ym.year, ym.month);
            if (idx < targetIdx && idx > best) best = idx;
        });
        return fromIndex(best >= 0 ? best : targetIdx - 1);
    }, [budgets, targetIdx]);

    const [source, setSource] = useState(defaultSource);
    const [rows, setRows] = useState([]);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (isOpen) { setSource(defaultSource); setError(''); }
    }, [isOpen, defaultSource]);

    const targetByCategory = useMemo(() => {
        const map = new Map();
        budgets.forEach(b => {
            const ym = budgetYearMonth(b);
            if (ym && ym.year === target.year && ym.month === target.month && b.categoryRefId) map.set(String(b.categoryRefId), b);
        });
        return map;
    }, [budgets, target.year, target.month]);

    // Rebuild the preview whenever the source month changes.
    useEffect(() => {
        if (!isOpen) return;
        const sourceBudgets = budgets.filter(b => {
            const ym = budgetYearMonth(b);
            return ym && ym.year === source.year && ym.month === source.month;
        });
        setRows(sourceBudgets
            .map(b => {
                const existing = targetByCategory.get(String(b.categoryRefId));
                return { refId: String(b.refId), source: b, category: b.category || 'Unknown', sourceAmount: b.amount || 0, amount: String(b.amount ?? ''), existing, checked: !existing };
            })
            .sort((a, b) => a.category.localeCompare(b.category)));
    }, [isOpen, budgets, source.year, source.month, targetByCategory]);

    if (!isOpen) return null;

    const sameMonth = source.year === target.year && source.month === target.month;
    const selected = rows.filter(r => r.checked);
    const overwriting = selected.filter(r => r.existing).length;
    const total = selected.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const invalid = selected.some(r => !(Number(r.amount) > 0));
    const allChecked = rows.length > 0 && rows.every(r => r.checked);

    const updateRow = (refId, patch) => setRows(prev => prev.map(r => r.refId === refId ? { ...r, ...patch } : r));
    const toggleAll = () => setRows(prev => prev.map(r => ({ ...r, checked: !allChecked })));

    const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

    const handleCopy = async () => {
        setError('');
        if (selected.length === 0) return setError('Select at least one budget to copy.');
        if (invalid) return setError('Every selected budget needs an amount above 0.');
        setSaving(true);
        // New budgets for the target month go through the regular create (POST, list);
        // ticked categories that already have a target-month budget are updated in place (PUT).
        const toCreate = selected.filter(r => !r.existing).map(r => ({
            amount: Number(r.amount),
            period: r.source.period || 'MONTHLY',
            householdRefId,
            budgetDate: targetDateFor(r.source),
            categoryRefId: r.source.categoryRefId,
        }));
        const toUpdate = selected.filter(r => r.existing).map(r => ({
            refId: r.existing.refId,
            categoryRefId: r.existing.categoryRefId,
            amount: Number(r.amount),
            period: r.existing.period || 'MONTHLY',
            householdRefId,
            budgetDate: toIsoDate(r.existing.budgetDate) || targetDateFor(r.source),
        }));
        let created = 0;
        try {
            if (toCreate.length) {
                await householdService.addBudget(toCreate);
                created = toCreate.length;
            }
            if (toUpdate.length) await householdService.updateBudget(toUpdate);
            onDone?.({ created, updated: toUpdate.length, skipped: rows.filter(r => r.existing && !r.checked).length }, source);
            onClose();
        } catch (err) {
            console.error('Copy budgets failed:', err);
            // Create and update are separate requests; if creating succeeded, say so rather than inviting a duplicate copy.
            setError(created
                ? `Created ${created} budget${created === 1 ? '' : 's'}, but replacing existing ones failed. Close and check before retrying.`
                : 'Copying failed. Nothing was changed — please try again.');
            if (created) onDone?.({ created, updated: 0, skipped: 0 }, source);
        } finally {
            setSaving(false);
        }
    };

    const label = (ym) => `${MONTHS[ym.month - 1]} ${ym.year}`;
    const money = (n) => `${currency || ''} ${Number(n || 0).toLocaleString()}`.trim();

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="bg-white dark:bg-gray-800 rounded-[2rem] shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
                <div className="bg-indigo-600 px-6 py-5 text-white relative">
                    <button onClick={onClose} className="absolute top-4 right-5 p-2 hover:bg-white/20 rounded-xl transition-colors"><X size={18} /></button>
                    <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center mb-2 border border-white/30"><Copy size={20} /></div>
                    <h2 className="text-lg font-black tracking-tight uppercase">Copy Budgets</h2>
                    <p className="text-indigo-100 text-xs font-medium mt-0.5">Reuse a month&apos;s budgets — adjust anything before copying.</p>
                </div>

                <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-700 flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 bg-gray-50 dark:bg-gray-900/50 p-1.5 rounded-xl border border-gray-100 dark:border-gray-700">
                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest pl-2">From</span>
                        <select value={source.month} onChange={e => setSource(s => ({ ...s, month: Number(e.target.value) }))}
                            className="bg-transparent border-none text-xs font-bold uppercase text-gray-700 dark:text-gray-200 outline-none focus:ring-0">
                            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                        </select>
                        <select value={source.year} onChange={e => setSource(s => ({ ...s, year: Number(e.target.value) }))}
                            className="bg-transparent border-none text-xs font-bold text-gray-700 dark:text-gray-200 outline-none focus:ring-0">
                            {years.map(y => <option key={y} value={y}>{y}</option>)}
                        </select>
                    </div>
                    <ArrowRight size={16} className="text-gray-300" />
                    <div className="flex items-center gap-2 bg-indigo-50 dark:bg-indigo-900/20 px-3 py-2.5 rounded-xl border border-indigo-100 dark:border-indigo-800">
                        <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">To</span>
                        <span className="text-xs font-bold uppercase text-indigo-700 dark:text-indigo-300">{label(target)}</span>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto">
                    {sameMonth ? (
                        <p className="p-10 text-center text-sm font-bold text-gray-400">Pick a different month to copy from.</p>
                    ) : rows.length === 0 ? (
                        <p className="p-10 text-center text-sm font-bold text-gray-400">No budgets in {label(source)}. Try another month.</p>
                    ) : (
                        <table className="w-full text-left">
                            <thead className="sticky top-0 bg-gray-50 dark:bg-gray-900">
                                <tr className="text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100 dark:border-gray-700">
                                    <th className="w-12 px-6 py-3"><input type="checkbox" checked={allChecked} onChange={toggleAll} className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500" /></th>
                                    <th className="px-3 py-3">Category</th>
                                    <th className="px-3 py-3">{MONTHS[source.month - 1].slice(0, 3)} budget</th>
                                    <th className="w-40 px-3 py-3">New amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 dark:divide-gray-700">
                                {rows.map(r => (
                                    <tr key={r.refId} className={r.checked ? '' : 'opacity-50'}>
                                        <td className="px-6 py-2.5">
                                            <input type="checkbox" checked={r.checked} onChange={e => updateRow(r.refId, { checked: e.target.checked })}
                                                className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500" />
                                        </td>
                                        <td className="px-3 py-2.5">
                                            <p className="text-sm font-bold text-gray-800 dark:text-white">{r.category}</p>
                                            {r.existing && (
                                                <p className={`text-[10px] font-bold ${r.checked ? 'text-amber-600' : 'text-gray-400'}`}>
                                                    {r.checked ? 'Will replace' : 'Already set'} in {MONTHS[target.month - 1].slice(0, 3)}: {money(r.existing.amount)}
                                                </p>
                                            )}
                                        </td>
                                        <td className="px-3 py-2.5 text-sm font-semibold text-gray-500 tabular-nums">{money(r.sourceAmount)}</td>
                                        <td className="px-3 py-2">
                                            <input inputMode="decimal" value={r.amount} disabled={!r.checked}
                                                onChange={e => updateRow(r.refId, { amount: e.target.value.replace(/[^\d.]/g, '') })}
                                                className={`w-full rounded-lg border-gray-200 dark:border-gray-700 dark:bg-gray-900 text-sm font-bold tabular-nums focus:border-indigo-500 focus:ring-indigo-500 py-1.5 ${r.checked && !(Number(r.amount) > 0) ? 'border-rose-300 bg-rose-50' : ''}`} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>

                <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-900/40 space-y-3">
                    {error && <p className="text-xs font-bold text-rose-600 flex items-center gap-1.5"><AlertCircle size={14} /> {error}</p>}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs text-gray-500">
                            <span className="font-black text-gray-800 dark:text-white">{selected.length}</span> budget{selected.length === 1 ? '' : 's'} · <span className="font-black text-gray-800 dark:text-white tabular-nums">{money(total)}</span>
                            {overwriting > 0 && <span className="text-amber-600 font-bold"> · {overwriting} will replace existing</span>}
                        </p>
                        <div className="flex gap-2">
                            <button onClick={onClose} disabled={saving} className="px-4 py-2.5 text-xs font-bold text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl disabled:opacity-50">Cancel</button>
                            <button onClick={handleCopy} disabled={saving || sameMonth || selected.length === 0}
                                className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-sm font-black rounded-xl shadow-lg shadow-indigo-100 dark:shadow-none transition-all active:scale-95">
                                {saving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                                {saving ? 'Copying...' : `Copy to ${MONTHS[target.month - 1].slice(0, 3)}`}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CopyBudgetsModal;
