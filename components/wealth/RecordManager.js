import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, Pencil, Trash2, X, Loader2, RefreshCcw, Search, AlertTriangle, CheckCircle2 } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { PrimaryButton, GhostButton } from "./WealthShell";
import { apiError, unwrap } from "./wealthKit";

/**
 * Generic list + add/edit/delete for a wealth record type.
 *
 * fields:  [{ name, label, type: text|number|date|select|textarea|checkbox, options, required,
 *             show(form) => bool, placeholder, help, step, span }]
 * columns: [{ key, label, align, render(record) }]
 */
const emptyForm = (fields, defaults = {}) =>
    fields.reduce((acc, f) => ({ ...acc, [f.name]: f.type === "checkbox" ? Boolean(f.default) : (f.default ?? "") }), { ...defaults });

export const toPayload = (fields, form) => {
    const out = {};
    fields.forEach((f) => {
        if (f.show && !f.show(form)) return;
        const v = form[f.name];
        if (f.type === "checkbox") { out[f.name] = Boolean(v); return; }
        if (v === "" || v === null || v === undefined) return;
        out[f.name] = f.type === "number" ? Number(v) : v;
    });
    return out;
};

export const Notice = ({ kind = "error", children, onClose }) => {
    const error = kind === "error";
    return (
        <div role={error ? "alert" : "status"}
            className={`p-4 rounded-2xl text-sm font-semibold flex items-start gap-3 border animate-in slide-in-from-top-2
            ${error
                ? "bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-300 border-rose-100 dark:border-rose-800"
                : "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-100 dark:border-emerald-800"}`}>
            {error ? <AlertTriangle size={18} className="shrink-0 mt-0.5" /> : <CheckCircle2 size={18} className="shrink-0 mt-0.5" />}
            <span className="flex-1">{children}</span>
            {onClose && <button onClick={onClose} aria-label="Dismiss" className="opacity-60 hover:opacity-100"><X size={16} /></button>}
        </div>
    );
};

const inputCls = "w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-3 text-sm font-semibold text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 outline-none transition";

