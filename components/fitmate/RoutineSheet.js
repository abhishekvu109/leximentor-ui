import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { dropdownPosition } from "@/components/common/dropdownPosition";
import { AlertCircle, ClipboardPaste, CopyPlus, Info, Plus, Trash2, X } from "lucide-react";

// Sheet-style routine editor over the shared exercise cart.
// One exercise per routine group; every set is its own row with its own reps/weight/unit.
//
// Value mapping mirrors the card builder:
//   reps exercises   -> set.weight holds the rep count, unit 'REPS'
//   weight / time    -> set.weight holds the load/duration, set.reps holds reps

export const UNITS_BY_TYPE = {
    weight: ['KG', 'LB'],
    time: ['sec', 'min', 'HR'],
    reps: ['REPS'],
};

const newSetId = () => Date.now() + Math.random();

const normalize = (s) => (s || '').trim().toLowerCase();

const unitsFor = (exerciseUnit) => UNITS_BY_TYPE[exerciseUnit] || UNITS_BY_TYPE.reps;

const matchUnit = (exerciseUnit, raw) => {
    const units = unitsFor(exerciseUnit);
    const wanted = normalize(raw);
    if (!wanted) return units[0];
    const aliases = { kgs: 'kg', lbs: 'lb', s: 'sec', secs: 'sec', seconds: 'sec', mins: 'min', minutes: 'min', h: 'hr', hrs: 'hr', hours: 'hr', rep: 'reps' };
    const target = aliases[wanted] || wanted;
    return units.find(u => u.toLowerCase() === target) || units[0];
};

// Identity used to keep each exercise in the routine only once.
const identityOf = (item) => item.refId ? `ref:${item.refId}` : `name:${normalize(item.exercise)}`;
const exerciseIdentity = (name, exercise) => exercise?.refId ? `ref:${exercise.refId}` : `name:${normalize(name)}`;

const makeSet = (exerciseUnit, { reps = '', load = '', unit = '' } = {}) => {
    const isRepsOnly = exerciseUnit === 'reps';
    return {
        id: newSetId(),
        weight: isRepsOnly ? String(reps) : String(load),
        reps: isRepsOnly ? '' : String(reps),
        unit: matchUnit(exerciseUnit, unit),
        completed: false,
    };
};

const readSet = (item, set) => item.exerciseUnit === 'reps'
    ? { reps: set.weight, load: '', unit: set.unit }
    : { reps: set.reps, load: set.weight, unit: set.unit };

const copySet = (set) => ({ ...set, id: newSetId(), completed: false });

// Builds a cart item. `exercise` may be null for names not in the library.
export const buildSheetItem = (name, exercise, setValues = [{}, {}, {}], notes = '') => {
    const exerciseUnit = exercise?.unit || 'reps';
    return {
        exercise: exercise?.name || name,
        refId: exercise?.refId || null,
        bodyPart: exercise?.bodyPart?.name,
        muscle: exercise?.targetMuscles?.[0]?.name,
        exerciseUnit,
        sets: setValues.map(v => makeSet(exerciseUnit, v)),
        notes,
    };
};

// Points an item at a (possibly different) exercise, keeping the numbers already typed per set.
const retarget = (item, name, exercise) => {
    const sameType = (exercise?.unit || 'reps') === item.exerciseUnit;
    const values = item.sets.map(s => ({ ...readSet(item, s), unit: sameType ? s.unit : '' }));
    return buildSheetItem(name, exercise, values.length ? values : [{}], item.notes);
};

// Folds items with the same exercise into the first occurrence.
const mergeDuplicates = (items) => {
    const result = [];
    const byId = new Map();
    items.forEach(item => {
        const id = identityOf(item);
        if (!byId.has(id)) {
            byId.set(id, result.length);
            result.push(item);
            return;
        }
        const idx = byId.get(id);
        const target = result[idx];
        // Same identity means same exercise (and measurement type), so sets can be appended as-is.
        result[idx] = { ...target, sets: [...target.sets, ...item.sets.map(copySet)], notes: target.notes || item.notes };
    });
    return result;
};

