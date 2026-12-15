import { useMemo, useState } from "react";
import { Calendar, Plus, Search, Trash2, X } from "lucide-react";
import { ExerciseCell } from "./RoutineSheet";

// Bulk editor for an existing routine: every set of every exercise is editable at once,
// sets and exercises can be added/removed, and nothing is persisted until the page saves.

const UNIT_OPTIONS = ['KG', 'LB', 'REPS', 'sec', 'min', 'HR'];

let keySeq = 0;
const nextKey = () => `draft-${Date.now()}-${keySeq++}`;

// Same defaults as the card builder: reps-only exercises store the rep count in `measurement`.
const defaultsFor = (exercise) => {
    const exerciseUnit = exercise?.unit || 'reps';
    if (exerciseUnit === 'weight') return { measurementUnit: 'Weight', unit: 'KG' };
    if (exerciseUnit === 'time') return { measurementUnit: 'Time', unit: 'sec' };
    return { measurementUnit: 'Reps', unit: 'REPS' };
};

const matchUnitOption = (unit) => UNIT_OPTIONS.find(u => u.toLowerCase() === (unit || '').toLowerCase());

export const toDraft = (routine) => ({
    name: routine.name || '',
    description: routine.description || '',
    workoutDate: (routine.workoutDate || '').substring(0, 10),
    drills: (routine.drills || []).map(d => ({
        _key: d.refId || nextKey(),
        refId: d.refId,
        exercise: d.exercise,
        measurementUnit: d.measurementUnit,
        measurement: d.measurement ?? '',
        unit: matchUnitOption(d.unit) || d.unit || 'KG',
        repetition: d.repetition ?? '',
        notes: d.notes || '',
    })),
});

export const draftToPayload = (refId, draft) => ({
    refId,
    name: draft.name.trim(),
    description: draft.description,
    workoutDate: draft.workoutDate,
    drills: draft.drills.map(d => ({
        ...(d.refId ? { refId: d.refId } : {}),
        exercise: { refId: d.exercise?.refId, name: d.exercise?.name },
        measurementUnit: d.measurementUnit,
        measurement: Number(d.measurement) || 0,
        unit: d.unit,
        repetition: Number(d.repetition) || 0,
        notes: d.notes || '',
    })),
});

export const newDrillsFor = (exercise, numSets = 3) => {
    const defaults = defaultsFor(exercise);
    return Array.from({ length: numSets }, () => ({
        _key: nextKey(),
        exercise,
        ...defaults,
        measurement: '',
        repetition: '',
        notes: '',
    }));
};

const numeric = (value) => value.replace(/[^\d.]/g, '');