export const FieldInput = ({ field, value, onChange }) => {
    const common = { id: `f-${field.name}`, name: field.name, required: field.required, placeholder: field.placeholder };
    if (field.type === "select") {
        return (
            <select {...common} value={value ?? ""} onChange={(e) => onChange(field.name, e.target.value)} className={inputCls}>
                <option value="">{field.required ? "Select…" : "—"}</option>
                {(field.options || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
        );
    }
    if (field.type === "textarea") {
        return <textarea {...common} rows={2} value={value ?? ""} onChange={(e) => onChange(field.name, e.target.value)} className={inputCls} />;
    }
    if (field.type === "checkbox") {
        return (
            <label className="flex items-center gap-3 py-3 text-sm font-semibold text-gray-700 dark:text-gray-200 cursor-pointer">
                <input type="checkbox" name={field.name} checked={Boolean(value)} onChange={(e) => onChange(field.name, e.target.checked)}
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500" />
                {field.checkboxLabel || field.label}
            </label>
        );
    }
    return (
        <input {...common} type={field.type || "text"} step={field.step || (field.type === "number" ? "any" : undefined)}
            min={field.min} max={field.max} value={value ?? ""} onChange={(e) => onChange(field.name, e.target.value)} className={inputCls} />
    );
};

export const FormGrid = ({ fields, form, onChange }) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {fields.filter((f) => !f.show || f.show(form)).map((f) => (
            <div key={f.name} className={`space-y-1.5 ${f.span === 2 ? "sm:col-span-2" : ""}`}>
                {f.type !== "checkbox" && (
                    <label htmlFor={`f-${f.name}`} className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">
                        {f.label}{f.required && <span className="text-rose-500"> *</span>}
                    </label>
                )}
                <FieldInput field={f} value={form[f.name]} onChange={onChange} />
                {f.help && <p className="text-[11px] text-gray-400 dark:text-gray-500 ml-1 leading-snug">{typeof f.help === "function" ? f.help(form) : f.help}</p>}
            </div>
        ))}
    </div>
);

/**
 * Rendered into <body> via a portal: the page's slide-in animation leaves a transform on an
 * ancestor, which would otherwise make `position: fixed` relative to that ancestor.
 */
export const Modal = (props) => {
    const [mounted, setMounted] = useState(false);
    useEffect(() => {
        setMounted(true);
        const onKey = (e) => { if (e.key === "Escape") props.onClose(); };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [props]);
    return mounted ? createPortal(<ModalBody {...props} />, document.body) : null;
};

const ModalBody = ({ title, onClose, children, footer, wide = false }) => (
    <div className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
        onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div role="dialog" aria-modal="true" aria-label={title}
            className={`bg-white dark:bg-gray-800 w-full ${wide ? "sm:max-w-3xl" : "sm:max-w-md"} rounded-t-3xl sm:rounded-3xl shadow-2xl border border-gray-100 dark:border-gray-700 max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-200`}>
            <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 dark:border-gray-700">
                <h2 className="text-lg font-black text-gray-900 dark:text-white uppercase tracking-tight">{title}</h2>
                <button onClick={onClose} aria-label="Close" className="p-2 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl"><X size={20} /></button>
            </div>
            <div className="px-6 py-5 overflow-y-auto">{children}</div>
            {footer && <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-700 flex justify-end gap-3">{footer}</div>}
        </div>
    </div>
);

const RecordManager = ({
    entityLabel, api, fields, columns, defaults, fromRecord, toRequest,
    emptyIcon: EmptyIcon, emptyTitle, emptyText, summary, filterChips, rowActions, searchKeys = ["name"],
    reloadKey,
}) => {
    const { user } = useAuth();
    const username = user?.username;
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [editing, setEditing] = useState(null); // null | { refId?, form }
    const [saving, setSaving] = useState(false);
    const [confirm, setConfirm] = useState(null);
    const [query, setQuery] = useState("");
    const [chip, setChip] = useState("ALL");

    const load = useCallback(async () => {
        if (!username) return;
        setLoading(true);
        try {
            const res = await api.search(username);
            setRecords(unwrap(res) || []);
            setError("");
        } catch (err) {
            setError(apiError(err, `Could not load ${entityLabel}s. Is wealth-service running?`));
        } finally {
            setLoading(false);
        }
    }, [username, api, entityLabel]);

    useEffect(() => { load(); }, [load, reloadKey]);

    useEffect(() => {
        if (!success) return undefined;
        const t = setTimeout(() => setSuccess(""), 3500);
        return () => clearTimeout(t);
    }, [success]);

    const openNew = () => setEditing({ form: emptyForm(fields, defaults) });
    const openEdit = (record) => setEditing({
        refId: record.refId,
        form: { ...emptyForm(fields, defaults), ...(fromRecord ? fromRecord(record) : record) },
    });

    const onChange = (name, value) => setEditing((prev) => ({ ...prev, form: { ...prev.form, [name]: value } }));

    const save = async (e) => {
        e.preventDefault();
        setSaving(true);
        setError("");
        try {
            let body = toPayload(fields, editing.form);
            if (toRequest) body = toRequest(body, editing.form);
            if (editing.refId) {
                await api.update([{ ...body, refId: editing.refId, username }]);
                setSuccess(`${body.name || entityLabel} updated.`);
            } else {
                await api.create([{ ...body, username }]);
                setSuccess(`${body.name || entityLabel} added.`);
            }
            setEditing(null);
            load();
        } catch (err) {
            setError(apiError(err, `Could not save ${entityLabel}.`));
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        const record = confirm;
        setConfirm(null);
        try {
            await api.remove([{ refId: record.refId, username }]);
            setSuccess(`${record.name} deleted.`);
            load();
        } catch (err) {
            setError(apiError(err, `Could not delete ${entityLabel}.`));
        }
    };

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        return records.filter((r) => (chip === "ALL" || !filterChips || filterChips.match(r, chip))
            && (!q || searchKeys.some((k) => String(r[k] || "").toLowerCase().includes(q))));
    }, [records, query, chip, filterChips, searchKeys]);

    return (
        <div className="space-y-6">
            {error && <Notice onClose={() => setError("")}>{error}</Notice>}
            {success && <Notice kind="success">{success}</Notice>}

            {summary && records.length > 0 && summary(records)}

            <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
                <div className="p-5 md:p-6 border-b border-gray-50 dark:border-gray-700 flex flex-col lg:flex-row gap-4 lg:items-center justify-between">
                    <div className="flex flex-wrap gap-2">
                        {filterChips && ["ALL", ...filterChips.values].map((v) => (
                            <button key={v} onClick={() => setChip(v)}
                                className={`px-3 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider transition-all border
                                ${chip === v
                                    ? "bg-indigo-600 text-white border-indigo-600"
                                    : "bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-indigo-300"}`}>
                                {v === "ALL" ? "All" : filterChips.label(v)}
                            </button>
                        ))}
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="relative flex-1 lg:w-64">
                            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${entityLabel}s…`}
                                className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-700 rounded-xl pl-10 pr-3 py-2.5 text-sm font-semibold dark:text-white outline-none focus:ring-2 focus:ring-indigo-500/20" />
                        </div>
                        <GhostButton onClick={load} aria-label="Refresh"><RefreshCcw size={16} className={loading ? "animate-spin" : ""} /></GhostButton>
                        <PrimaryButton onClick={openNew}><Plus size={18} /> <span className="hidden sm:inline">Add {entityLabel}</span></PrimaryButton>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left min-w-[760px]">
                        <thead>
                            <tr className="bg-gray-50 dark:bg-gray-900/60 border-b border-gray-100 dark:border-gray-700">
                                {columns.map((c) => (
                                    <th key={c.key} className={`px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-[0.15em] ${c.align === "right" ? "text-right" : ""}`}>{c.label}</th>
                                ))}
                                <th className="px-4 py-4"><span className="sr-only">Actions</span></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 dark:divide-gray-700/60">
                            {loading ? (
                                <tr><td colSpan={columns.length + 1} className="py-20 text-center">
                                    <Loader2 size={32} className="animate-spin text-indigo-500 mx-auto" />
                                </td></tr>
                            ) : visible.length === 0 ? (
                                <tr><td colSpan={columns.length + 1} className="px-6 py-20 text-center">
                                    <div className="flex flex-col items-center gap-3 text-gray-300 dark:text-gray-600">
                                        {EmptyIcon && <EmptyIcon size={56} strokeWidth={1} />}
                                        <p className="text-base font-black uppercase tracking-widest">{records.length ? "No matches" : emptyTitle}</p>
                                        {!records.length && <p className="text-xs font-semibold text-gray-400 dark:text-gray-500 max-w-sm">{emptyText}</p>}
                                        {!records.length && (
                                            <button onClick={openNew} className="mt-2 px-5 py-2.5 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 rounded-xl text-[11px] font-black uppercase tracking-widest hover:bg-indigo-100">
                                                Add your first {entityLabel}
                                            </button>
                                        )}
                                    </div>
                                </td></tr>
                            ) : visible.map((r) => (
                                <tr key={r.refId} className="hover:bg-indigo-50/30 dark:hover:bg-indigo-500/5 transition-colors group">
                                    {columns.map((c) => (
                                        <td key={c.key} className={`px-6 py-4 text-sm text-gray-700 dark:text-gray-200 ${c.align === "right" ? "text-right tabular-nums" : ""}`}>
                                            {c.render ? c.render(r) : (r[c.key] ?? "—")}
                                        </td>
                                    ))}
                                    <td className="px-4 py-4 whitespace-nowrap">
                                        <div className="flex justify-end gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                                            {rowActions && rowActions(r, load, setSuccess, setError)}
                                            <button onClick={() => openEdit(r)} aria-label={`Edit ${r.name}`} title="Edit"
                                                className="p-2 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"><Pencil size={16} /></button>
                                            <button onClick={() => setConfirm(r)} aria-label={`Delete ${r.name}`} title="Delete"
                                                className="p-2 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"><Trash2 size={16} /></button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {editing && (
                <Modal wide title={editing.refId ? `Edit ${entityLabel}` : `Add ${entityLabel}`} onClose={() => setEditing(null)}
                    footer={<>
                        <button type="button" onClick={() => setEditing(null)} className="px-5 py-3 text-gray-500 font-bold text-sm">Cancel</button>
                        <PrimaryButton type="submit" form="record-form" disabled={saving}>
                            {saving && <Loader2 size={16} className="animate-spin" />} {editing.refId ? "Save changes" : `Add ${entityLabel}`}
                        </PrimaryButton>
                    </>}>
                    <form id="record-form" onSubmit={save}>
                        {error && <div className="mb-4"><Notice>{error}</Notice></div>}
                        <FormGrid fields={fields} form={editing.form} onChange={onChange} />
                    </form>
                </Modal>
            )}

            {confirm && (
                <Modal title={`Delete ${entityLabel}?`} onClose={() => setConfirm(null)}
                    footer={<>
                        <button onClick={() => setConfirm(null)} className="px-5 py-3 text-gray-500 font-bold text-sm">Cancel</button>
                        <button onClick={remove} className="px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm">Delete</button>
                    </>}>
                    <p className="text-sm text-gray-600 dark:text-gray-300">
                        <span className="font-bold">{confirm.name}</span> will be permanently removed. This cannot be undone.
                    </p>
                </Modal>
            )}
        </div>
    );
};

export default RecordManager;