const rankExercises = (exercises, query, trainingName) => {
    const q = normalize(query);
    const scored = [];
    for (const ex of exercises) {
        const name = normalize(ex.name);
        let score;
        if (!q) score = 3;
        else if (name.startsWith(q)) score = 0;
        else if (name.split(/\s+/).some(w => w.startsWith(q))) score = 1;
        else if (name.includes(q)) score = 2;
        else continue;
        if (trainingName && ex.training?.name !== trainingName) score += 0.5;
        scored.push({ ex, score });
    }
    scored.sort((a, b) => a.score - b.score || a.ex.name.localeCompare(b.ex.name));
    return scored.slice(0, 8).map(s => s.ex);
};

// Also used standalone (e.g. routine details edit mode); onPasteRows, onNavigate and onCreateExercise are optional.
export const ExerciseCell = ({ value, exercises, trainingName, invalid, rowIndex, onCommit, onPasteRows, onCreateExercise, onNavigate, placeholder }) => {
    const [text, setText] = useState(value);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const [rect, setRect] = useState(null);
    const inputRef = useRef(null);
    // Last name handed to onCommit; stops the blur that follows Enter/Tab from committing twice.
    const committedRef = useRef(value);

    useEffect(() => { setText(value); committedRef.current = value; }, [value]);

    const suggestions = useMemo(() => open ? rankExercises(exercises, text, trainingName) : [], [open, exercises, text, trainingName]);
    const exactMatch = suggestions.some(s => normalize(s.name) === normalize(text));
    const showCreate = !!onCreateExercise && open && text.trim() && !exactMatch;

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
    }, [open, text]);

    const commit = (exercise, moveTo) => {
        setOpen(false);
        if (exercise) {
            setText(exercise.name);
            committedRef.current = exercise.name;
            onCommit(exercise.name, exercise);
        } else if (normalize(text) !== normalize(committedRef.current)) {
            const match = exercises.find(e => normalize(e.name) === normalize(text));
            committedRef.current = text;
            onCommit(match ? match.name : text, match || null);
        }
        if (moveTo) onNavigate?.(rowIndex, 'exercise', moveTo);
    };

    const handleKeyDown = (e) => {
        const optionCount = suggestions.length + (showCreate ? 1 : 0);
        if (e.key === 'ArrowDown' && open && optionCount > 0) {
            e.preventDefault();
            setActive(a => (a + 1) % optionCount);
        } else if (e.key === 'ArrowUp' && open && optionCount > 0) {
            e.preventDefault();
            setActive(a => (a - 1 + optionCount) % optionCount);
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            commit(null, e.key === 'ArrowDown' ? 'down' : 'up');
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (open && active < suggestions.length && suggestions[active]) {
                commit(suggestions[active], 'right');
            } else if (open && showCreate && active === suggestions.length) {
                commit(null);
                onCreateExercise(text.trim());
            } else if (text.trim()) {
                commit(null, 'right');
            }
        } else if (e.key === 'Escape') {
            setOpen(false);
            setText(value);
        } else if (e.key === 'Tab') {
            if (open && text.trim() && suggestions[active] && normalize(text) !== normalize(committedRef.current)) {
                commit(suggestions[active]);
            } else {
                commit(null);
            }
        }
    };

    const handlePaste = (e) => {
        const data = e.clipboardData.getData('text');
        if (!onPasteRows || !/[\t\n]/.test(data.trim())) return;
        e.preventDefault();
        setOpen(false);
        onPasteRows(rowIndex, data);
    };

    return (
        <div className="relative">
            <input
                ref={inputRef}
                data-row={rowIndex}
                data-col="exercise"
                value={text}
                placeholder={placeholder}
                onChange={e => { setText(e.target.value); setOpen(true); setActive(0); }}
                onFocus={() => { setOpen(!text); setActive(0); }}
                onBlur={() => commit(null)}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                autoComplete="off"
                className={`w-full h-10 px-3 text-sm font-semibold bg-transparent border-0 outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500 focus:bg-white placeholder:font-normal placeholder:text-gray-300
                    ${invalid ? 'text-red-600' : 'text-gray-800'}`}
            />
            {invalid && (
                <AlertCircle size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-red-500 pointer-events-none" title="Not in your exercise library" />
            )}
            {open && rect && (suggestions.length > 0 || showCreate) && typeof document !== 'undefined' && createPortal(
                <ul
                    style={dropdownPosition(rect)}
                    className="z-[200] bg-white border border-gray-200 rounded-xl shadow-2xl py-1 overflow-y-auto"
                    onMouseDown={e => e.preventDefault()}
                >
                    {suggestions.map((ex, i) => (
                        <li key={ex.refId || ex.name}
                            onMouseEnter={() => setActive(i)}
                            onClick={() => commit(ex, 'right')}
                            className={`px-3 py-2 cursor-pointer flex items-center justify-between gap-3 ${i === active ? 'bg-blue-50' : ''}`}>
                            <span className="text-sm font-semibold text-gray-800 truncate">{ex.name}</span>
                            <span className="shrink-0 flex items-center gap-1.5">
                                {ex.bodyPart?.name && <span className="text-[10px] font-bold px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded uppercase">{ex.bodyPart.name}</span>}
                                <span className="text-[10px] font-bold px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded uppercase">{ex.unit || 'reps'}</span>
                            </span>
                        </li>
                    ))}
                    {showCreate && (
                        <li
                            onMouseEnter={() => setActive(suggestions.length)}
                            onClick={() => { commit(null); onCreateExercise(text.trim()); }}
                            className={`px-3 py-2 cursor-pointer flex items-center gap-2 text-sm font-bold text-blue-600 border-t border-gray-100 ${active === suggestions.length ? 'bg-blue-50' : ''}`}>
                            <Plus size={14} /> Create &quot;{text.trim()}&quot; as a new exercise
                        </li>
                    )}
                </ul>,
                document.body
            )}
        </div>
    );
};