const RoutineEditor = ({ draft, setDraft, exercises, trainingName, onBrowse }) => {
    const [quickAddKey, setQuickAddKey] = useState(0);

    // Group by exercise, preserving the order each exercise first appears in.
    const groups = useMemo(() => {
        const map = new Map();
        draft.drills.forEach(d => {
            const id = d.exercise?.refId || d.exercise?.name || 'unknown';
            if (!map.has(id)) map.set(id, { id, exercise: d.exercise, drills: [] });
            map.get(id).drills.push(d);
        });
        return [...map.values()];
    }, [draft.drills]);

    const groupIdOf = (d) => d.exercise?.refId || d.exercise?.name || 'unknown';

    const updateDrill = (key, patch) => setDraft(prev => ({
        ...prev,
        drills: prev.drills.map(d => d._key === key ? { ...d, ...patch } : d),
    }));

    const removeDrill = (key) => setDraft(prev => ({ ...prev, drills: prev.drills.filter(d => d._key !== key) }));

    const removeGroup = (groupId) => setDraft(prev => ({ ...prev, drills: prev.drills.filter(d => groupIdOf(d) !== groupId) }));

    const addSet = (groupId) => setDraft(prev => {
        const lastIdx = prev.drills.map(groupIdOf).lastIndexOf(groupId);
        if (lastIdx < 0) return prev;
        const template = prev.drills[lastIdx];
        const copy = { ...template, _key: nextKey(), refId: undefined };
        return { ...prev, drills: [...prev.drills.slice(0, lastIdx + 1), copy, ...prev.drills.slice(lastIdx + 1)] };
    });

    // Apply one field to every set of an exercise (e.g. bump all sets to 60 kg).
    const applyToAll = (groupId, field, value) => setDraft(prev => ({
        ...prev,
        drills: prev.drills.map(d => groupIdOf(d) === groupId ? { ...d, [field]: value } : d),
    }));

    // An exercise appears once per routine; adding it again adds one more set to it.
    const quickAdd = (name, exercise) => {
        setQuickAddKey(k => k + 1);
        if (!exercise) return;
        if (groups.some(g => g.id === exercise.refId)) addSet(exercise.refId);
        else setDraft(prev => ({ ...prev, drills: [...prev.drills, ...newDrillsFor(exercise)] }));
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-blue-100 shadow-sm p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-3">
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Name</label>
                    <input value={draft.name} onChange={e => setDraft(prev => ({ ...prev, name: e.target.value }))}
                        placeholder="e.g. Push Day + 5K Run"
                        className="w-full rounded-xl border-gray-200 focus:border-blue-500 focus:ring-blue-500 text-base font-bold" />
                </div>
                <div className="md:col-span-2">
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Description</label>
                    <input value={draft.description} onChange={e => setDraft(prev => ({ ...prev, description: e.target.value }))}
                        placeholder="e.g. Push Day"
                        className="w-full rounded-xl border-gray-200 focus:border-blue-500 focus:ring-blue-500 text-sm font-semibold" />
                </div>
                <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1 flex items-center gap-1"><Calendar size={11} /> Workout Date</label>
                    <input type="date" value={draft.workoutDate} onChange={e => setDraft(prev => ({ ...prev, workoutDate: e.target.value }))}
                        className="w-full rounded-xl border-gray-200 focus:border-blue-500 focus:ring-blue-500 text-sm" />
                </div>
            </div>

            {groups.length === 0 && (
                <div className="text-center py-10 bg-gray-50 rounded-3xl border border-dashed border-gray-200 text-sm font-bold text-gray-400">
                    No exercises yet. Add one below.
                </div>
            )}

            {groups.map((group, gIdx) => (
                <div key={group.id} className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
                    <div className="px-6 py-4 bg-gradient-to-r from-gray-50 to-white flex items-center justify-between gap-3 border-b border-gray-100">
                        <div className="min-w-0">
                            <h3 className="text-lg font-black text-gray-800 truncate">{gIdx + 1}. {group.exercise?.name || 'Unknown exercise'}</h3>
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                                {group.drills.length} set{group.drills.length === 1 ? '' : 's'}
                                {group.exercise?.bodyPart?.name ? ` · ${group.exercise.bodyPart.name}` : ''}
                            </p>
                        </div>
                        <button type="button" onClick={() => removeGroup(group.id)} title="Remove exercise"
                            className="p-2 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors">
                            <Trash2 size={16} />
                        </button>
                    </div>

                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="text-[10px] font-black text-gray-400 uppercase tracking-widest bg-gray-50/50 border-b border-gray-100">
                                <th className="w-12 px-4 py-2">Set</th>
                                <th className="px-3 py-2">Weight / Time</th>
                                <th className="w-28 px-3 py-2">Unit</th>
                                <th className="w-28 px-3 py-2">Reps</th>
                                <th className="w-12" />
                            </tr>
                        </thead>
                        <tbody>
                            {group.drills.map((d, sIdx) => (
                                <tr key={d._key} className="group border-b border-gray-50 last:border-none hover:bg-blue-50/20">
                                    <td className="px-4 text-xs font-black text-gray-300">#{sIdx + 1}</td>
                                    <td className="p-1.5">
                                        <input inputMode="decimal" value={d.measurement} placeholder="0"
                                            onChange={e => updateDrill(d._key, { measurement: numeric(e.target.value) })}
                                            className="w-full rounded-lg border-gray-200 text-sm font-bold focus:border-blue-500 focus:ring-blue-500 py-1.5 tabular-nums" />
                                    </td>
                                    <td className="p-1.5">
                                        <select value={d.unit} onChange={e => updateDrill(d._key, { unit: e.target.value })}
                                            className="w-full rounded-lg border-gray-200 text-xs font-black uppercase text-blue-600 focus:border-blue-500 focus:ring-blue-500 py-1.5">
                                            {(UNIT_OPTIONS.includes(d.unit) ? UNIT_OPTIONS : [d.unit, ...UNIT_OPTIONS]).map(u => <option key={u} value={u}>{u}</option>)}
                                        </select>
                                    </td>
                                    <td className="p-1.5">
                                        <input inputMode="numeric" value={d.repetition} placeholder="0"
                                            onChange={e => updateDrill(d._key, { repetition: numeric(e.target.value) })}
                                            className="w-full rounded-lg border-gray-200 text-sm font-bold focus:border-blue-500 focus:ring-blue-500 py-1.5 tabular-nums" />
                                    </td>
                                    <td className="pr-3 text-right">
                                        <button type="button" onClick={() => removeDrill(d._key)} title="Remove set"
                                            className="p-1.5 text-gray-200 hover:text-red-500 hover:bg-red-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all">
                                            <X size={14} />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-gray-50/40 border-t border-gray-100">
                        <button type="button" onClick={() => addSet(group.id)}
                            className="flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:bg-blue-50 px-3 py-1.5 rounded-lg transition-colors">
                            <Plus size={13} /> Add Set
                        </button>
                        {group.drills.length > 1 && (
                            <button type="button"
                                onClick={() => {
                                    const first = group.drills[0];
                                    applyToAll(group.id, 'measurement', first.measurement);
                                    applyToAll(group.id, 'unit', first.unit);
                                    applyToAll(group.id, 'repetition', first.repetition);
                                }}
                                className="text-[11px] font-bold text-gray-400 hover:text-blue-600 px-3 py-1.5 rounded-lg hover:bg-blue-50 transition-colors">
                                Copy set #1 to all sets
                            </button>
                        )}
                    </div>
                </div>
            ))}

            <div className="bg-white rounded-3xl border border-dashed border-blue-200 p-4 flex flex-col md:flex-row md:items-center gap-3">
                <div className="flex items-center gap-2 text-xs font-black text-blue-600 uppercase tracking-widest shrink-0">
                    <Plus size={14} /> Add exercise
                </div>
                <div className="flex-1 rounded-xl border border-gray-200 overflow-hidden">
                    <ExerciseCell
                        key={quickAddKey}
                        value=""
                        placeholder="Type to search your exercise library… (adds 3 sets)"
                        exercises={exercises}
                        trainingName={trainingName}
                        invalid={false}
                        rowIndex={-1}
                        onCommit={quickAdd}
                    />
                </div>
                <button type="button" onClick={onBrowse}
                    className="flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-gray-600 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-xl transition-colors shrink-0">
                    <Search size={14} /> Browse library
                </button>
            </div>
        </div>
    );
};

export default RoutineEditor;
