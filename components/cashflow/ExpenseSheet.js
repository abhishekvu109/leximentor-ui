import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, ClipboardPaste, CopyPlus, Loader2, Plus, Save, Table2, Trash2, X } from "lucide-react";
import { dropdownPosition } from "@/components/common/dropdownPosition";
import householdService from "../../services/household.service";
import { useAuth } from "../../context/AuthContext";

// Spreadsheet-style bulk entry for household expenses. Rows are kept as a local draft
// (per household) and saved together through the existing list-based create endpoint.

const COLUMNS = ['expenseDate', 'amount', 'category', 'description', 'type', 'expenseFor', 'paymentMode', 'items'];

const PAYMENT_MODES = [
    { value: 'UPI', label: 'UPI' },
    { value: 'INTERNET BANKING', label: 'Net Banking' },
    { value: 'DEBIT CARD', label: 'Debit Card' },
    { value: 'CREDIT CARD', label: 'Credit Card' },
    { value: 'CASH', label: 'Cash' },
    { value: 'OTHERS', label: 'Others' },
];
const EXPENSE_FOR = [
    { value: 'FAMILY', label: 'Family' },
    { value: 'PERSONAL', label: 'Personal' },
    { value: 'OTHERS', label: 'Others' },
];
const TYPES = [
    { value: 'ONE_TIME', label: 'One-time' },
    { value: 'RECURRING', label: 'Recurring' },
];

const draftKey = (householdRefId) => `cashflow.expenseSheet.draft.${householdRefId}`;

const normalize = (s) => (s || '').trim().toLowerCase();

// Local yyyy-MM-dd (toISOString would shift to UTC and can land on the wrong day).
const formatLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return formatLocal(d); };
const todayLocal = () => daysAgo(0);

// One-click dates; most entries are for one of these three days.
const QUICK_DATES = [
    { short: 'Today', label: 'Today', days: 0, key: 't' },
    { short: 'Yest.', label: 'Yesterday', days: 1, key: 'y' },
    { short: '2d ago', label: 'Day before yesterday', days: 2, key: 'd' },
];
const quickDates = () => QUICK_DATES.map(q => ({ ...q, value: daysAgo(q.days) }));

let rowSeq = 0;
const newRow = (defaults = {}) => ({
    id: `row-${Date.now()}-${rowSeq++}`,
    expenseDate: defaults.expenseDate || todayLocal(),
    amount: '',
    category: '',
    categoryRefId: '',
    description: '',
    type: defaults.type || 'ONE_TIME',
    expenseFor: defaults.expenseFor || 'FAMILY',
    paymentMode: defaults.paymentMode || 'UPI',
    items: [],
});

const splitItems = (text) => String(text || '').split(',').map(s => s.trim()).filter(Boolean);

// Drafts saved before items became chips stored them as one comma-separated string.
const normalizeDraftRow = (row) => ({ ...newRow(), ...row, items: Array.isArray(row.items) ? row.items : splitItems(row.items) });

// The next row starts with the previous row's date/type/for/payment so a day's spends are quick to log.
const inheritFrom = (row) => row ? { expenseDate: row.expenseDate, type: row.type, expenseFor: row.expenseFor, paymentMode: row.paymentMode } : {};

const isBlank = (row) => !row.amount && !row.category.trim() && !row.description.trim() && row.items.length === 0;

const categoryId = (cat) => String(cat.refId || cat.uuid || '');

const validateRow = (row) => {
    const errors = {};
    const amount = Number(row.amount);
    if (!row.amount || !Number.isFinite(amount) || amount <= 0) errors.amount = 'Enter an amount above 0';
    if (!row.expenseDate) errors.expenseDate = 'Pick a date';
    if (!row.categoryRefId) errors.category = row.category.trim() ? 'Pick a category from the list' : 'Category is required';
    if (!row.description.trim()) errors.description = 'Description is required';
    return errors;
};

// --- Paste parsing (Excel / Google Sheets) ---

