import { useEffect, useState } from "react";
import { UserCog, Loader2, ShieldCheck, Scale, Rocket } from "lucide-react";
import Layout from "@/components/layout/Layout";
import WealthShell, { Card, PrimaryButton } from "@/components/wealth/WealthShell";
import { FormGrid, Notice } from "@/components/wealth/RecordManager";
import { useAuth } from "../../context/AuthContext";
import wealthService from "../../services/wealth.service";
import { unwrap, apiError } from "@/components/wealth/wealthKit";

const RISK = [
    { value: "CONSERVATIVE", label: "Conservative", icon: ShieldCheck, text: "Steadier returns, smaller swings. Equity target −15 pts." },
    { value: "MODERATE", label: "Moderate", icon: Scale, text: "Balanced growth and stability. Equity = 100 − age." },
    { value: "AGGRESSIVE", label: "Aggressive", icon: Rocket, text: "Maximum long-term growth, bigger drops. Equity +15 pts." },
];

const baseFields = [
    { name: "birthYear", label: "Birth year", type: "number", min: 1920, max: new Date().getFullYear() - 18, placeholder: "e.g. 1993" },
    { name: "monthlyExpenses", label: "Monthly expenses", type: "number", min: 0, placeholder: "₹",
        help: "Typical household spend excluding EMIs. Sizes your emergency fund and surplus." },
    { name: "emergencyFundMonths", label: "Emergency fund (months)", type: "number", min: 0, max: 36, placeholder: "6",
        help: "6 is typical; 9–12 if income is irregular or you have dependents." },
    { name: "dependents", label: "Dependents", type: "number", min: 0, max: 20 },
];

const targetFields = [
    { name: "targetEquityPercent", label: "Equity %", type: "number", min: 0, max: 100, required: true },
    { name: "targetDebtPercent", label: "Debt %", type: "number", min: 0, max: 100, required: true },
    { name: "targetGoldPercent", label: "Gold %", type: "number", min: 0, max: 100, help: "Leave empty for the remainder." },
];

const NUMERIC = ["birthYear", "monthlyExpenses", "emergencyFundMonths", "dependents", "targetEquityPercent", "targetDebtPercent", "targetGoldPercent"];

const ProfileLogic = () => {
    const { user } = useAuth();
    const [form, setForm] = useState({ riskAppetite: "MODERATE" });
    const [custom, setCustom] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [saved, setSaved] = useState("");

    useEffect(() => {
        if (!user?.username) return;
        wealthService.getProfile(user.username)
            .then((res) => {
                const p = unwrap(res) || {};
                const clean = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v ?? ""]));
                setForm({ riskAppetite: "MODERATE", ...clean });
                setCustom(p.targetEquityPercent != null && p.targetDebtPercent != null);
            })
            .catch((err) => { if (err?.response?.status !== 404) setError(apiError(err, "Could not load profile.")); })
            .finally(() => setLoading(false));
    }, [user?.username]);

    const onChange = (n, v) => setForm((p) => ({ ...p, [n]: v }));
    const sum = ["targetEquityPercent", "targetDebtPercent", "targetGoldPercent"].reduce((s, k) => s + (Number(form[k]) || 0), 0);

    const save = async (e) => {
        e.preventDefault();
        setSaving(true);
        setError("");
        try {
            const body = { username: user.username, riskAppetite: form.riskAppetite };
            NUMERIC.forEach((k) => {
                if (!custom && k.startsWith("target")) return;
                if (form[k] !== "" && form[k] != null) body[k] = Number(form[k]);
            });
            const res = await wealthService.saveProfile(body);
            const p = unwrap(res) || {};
            setForm((prev) => ({ ...prev, ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v ?? ""])) }));
            setSaved("Profile saved. Your Wealth Map now uses it.");
            setTimeout(() => setSaved(""), 3500);
        } catch (err) {
            setError(apiError(err, "Could not save profile."));
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="py-24 flex justify-center"><Loader2 className="animate-spin text-indigo-500" size={36} /></div>;

    return (
        <form onSubmit={save} className="space-y-6 max-w-4xl">
            {error && <Notice onClose={() => setError("")}>{error}</Notice>}
            {saved && <Notice kind="success">{saved}</Notice>}

            <Card title="Risk appetite" icon={Scale}>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3" role="radiogroup" aria-label="Risk appetite">
                    {RISK.map(({ value, label, icon: Icon, text }) => {
                        const active = form.riskAppetite === value;
                        return (
                            <button type="button" key={value} role="radio" aria-checked={active} onClick={() => onChange("riskAppetite", value)}
                                className={`text-left p-4 rounded-2xl border-2 transition-all ${active
                                    ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-500/10"
                                    : "border-gray-100 dark:border-gray-700 hover:border-indigo-200 dark:hover:border-indigo-500/40"}`}>
                                <Icon size={20} className={active ? "text-indigo-600 dark:text-indigo-400" : "text-gray-400"} />
                                <p className="mt-2 font-black text-gray-900 dark:text-white">{label}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-snug">{text}</p>
                            </button>
                        );
                    })}
                </div>
            </Card>

            <Card title="About you" icon={UserCog}>
                <FormGrid fields={baseFields} form={form} onChange={onChange} />
            </Card>

            <Card title="Target allocation" icon={Scale}
                action={(
                    <label className="flex items-center gap-2 text-xs font-bold text-gray-500 dark:text-gray-400 cursor-pointer">
                        <input type="checkbox" checked={custom} onChange={(e) => setCustom(e.target.checked)} className="w-4 h-4 rounded text-indigo-600" />
                        Set my own
                    </label>
                )}>
                {custom ? (
                    <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            {targetFields.map((f) => <div key={f.name}><FormGrid fields={[f]} form={form} onChange={onChange} /></div>)}
                        </div>
                        <p className={`text-xs font-bold ${sum > 100 ? "text-rose-600" : "text-gray-400"}`}>Total {sum}%{sum > 100 ? " — must not exceed 100%" : ""}</p>
                    </div>
                ) : (
                    <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
                        Using the age rule: equity = 100 − your age, adjusted for risk appetite and kept between 20% and 80%; 10% gold; the rest in debt.
                        Your emergency fund and property are kept outside this mix.
                    </p>
                )}
            </Card>

            <div className="flex justify-end">
                <PrimaryButton type="submit" disabled={saving || (custom && sum > 100)}>
                    {saving && <Loader2 size={16} className="animate-spin" />} Save profile
                </PrimaryButton>
            </div>
        </form>
    );
};

const ProfilePage = () => (
    <Layout content={(
        <WealthShell title="Investor Profile" icon={UserCog} subtitle="Drives your target mix, emergency fund and surplus">
            <ProfileLogic />
        </WealthShell>
    )} />
);
export default ProfilePage;