const cellInput = "w-full h-10 px-3 text-sm bg-transparent border-0 outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500 focus:bg-white tabular-nums disabled:cursor-not-allowed";

const RoutineSheet = ({ exerciseCart, setExerciseCart, exercises, trainingName, onCreateExercise }) => {
    const containerRef = useRef(null);
    const [pendingFocus, setPendingFocus] = useState(null);
    const [notice, setNotice] = useState('');
    // Row the exercise cell's "move right" should land on after a commit (differs from the cell's row when merging).
    const commitTargetRef = useRef(null);
    // ExerciseCell calls onNavigate synchronously after onCommit; clear afterwards so a Tab/blur commit can't leave it stale.
    const setCommitTarget = (row) => {
        commitTargetRef.current = row;
        setTimeout(() => { commitTargetRef.current = null; }, 0);
    };

    const exerciseByName = useMemo(() => {
        const map = new Map();
        exercises.forEach(ex => map.set(normalize(ex.name), ex));
        return map;
    }, [exercises]);

    // First global row index of each exercise; set rows are numbered continuously across exercises.
    const offsets = useMemo(() => {
        let acc = 0;
        return exerciseCart.map(item => { const start = acc; acc += item.sets.length; return start; });
    }, [exerciseCart]);
    const totalSets = exerciseCart.reduce((sum, item) => sum + item.sets.length, 0);

    useEffect(() => {
        if (!notice) return;
        const t = setTimeout(() => setNotice(''), 4000);
        return () => clearTimeout(t);
    }, [notice]);

    // Resolve rows typed before their exercise existed (e.g. right after "Create new exercise"),
    // then fold any resulting duplicates into one exercise.
    useEffect(() => {
        let changed = false;
        const resolved = exerciseCart.map(item => {
            if (item.refId) return item;
            const match = exerciseByName.get(normalize(item.exercise));
            if (!match) return item;
            changed = true;
            return retarget(item, match.name, match);
        });
        if (changed) setExerciseCart(mergeDuplicates(resolved));
    }, [exerciseByName]); // eslint-disable-line react-hooks/exhaustive-deps

    // Focus a cell, walking up/down past rows that don't have that column (e.g. merged exercise cells).
    useEffect(() => {
        if (!pendingFocus) return;
        const root = containerRef.current;
        const { col, step = 0 } = pendingFocus;
        let row = pendingFocus.row;
        let el = null;
        for (let guard = 0; guard < 1000 && row >= 0 && row <= totalSets; guard++) {
            const candidate = root?.querySelector(`[data-row="${row}"][data-col="${col}"]`);
            if (candidate && !candidate.disabled) { el = candidate; break; }
            if (!step) break;
            row += step;
        }
        if (!el && step > 0) el = root?.querySelector(`[data-row="${totalSets}"][data-col="exercise"]`);
        if (el) { el.focus(); el.select?.(); }
        setPendingFocus(null);
    }, [pendingFocus, exerciseCart, totalSets]);

    const navigate = (row, col, direction) => {
        if (direction === 'down') setPendingFocus({ row: row + 1, col, step: 1 });
        else if (direction === 'up') setPendingFocus({ row: row - 1, col, step: -1 });
        else if (direction === 'right') {
            setPendingFocus({ row: commitTargetRef.current ?? row, col: 'reps' });
            commitTargetRef.current = null;
        }
    };

    const updateSet = (itemIdx, setIdx, patch) => setExerciseCart(prev => prev.map((item, i) => {
        if (i !== itemIdx) return item;
        const isRepsOnly = item.exerciseUnit === 'reps';
        return {
            ...item,
            sets: item.sets.map((set, j) => {
                if (j !== setIdx) return set;
                const next = { ...set };
                if (patch.reps !== undefined) { if (isRepsOnly) next.weight = patch.reps; else next.reps = patch.reps; }
                if (patch.load !== undefined && !isRepsOnly) next.weight = patch.load;
                if (patch.unit !== undefined) next.unit = patch.unit;
                return next;
            }),
        };
    }));

    const updateNotes = (itemIdx, notes) => setExerciseCart(prev => prev.map((item, i) => i === itemIdx ? { ...item, notes } : item));

    // Copies a set directly below itself (same exercise, never a new exercise row).
    const duplicateSet = (itemIdx, setIdx) => setExerciseCart(prev => prev.map((item, i) => i !== itemIdx ? item : {
        ...item,
        sets: [...item.sets.slice(0, setIdx + 1), copySet(item.sets[setIdx]), ...item.sets.slice(setIdx + 1)],
    }));

    const addSet = (itemIdx) => setExerciseCart(prev => prev.map((item, i) => {
        if (i !== itemIdx) return item;
        const last = item.sets[item.sets.length - 1];
        return { ...item, sets: [...item.sets, last ? copySet(last) : makeSet(item.exerciseUnit)] };
    }));

    const removeSet = (itemIdx, setIdx) => setExerciseCart(prev => prev
        .map((item, i) => i === itemIdx ? { ...item, sets: item.sets.filter((_, j) => j !== setIdx) } : item)
        .filter(item => item.sets.length > 0));

    const removeItem = (itemIdx) => setExerciseCart(prev => prev.filter((_, i) => i !== itemIdx));

    // Picking an exercise: new row, re-pointed row, or — when it's already in the routine — a set added to it.
    const setItemExercise = (itemIdx, name, exercise) => {
        if (!name.trim()) return;
        const id = exerciseIdentity(name, exercise);
        const existingIdx = exerciseCart.findIndex((item, i) => i !== itemIdx && identityOf(item) === id);
        const isEntryRow = itemIdx >= exerciseCart.length;

        if (existingIdx >= 0) {
            const existing = exerciseCart[existingIdx];
            const moving = isEntryRow ? 1 : exerciseCart[itemIdx].sets.length;
            // Row of the first set appended to the existing exercise, after this row (if any) is folded in.
            let target = offsets[existingIdx] + existing.sets.length;
            if (!isEntryRow && itemIdx < existingIdx) target -= exerciseCart[itemIdx].sets.length;
            setCommitTarget(target);
            setNotice(`${existing.exercise} is already in this routine — added ${moving} set${moving === 1 ? '' : 's'} to it.`);
            setExerciseCart(prev => {
                const host = prev[existingIdx];
                const added = isEntryRow
                    ? [host.sets.length ? copySet(host.sets[host.sets.length - 1]) : makeSet(host.exerciseUnit)]
                    : retarget(prev[itemIdx], host.exercise, exercise || null).sets;
                return prev
                    .map((item, i) => i === existingIdx ? { ...item, sets: [...item.sets, ...added] } : item)
                    .filter((_, i) => isEntryRow || i !== itemIdx);
            });
            return;
        }

        if (isEntryRow) {
            setCommitTarget(totalSets);
            setExerciseCart(prev => [...prev, buildSheetItem(name, exercise)]);
            return;
        }

        setCommitTarget(offsets[itemIdx]);
        setExerciseCart(prev => prev.map((item, i) => {
            if (i !== itemIdx) return item;
            if (exercise && item.refId === exercise.refId) return item;
            return retarget(item, name, exercise);
        }));
    };

    // Paste from Excel/Sheets, one line per set: Exercise | Reps | Weight/Time | Unit | Notes.
    // Lines for the same exercise become sets of that exercise.
    const pasteRows = (_rowIndex, data) => {
        const lines = data.replace(/\r/g, '').split('\n').filter(l => l.trim());
        if (lines.length && /^exercise/i.test(lines[0].trim())) lines.shift();
        setExerciseCart(prev => {
            const next = [...prev];
            lines.forEach(line => {
                const [name = '', reps = '', load = '', unit = '', notes = ''] = line.split('\t').map(c => c.trim());
                if (!name) return;
                const match = exerciseByName.get(normalize(name));
                const id = exerciseIdentity(name, match);
                let idx = next.findIndex(item => identityOf(item) === id);
                if (idx < 0) {
                    next.push(buildSheetItem(name, match, [], notes));
                    idx = next.length - 1;
                }
                const item = next[idx];
                next[idx] = { ...item, sets: [...item.sets, makeSet(item.exerciseUnit, { reps, load, unit })], notes: item.notes || notes };
            });
            return next;
        });
    };

    const handleCellKeyDown = (e, row, col, itemIdx, setIdx) => {
        if (e.key === 'Enter' && e.shiftKey) {
            e.preventDefault();
            duplicateSet(itemIdx, setIdx);
            setPendingFocus({ row: row + 1, col });
        } else if (e.key === 'Enter' || (e.key === 'ArrowDown' && col !== 'unit')) {
            e.preventDefault();
            navigate(row, col, 'down');
        } else if (e.key === 'ArrowUp' && col !== 'unit') {
            e.preventDefault();
            navigate(row, col, 'up');
        }
    };

    const numericChange = (value) => value.replace(/[^\d.]/g, '');

    const unresolvedCount = exerciseCart.filter(item => !item.refId).length;

    return (
        <div ref={containerRef} className="flex-1 overflow-y-auto p-6 lg:p-8">
            {/* pb-48 leaves room to scroll the entry row up so suggestions can open below it */}
            <div className="max-w-6xl mx-auto space-y-4 pb-48">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="text-lg font-bold text-gray-800">Routine Sheet</h2>
                        <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-1.5">
                            <ClipboardPaste size={12} />
                            One row per set. Enter moves down, Shift+Enter copies the set below. Paste rows (Exercise, Reps, Weight, Unit, Notes) into an Exercise cell.
                        </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-bold">
                        <span className="px-2.5 py-1 bg-slate-100 text-slate-600 rounded-lg">{exerciseCart.length} exercises</span>
                        <span className="px-2.5 py-1 bg-slate-100 text-slate-600 rounded-lg">{totalSets} sets</span>
                        {unresolvedCount > 0 && (
                            <span className="px-2.5 py-1 bg-red-50 text-red-600 rounded-lg flex items-center gap-1">
                                <AlertCircle size={12} /> {unresolvedCount} not in library
                            </span>
                        )}
                    </div>
                </div>

                {notice && (
                    <div className="flex items-center gap-2 px-4 py-2.5 bg-blue-50 border border-blue-100 text-blue-700 text-xs font-bold rounded-xl">
                        <Info size={14} /> {notice}
                    </div>
                )}

                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-x-auto">
                    <table className="w-full min-w-[900px] border-collapse text-left">
                        <thead>
                            <tr className="bg-gray-50 border-b border-gray-200 text-[10px] font-black text-gray-400 uppercase tracking-widest">
                                <th className="w-[30%] px-3 py-2.5">Exercise</th>
                                <th className="w-14 px-3 py-2.5 border-l border-gray-200 text-center">Set</th>
                                <th className="w-24 px-3 py-2.5 border-l border-gray-200">Reps</th>
                                <th className="w-32 px-3 py-2.5 border-l border-gray-200">Weight / Time</th>
                                <th className="w-24 px-3 py-2.5 border-l border-gray-200">Unit</th>
                                <th className="px-3 py-2.5 border-l border-gray-200">Notes</th>
                                <th className="w-20 px-3 py-2.5" />
                            </tr>
                        </thead>
                        <tbody>
                            {exerciseCart.map((item, itemIdx) => {
                                const isRepsOnly = item.exerciseUnit === 'reps';
                                const span = item.sets.length;
                                return item.sets.map((set, setIdx) => {
                                    const row = offsets[itemIdx] + setIdx;
                                    const first = setIdx === 0;
                                    const last = setIdx === span - 1;
                                    const values = readSet(item, set);
                                    return (
                                        <tr key={set.id} className={`group ${last ? 'border-b border-gray-200' : 'border-b border-gray-100'} ${!item.refId ? 'bg-red-50/40' : 'hover:bg-blue-50/20'}`}>
                                            {first && (
                                                <td rowSpan={span} className="p-0 align-top border-r border-gray-100 bg-white">
                                                    <div className="flex items-center">
                                                        <span className="pl-3 w-8 shrink-0 text-xs font-bold text-gray-400 tabular-nums">{itemIdx + 1}</span>
                                                        <div className="flex-1 min-w-0">
                                                            <ExerciseCell
                                                                value={item.exercise}
                                                                exercises={exercises}
                                                                trainingName={trainingName}
                                                                invalid={!item.refId}
                                                                rowIndex={row}
                                                                onCommit={(name, ex) => setItemExercise(itemIdx, name, ex)}
                                                                onPasteRows={pasteRows}
                                                                onCreateExercise={onCreateExercise}
                                                                onNavigate={navigate}
                                                            />
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-1 pl-8 pr-3 pb-2">
                                                        <button type="button" tabIndex={-1} onClick={() => addSet(itemIdx)}
                                                            className="flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:bg-blue-50 px-2 py-1 rounded-md transition-colors">
                                                            <Plus size={12} /> Set
                                                        </button>
                                                        <button type="button" tabIndex={-1} onClick={() => removeItem(itemIdx)} title="Remove exercise"
                                                            className="p-1 rounded-md text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors">
                                                            <Trash2 size={12} />
                                                        </button>
                                                        {item.bodyPart && (
                                                            <span className="ml-auto text-[9px] font-black px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded uppercase">{item.bodyPart}</span>
                                                        )}
                                                    </div>
                                                </td>
                                            )}
                                            <td className="border-l border-gray-100 text-center text-xs font-black text-gray-400 tabular-nums">{setIdx + 1}</td>
                                            <td className="border-l border-gray-100 p-0">
                                                <input data-row={row} data-col="reps" inputMode="numeric" value={values.reps} placeholder="0"
                                                    onChange={e => updateSet(itemIdx, setIdx, { reps: numericChange(e.target.value) })}
                                                    onKeyDown={e => handleCellKeyDown(e, row, 'reps', itemIdx, setIdx)}
                                                    className={`${cellInput} font-bold text-gray-800 placeholder:text-gray-300`} />
                                            </td>
                                            <td className="border-l border-gray-100 p-0">
                                                <input data-row={row} data-col="load" inputMode="decimal"
                                                    value={values.load}
                                                    placeholder={isRepsOnly ? '—' : '0'}
                                                    disabled={isRepsOnly}
                                                    title={isRepsOnly ? 'This exercise is measured by reps only' : undefined}
                                                    onChange={e => updateSet(itemIdx, setIdx, { load: numericChange(e.target.value) })}
                                                    onKeyDown={e => handleCellKeyDown(e, row, 'load', itemIdx, setIdx)}
                                                    className={`${cellInput} font-bold text-gray-800 placeholder:text-gray-300 disabled:bg-gray-50/60`} />
                                            </td>
                                            <td className="border-l border-gray-100 p-0">
                                                <select data-row={row} data-col="unit" value={values.unit}
                                                    disabled={isRepsOnly}
                                                    onChange={e => updateSet(itemIdx, setIdx, { unit: e.target.value })}
                                                    onKeyDown={e => handleCellKeyDown(e, row, 'unit', itemIdx, setIdx)}
                                                    className={`${cellInput} text-xs font-black uppercase text-blue-600 cursor-pointer disabled:bg-gray-50/60 disabled:text-gray-400`}>
                                                    {unitsFor(item.exerciseUnit).map(u => <option key={u} value={u}>{u}</option>)}
                                                </select>
                                            </td>
                                            {first && (
                                                <td rowSpan={span} className="border-l border-gray-100 p-0 align-top">
                                                    <input data-row={row} data-col="notes" value={item.notes || ''} placeholder="Optional"
                                                        onChange={e => updateNotes(itemIdx, e.target.value)}
                                                        onKeyDown={e => handleCellKeyDown(e, row, 'notes', itemIdx, setIdx)}
                                                        className={`${cellInput} text-gray-600 placeholder:text-gray-300`} />
                                                </td>
                                            )}
                                            <td className="px-2">
                                                <div className="flex items-center justify-end gap-0.5">
                                                    <button type="button" tabIndex={-1} onClick={() => duplicateSet(itemIdx, setIdx)} title="Copy this set below (Shift+Enter)"
                                                        className="p-1.5 rounded-lg text-gray-300 hover:text-blue-500 hover:bg-blue-50 opacity-0 group-hover:opacity-100 transition-all">
                                                        <CopyPlus size={14} />
                                                    </button>
                                                    <button type="button" tabIndex={-1} onClick={() => removeSet(itemIdx, setIdx)} title="Remove set"
                                                        className="p-1.5 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all">
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                });
                            })}

                            {/* Entry row: typing an exercise here appends it (or adds a set if it's already in the routine) */}
                            <tr className="bg-gray-50/40">
                                <td className="p-0">
                                    <div className="flex items-center">
                                        <span className="pl-3 w-8 shrink-0 text-gray-300"><Plus size={14} /></span>
                                        <div className="flex-1 min-w-0">
                                            <ExerciseCell
                                                key={`${exerciseCart.length}-${totalSets}`}
                                                value=""
                                                placeholder="Add exercise…"
                                                exercises={exercises}
                                                trainingName={trainingName}
                                                invalid={false}
                                                rowIndex={totalSets}
                                                onCommit={(name, ex) => setItemExercise(exerciseCart.length, name, ex)}
                                                onPasteRows={pasteRows}
                                                onCreateExercise={onCreateExercise}
                                                onNavigate={navigate}
                                            />
                                        </div>
                                    </div>
                                </td>
                                <td colSpan={6} className="border-l border-gray-100 px-3 text-xs text-gray-300 italic">
                                    Pick an exercise to add it with 3 sets
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default RoutineSheet;