const parseDate = (raw) => {
    const s = (raw || '').trim();
    if (!s) return '';
    const word = normalize(s);
    if (word === 'today') return daysAgo(0);
    if (word === 'yesterday' || word === 'yday' || word === 'yest') return daysAgo(1);
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/); // dd/mm/yyyy
    if (m) {
        const year = m[3].length === 2 ? `20${m[3]}` : m[3];
        return `${year}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const parseAmount = (raw) => {
    const cleaned = (raw || '').replace(/[^\d.-]/g, '');
    return cleaned && Number.isFinite(Number(cleaned)) ? String(Math.abs(Number(cleaned))) : '';
};

const parsePaymentMode = (raw, fallback) => {
    const s = normalize(raw);
    if (!s) return fallback;
    if (s.includes('upi') || s.includes('gpay') || s.includes('phonepe') || s.includes('paytm')) return 'UPI';
    if (s.includes('credit')) return 'CREDIT CARD';
    if (s.includes('debit')) return 'DEBIT CARD';
    if (s.includes('cash')) return 'CASH';
    if (s.includes('net') || s.includes('bank') || s.includes('neft') || s.includes('imps')) return 'INTERNET BANKING';
    return 'OTHERS';
};

const parseExpenseFor = (raw, fallback) => {
    const s = normalize(raw);
    if (!s) return fallback;
    if (s.startsWith('fam')) return 'FAMILY';
    if (s.startsWith('per') || s === 'self' || s === 'me') return 'PERSONAL';
    return 'OTHERS';
};

const parseType = (raw, fallback) => {
    const s = normalize(raw);
    if (!s) return fallback;
    return s.startsWith('rec') ? 'RECURRING' : 'ONE_TIME';
};

// --- Category autocomplete cell ---

const rankCategories = (categories, query) => {
    const q = normalize(query);
    const scored = [];
    for (const cat of categories) {
        const name = normalize(cat.name);
        let score;
        if (!q) score = 3;
        else if (name.startsWith(q)) score = 0;
        else if (name.split(/\s+/).some(w => w.startsWith(q))) score = 1;
        else if (name.includes(q)) score = 2;
        else continue;
        if (cat.status && cat.status !== 'ACTIVE') score += 0.5;
        scored.push({ cat, score });
    }
    scored.sort((a, b) => a.score - b.score || a.cat.name.localeCompare(b.cat.name));
    return scored.slice(0, 8).map(s => s.cat);
};

const CategoryCell = ({ row, rowIndex, categories, invalid, onChange, onNavigate, onPaste, cellClass }) => {
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const [rect, setRect] = useState(null);
    const inputRef = useRef(null);

    const suggestions = useMemo(() => open ? rankCategories(categories, row.category) : [], [open, categories, row.category]);

    useEffect(() => {
        if (!open) return;
        const update = () => inputRef.current && setRect(inputRef.current.getBoundingClientRect());
        update();
        window.addEventListener('scroll', update, true);
        window.addEventListener('resize', update);
        return () => {
            window.removeEventListener('scroll', update, true);
            window.removeEventListener('resize', update);
        };
    }, [open, row.category]);

    const pick = (cat) => {
        setOpen(false);
        onChange({ category: cat.name, categoryRefId: categoryId(cat) });
    };

    // On leaving the cell, accept an exact (case-insensitive) name match.
    const resolveTyped = () => {
        setOpen(false);
        if (row.categoryRefId) return;
        const match = categories.find(c => normalize(c.name) === normalize(row.category));
        if (match) onChange({ category: match.name, categoryRefId: categoryId(match) });
    };

    const handleKeyDown = (e) => {
        if (open && suggestions.length > 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            setActive(a => (a + (e.key === 'ArrowDown' ? 1 : -1) + suggestions.length) % suggestions.length);
        } else if (e.key === 'Enter' && !e.shiftKey && open && suggestions[active]) {
            e.preventDefault();
            pick(suggestions[active]);
            onNavigate(rowIndex, 'category', 'right');
        } else if (e.key === 'Tab' && open && row.category.trim() && !row.categoryRefId && suggestions[active]) {
            pick(suggestions[active]);
        } else if (e.key === 'Escape') {
            setOpen(false);
        } else {
            if (['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) resolveTyped();
            onNavigate(rowIndex, 'category', e);
        }
    };

    return (
        <div className="relative">
            <input
                ref={inputRef}
                data-row={rowIndex}
                data-col="category"
                value={row.category}
                placeholder="Category"
                autoComplete="off"
                onChange={e => { onChange({ category: e.target.value, categoryRefId: '' }); setOpen(true); setActive(0); }}
                onFocus={() => { setOpen(!row.category); setActive(0); }}
                onBlur={resolveTyped}
                onKeyDown={handleKeyDown}
                onPaste={onPaste}
                className={`${cellClass} font-semibold ${invalid ? 'text-rose-600' : 'text-gray-800 dark:text-gray-100'}`}
            />
            {open && rect && suggestions.length > 0 && typeof document !== 'undefined' && createPortal(
                <ul style={dropdownPosition(rect, 240)}
                    className="z-[200] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl py-1 overflow-y-auto"
                    onMouseDown={e => e.preventDefault()}>
                    {suggestions.map((cat, i) => (
                        <li key={categoryId(cat) || cat.name}
                            onMouseEnter={() => setActive(i)}
                            onClick={() => { pick(cat); onNavigate(rowIndex, 'category', 'right'); }}
                            className={`px-3 py-2 cursor-pointer flex items-center justify-between gap-3 ${i === active ? 'bg-indigo-50 dark:bg-indigo-900/30' : ''}`}>
                            <span className="text-sm font-semibold text-gray-800 dark:text-gray-100 truncate">{cat.name}</span>
                            {cat.status && cat.status !== 'ACTIVE' && (
                                <span className="text-[10px] font-black text-gray-400 uppercase">{cat.status}</span>
                            )}
                        </li>
                    ))}
                </ul>,
                document.body
            )}
        </div>
    );
};

// --- Date cell: the selected date is always visible; Today / Yesterday / 2 days ago are one click away ---
// Keyboard (in the date field): T today, Y yesterday, D day before yesterday; digits and arrows edit the date as usual.

const DateCell = ({ value, rowIndex, onChange, onKeyDown }) => {
    const quick = quickDates();

    const handleKeyDown = (e) => {
        const q = QUICK_DATES.find(x => x.key === e.key.toLowerCase());
        if (q && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); onChange(daysAgo(q.days)); }
        else onKeyDown(e);
    };

    const pill = (active) => `px-1.5 py-1 rounded-md text-[10px] font-bold transition-colors whitespace-nowrap ${active
        ? 'bg-indigo-600 text-white shadow-sm'
        : 'text-gray-400 dark:text-gray-500 hover:bg-indigo-50 dark:hover:bg-gray-700 hover:text-indigo-600'}`;

    return (
        <div className="flex items-center gap-1 h-10 pr-1.5">
            <input
                type="date"
                data-row={rowIndex}
                data-col="expenseDate"
                value={value}
                max={todayLocal()}
                onChange={e => e.target.value && onChange(e.target.value)}
                onKeyDown={handleKeyDown}
                title="T today · Y yesterday · D day before yesterday"
                className="w-[8.5rem] shrink-0 h-10 px-2 text-sm font-semibold text-gray-800 dark:text-gray-100 bg-transparent border-0 outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-500 focus:bg-white dark:focus:bg-gray-900"
            />
            {quick.map(q => (
                <button key={q.days} type="button" tabIndex={-1} onClick={() => onChange(q.value)} title={`${q.label} (${q.value})`} className={pill(value === q.value)}>
                    {q.short}
                </button>
            ))}
        </div>
    );
};

// --- Items cell: chips like the New Expense form ---
// Enter or comma turns the typed text into a chip; Backspace on an empty input removes the last chip.
// With nothing typed, Enter / arrows fall through to sheet navigation.

const ItemsCell = ({ items, rowIndex, onChange, onKeyDown }) => {
    const [text, setText] = useState('');

    const commit = () => {
        const parts = splitItems(text);
        if (parts.length) onChange([...items, ...parts]);
        setText('');
    };

    const handleKeyDown = (e) => {
        if ((e.key === 'Enter' && !e.shiftKey && text.trim()) || e.key === ',') {
            e.preventDefault();
            commit();
        } else if (e.key === 'Backspace' && !text && items.length) {
            e.preventDefault();
            onChange(items.slice(0, -1));
        } else if (e.key === 'Tab' && text.trim()) {
            commit();
        } else if (!text || e.key === 'Enter') {
            onKeyDown(e);
        }
    };

    return (
        <div className="flex flex-wrap items-center gap-1 min-h-[2.5rem] px-2 py-1 focus-within:ring-2 focus-within:ring-inset focus-within:ring-indigo-500 focus-within:bg-white dark:focus-within:bg-gray-900">
            {items.map((item, idx) => (
                <span key={`${item}-${idx}`} className="inline-flex items-center gap-1 bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold pl-2 pr-1 py-0.5 rounded-full">
                    {item}
                    <button type="button" tabIndex={-1} onClick={() => onChange(items.filter((_, i) => i !== idx))}
                        className="hover:text-indigo-900 dark:hover:text-indigo-100 flex items-center" title={`Remove ${item}`}>
                        <X size={11} />
                    </button>
                </span>
            ))}
            <input
                data-row={rowIndex}
                data-col="items"
                value={text}
                placeholder={items.length ? '' : 'Type + Enter'}
                onChange={e => setText(e.target.value)}
                onKeyDown={handleKeyDown}
                onBlur={commit}
                className="flex-1 min-w-[4rem] h-7 text-sm bg-transparent border-0 outline-none focus:ring-0 p-0 text-gray-700 dark:text-gray-200 placeholder:text-gray-300"
            />
        </div>
    );
};

// --- Sheet modal ---

const cellBase = "w-full h-10 px-3 text-sm bg-transparent border-0 outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-500 focus:bg-white dark:focus:bg-gray-900";

const ExpenseSheet = ({ isOpen, onClose, onSuccess, householdRefId, categories = [], currency }) => {
    const { user } = useAuth();
    const [rows, setRows] = useState(() => [newRow()]);
    const [showErrors, setShowErrors] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [pendingFocus, setPendingFocus] = useState(null);
    const containerRef = useRef(null);
    const loadedRef = useRef(false);

    // Restore an unsaved draft for this household when the sheet opens.
    useEffect(() => {
        if (!isOpen) { loadedRef.current = false; return; }
        let restored = null;
        try {
            const raw = localStorage.getItem(draftKey(householdRefId));
            restored = raw ? JSON.parse(raw) : null;
        } catch (e) { /* storage unavailable or corrupt draft */ }
        setRows(Array.isArray(restored) && restored.length ? restored.map(normalizeDraftRow) : [newRow()]);
        setShowErrors(false);
        setError('');
        loadedRef.current = true;
    }, [isOpen, householdRefId]);

    useEffect(() => {
        if (!isOpen || !loadedRef.current) return;
        try {
            if (rows.every(isBlank)) localStorage.removeItem(draftKey(householdRefId));
            else localStorage.setItem(draftKey(householdRefId), JSON.stringify(rows));
        } catch (e) { /* storage unavailable */ }
    }, [rows, isOpen, householdRefId]);

    useEffect(() => {
        if (!pendingFocus) return;
        const el = containerRef.current?.querySelector(`[data-row="${pendingFocus.row}"][data-col="${pendingFocus.col}"]`);
        if (el) { el.focus(); el.select?.(); }
        setPendingFocus(null);
    }, [pendingFocus, rows]);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented && document.activeElement?.dataset?.col !== 'category') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    const filledRows = rows.filter(r => !isBlank(r));
    const rowErrors = useMemo(() => Object.fromEntries(rows.map(r => [r.id, isBlank(r) ? {} : validateRow(r)])), [rows]);
    const invalidCount = filledRows.filter(r => Object.keys(rowErrors[r.id]).length > 0).length;
    const total = filledRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

    const updateRow = (index, patch) => setRows(prev => prev.map((r, i) => i === index ? { ...r, ...patch } : r));

    const setAllDates = (expenseDate) => setRows(prev => prev.map(r => ({ ...r, expenseDate })));

    const addRow = (focusCol = 'amount') => {
        setRows(prev => [...prev, newRow(inheritFrom(prev[prev.length - 1]))]);
        setPendingFocus({ row: rows.length, col: focusCol });
    };

    const duplicateRow = (index, focusCol) => {
        setRows(prev => [...prev.slice(0, index + 1), { ...prev[index], id: `row-${Date.now()}-${rowSeq++}` }, ...prev.slice(index + 1)]);
        if (focusCol) setPendingFocus({ row: index + 1, col: focusCol });
    };

    const removeRow = (index) => setRows(prev => {
        const next = prev.filter((_, i) => i !== index);
        return next.length ? next : [newRow(inheritFrom(prev[index]))];
    });

    // Enter / arrows move like a spreadsheet; Enter on the last row starts a new one; Shift+Enter copies the row below.
    const navigate = (row, col, eventOrDir) => {
        if (eventOrDir === 'right') {
            const next = COLUMNS[COLUMNS.indexOf(col) + 1];
            if (next) setPendingFocus({ row, col: next });
            return;
        }
        const e = eventOrDir;
        if (!e?.key) return;
        if (e.key === 'Enter' && e.shiftKey) {
            e.preventDefault();
            duplicateRow(row, col);
        } else if (e.key === 'Enter' || (e.key === 'ArrowDown' && col !== 'expenseDate')) {
            // Arrows inside the native date field change the day/month/year, so they don't move rows there.
            e.preventDefault();
            if (row >= rows.length - 1) addRow(col === 'expenseDate' ? 'amount' : col);
            else setPendingFocus({ row: row + 1, col });
        } else if (e.key === 'ArrowUp' && col !== 'expenseDate' && row > 0) {
            e.preventDefault();
            setPendingFocus({ row: row - 1, col });
        }
    };

    // Paste rows: Date | Amount | Category | Description | Payment | For | Type | Items
    const handlePaste = (rowIndex) => (e) => {
        const data = e.clipboardData.getData('text');
        if (!/[\t\n]/.test(data.trim())) return;
        e.preventDefault();
        const lines = data.replace(/\r/g, '').split('\n').filter(l => l.trim());
        if (lines.length && /^(date|amount)/i.test(lines[0].trim())) lines.shift();
        setRows(prev => {
            let defaults = inheritFrom(prev[rowIndex - 1] || prev[rowIndex]);
            const parsed = lines.map(line => {
                const [date, amount, category, description, payment, forWhom, type, items] = line.split('\t').map(c => (c || '').trim());
                const match = categories.find(c => normalize(c.name) === normalize(category));
                const row = {
                    ...newRow(defaults),
                    expenseDate: parseDate(date) || defaults.expenseDate || todayLocal(),
                    amount: parseAmount(amount),
                    category: match ? match.name : (category || ''),
                    categoryRefId: match ? categoryId(match) : '',
                    description: description || '',
                    paymentMode: parsePaymentMode(payment, defaults.paymentMode || 'UPI'),
                    expenseFor: parseExpenseFor(forWhom, defaults.expenseFor || 'FAMILY'),
                    type: parseType(type, defaults.type || 'ONE_TIME'),
                    items: splitItems(items),
                };
                defaults = inheritFrom(row);
                return row;
            });
            const next = [...prev];
            // Overwrite from the pasted row onwards, replacing a trailing blank row rather than leaving it behind.
            next.splice(rowIndex, Math.min(parsed.length, next.length - rowIndex), ...parsed);
            return next;
        });
    };

    const clearSheet = () => {
        if (filledRows.length && !confirm('Clear all rows from the sheet?')) return;
        setRows([newRow()]);
        setShowErrors(false);
        setError('');
    };

    const handleSave = async () => {
        setShowErrors(true);
        setError('');
        if (filledRows.length === 0) return setError('Add at least one expense.');
        if (invalidCount > 0) return setError(`Fix the highlighted cells in ${invalidCount} row${invalidCount === 1 ? '' : 's'} before saving.`);
        setSaving(true);
        try {
            const payload = filledRows.map(r => ({
                householdRefId,
                owner: user?.username || 'unknown',
                amount: parseFloat(r.amount),
                expenseDate: r.expenseDate,
                description: r.description.trim(),
                categoryRefId: r.categoryRefId,
                type: r.type,
                expenseFor: r.expenseFor,
                paymentMode: r.paymentMode,
                items: r.items,
            }));
            await householdService.addExpense(payload);
            try { localStorage.removeItem(draftKey(householdRefId)); } catch (e) { /* storage unavailable */ }
            setRows([newRow()]);
            onSuccess?.(payload.length);
            onClose();
        } catch (err) {
            console.error('Bulk expense save failed:', err);
            setError('Saving failed. Nothing was saved — your rows are still here, please try again.');
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    const errCls = (row, field) => showErrors && rowErrors[row.id]?.[field] ? 'bg-rose-50 dark:bg-rose-900/20 ring-1 ring-inset ring-rose-300' : '';
    const formatMoney = (n) => n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 md:p-6 bg-gray-900/60 backdrop-blur-sm">
            <div ref={containerRef} className="bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-7xl h-[92vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-700 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white"><Table2 size={20} /></div>
                        <div>
                            <h2 className="text-lg font-black text-gray-900 dark:text-white uppercase tracking-tight">Bulk Add Expenses</h2>
                            <p className="text-[11px] text-gray-400 font-medium flex items-center gap-1.5">
                                <ClipboardPaste size={12} />
                                Enter moves down (adds a row at the end), Shift+Enter copies a row. Paste from Excel: Date, Amount, Category, Description, Payment, For, Type, Items.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="text-right">
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{filledRows.length} expense{filledRows.length === 1 ? '' : 's'}</p>
                            <p className="text-lg font-black text-gray-900 dark:text-white tabular-nums">{currency ? `${currency} ` : ''}{formatMoney(total)}</p>
                        </div>
                        <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl" title="Close (draft is kept)"><X size={20} /></button>
                    </div>
                </div>

                {/* Sheet */}
                <div className="flex-1 overflow-auto">
                    <table className="w-full min-w-[1310px] border-collapse text-left">
                        <thead className="sticky top-0 z-10">
                            <tr className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 text-[10px] font-black text-gray-400 uppercase tracking-widest">
                                <th className="w-10 px-3 py-2.5 text-center">#</th>
                                <th className="w-[19rem] px-3 py-2 border-l border-gray-200 dark:border-gray-700">
                                    <div className="flex items-center justify-between gap-2">
                                        <span>Date</span>
                                        <span className="flex items-center gap-0.5 normal-case tracking-normal font-bold">
                                            <span className="text-gray-300 mr-0.5">all:</span>
                                            {quickDates().map(q => (
                                                <button key={q.days} type="button" onClick={() => setAllDates(q.value)} title={`Set every row to ${q.label.toLowerCase()} (${q.value})`}
                                                    className="px-1.5 py-0.5 rounded text-[10px] text-indigo-500 hover:bg-indigo-50 dark:hover:bg-gray-700">
                                                    {q.short}
                                                </button>
                                            ))}
                                        </span>
                                    </div>
                                </th>
                                <th className="w-32 px-3 py-2.5 border-l border-gray-200 dark:border-gray-700">Amount</th>
                                <th className="w-48 px-3 py-2.5 border-l border-gray-200 dark:border-gray-700">Category</th>
                                <th className="px-3 py-2.5 border-l border-gray-200 dark:border-gray-700">Description</th>
                                <th className="w-32 px-3 py-2.5 border-l border-gray-200 dark:border-gray-700">Type</th>
                                <th className="w-28 px-3 py-2.5 border-l border-gray-200 dark:border-gray-700">For</th>
                                <th className="w-36 px-3 py-2.5 border-l border-gray-200 dark:border-gray-700">Payment</th>
                                <th className="w-60 px-3 py-2.5 border-l border-gray-200 dark:border-gray-700">Items</th>
                                <th className="w-20" />
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row, i) => {
                                const keyNav = (col) => (e) => navigate(i, col, e);
                                const errs = showErrors ? rowErrors[row.id] : {};
                                const rowInvalid = Object.keys(errs || {}).length > 0;
                                return (
                                    <tr key={row.id} className={`group border-b border-gray-100 dark:border-gray-700/60 ${rowInvalid ? 'bg-rose-50/30 dark:bg-rose-900/10' : 'hover:bg-indigo-50/30 dark:hover:bg-gray-700/30'}`}>
                                        <td className="px-3 text-center text-xs font-bold text-gray-400 tabular-nums">
                                            {rowInvalid
                                                ? <AlertCircle size={14} className="mx-auto text-rose-500" title={Object.values(errs).join(' · ')} />
                                                : i + 1}
                                        </td>
                                        <td className={`border-l border-gray-100 dark:border-gray-700 p-0 ${errCls(row, 'expenseDate')}`}>
                                            <DateCell value={row.expenseDate} rowIndex={i}
                                                onChange={value => updateRow(i, { expenseDate: value })}
                                                onKeyDown={keyNav('expenseDate')} />
                                        </td>
                                        <td className={`border-l border-gray-100 dark:border-gray-700 p-0 ${errCls(row, 'amount')}`}>
                                            <input data-row={i} data-col="amount" inputMode="decimal" value={row.amount} placeholder="0.00"
                                                onChange={e => updateRow(i, { amount: e.target.value.replace(/[^\d.]/g, '') })}
                                                onKeyDown={keyNav('amount')}
                                                onPaste={handlePaste(i)}
                                                className={`${cellBase} font-bold text-gray-900 dark:text-white tabular-nums placeholder:text-gray-300 placeholder:font-normal`} />
                                        </td>
                                        <td className={`border-l border-gray-100 dark:border-gray-700 p-0 ${errCls(row, 'category')}`} title={errs?.category}>
                                            <CategoryCell row={row} rowIndex={i} categories={categories} invalid={!!errs?.category}
                                                onChange={patch => updateRow(i, patch)} onNavigate={navigate} onPaste={handlePaste(i)}
                                                cellClass={`${cellBase} placeholder:text-gray-300 placeholder:font-normal`} />
                                        </td>
                                        <td className={`border-l border-gray-100 dark:border-gray-700 p-0 ${errCls(row, 'description')}`}>
                                            <input data-row={i} data-col="description" value={row.description} placeholder="What was this for?"
                                                onChange={e => updateRow(i, { description: e.target.value })}
                                                onKeyDown={keyNav('description')}
                                                onPaste={handlePaste(i)}
                                                className={`${cellBase} text-gray-800 dark:text-gray-100 placeholder:text-gray-300`} />
                                        </td>
                                        {[['type', TYPES], ['expenseFor', EXPENSE_FOR], ['paymentMode', PAYMENT_MODES]].map(([field, options]) => (
                                            <td key={field} className="border-l border-gray-100 dark:border-gray-700 p-0">
                                                <select data-row={i} data-col={field} value={row[field]}
                                                    onChange={e => updateRow(i, { [field]: e.target.value })}
                                                    onKeyDown={e => { if (e.key === 'Enter') navigate(i, field, e); }}
                                                    className={`${cellBase} text-xs font-bold text-gray-700 dark:text-gray-200 cursor-pointer`}>
                                                    {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                                                </select>
                                            </td>
                                        ))}
                                        <td className="border-l border-gray-100 dark:border-gray-700 p-0">
                                            <ItemsCell items={row.items} rowIndex={i}
                                                onChange={items => updateRow(i, { items })}
                                                onKeyDown={keyNav('items')} />
                                        </td>
                                        <td className="px-2">
                                            <div className="flex items-center justify-end gap-0.5">
                                                <button type="button" tabIndex={-1} onClick={() => duplicateRow(i)} title="Copy row below (Shift+Enter)"
                                                    className="p-1.5 rounded-lg text-gray-300 hover:text-indigo-600 hover:bg-indigo-50 opacity-0 group-hover:opacity-100 transition-all">
                                                    <CopyPlus size={14} />
                                                </button>
                                                <button type="button" tabIndex={-1} onClick={() => removeRow(i)} title="Remove row"
                                                    className="p-1.5 rounded-lg text-gray-300 hover:text-rose-500 hover:bg-rose-50 opacity-0 group-hover:opacity-100 transition-all">
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    <div className="p-3 pb-40">
                        <button onClick={() => addRow()} className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 px-3 py-2 rounded-lg transition-colors">
                            <Plus size={14} /> Add row
                        </button>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-900/40 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-h-[20px]">
                        {error ? (
                            <span className="text-xs font-bold text-rose-600 flex items-center gap-1.5"><AlertCircle size={14} /> {error}</span>
                        ) : (
                            <span className="text-[11px] text-gray-400">Your rows are kept as a draft on this device until you save.</span>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        <button onClick={clearSheet} disabled={saving} className="px-4 py-2.5 text-xs font-bold text-gray-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors disabled:opacity-50">
                            Clear sheet
                        </button>
                        <button onClick={onClose} disabled={saving} className="px-4 py-2.5 text-xs font-bold text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors disabled:opacity-50">
                            Close
                        </button>
                        <button onClick={handleSave} disabled={saving || filledRows.length === 0}
                            className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-sm font-black rounded-xl shadow-lg shadow-indigo-100 dark:shadow-none transition-all active:scale-95">
                            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                            {saving ? 'Saving...' : `Save ${filledRows.length || ''} expense${filledRows.length === 1 ? '' : 's'}`}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ExpenseSheet;
