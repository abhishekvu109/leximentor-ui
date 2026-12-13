import Link from "next/link";
import { useRouter } from "next/router";
import { Map as MapIcon, Wallet, TrendingUp, CreditCard, Target, UserCog, Landmark } from "lucide-react";

export const WEALTH_TABS = [
    { href: "/wealth", label: "Wealth Map", icon: MapIcon },
    { href: "/wealth/assets", label: "Assets", icon: Wallet },
    { href: "/wealth/income", label: "Income", icon: TrendingUp },
    { href: "/wealth/liabilities", label: "Liabilities", icon: CreditCard },
    { href: "/wealth/goals", label: "Goals", icon: Target },
    { href: "/wealth/profile", label: "Profile", icon: UserCog },
];

/** Header + module tab bar shared by every /wealth page. */
const WealthShell = ({ title, subtitle, icon: Icon = Landmark, actions, children }) => {
    const { pathname } = useRouter();
    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-1">
                    <div className="flex items-center gap-3">
                        <div className="p-3 bg-indigo-600 text-white rounded-2xl shadow-xl shadow-indigo-100 dark:shadow-none">
                            <Icon size={24} />
                        </div>
                        <h1 className="text-3xl font-black text-gray-900 dark:text-white uppercase tracking-tight">{title}</h1>
                    </div>
                    {subtitle && (
                        <p className="text-sm font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest ml-1">{subtitle}</p>
                    )}
                </div>
                {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
            </div>

            <nav className="flex gap-1 overflow-x-auto -mx-1 px-1 pb-1 border-b border-gray-100 dark:border-gray-800" style={{ scrollbarWidth: "none" }}>
                {WEALTH_TABS.map(({ href, label, icon: TabIcon }) => {
                    const active = pathname === href;
                    return (
                        <Link key={href} href={href}
                            className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-black uppercase tracking-widest whitespace-nowrap transition-all border-b-2 -mb-[1px]
                                ${active
                                    ? "text-indigo-600 border-indigo-600 dark:text-indigo-400 dark:border-indigo-400"
                                    : "text-gray-400 border-transparent hover:text-gray-700 dark:hover:text-gray-200"}`}>
                            <TabIcon size={14} /> {label}
                        </Link>
                    );
                })}
            </nav>

            {children}
        </div>
    );
};

export const PrimaryButton = ({ children, className = "", ...props }) => (
    <button {...props}
        className={`flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white px-5 py-3 rounded-xl font-bold shadow-lg shadow-indigo-100 dark:shadow-none transition-all active:scale-95 text-sm ${className}`}>
        {children}
    </button>
);

export const PrimaryLink = ({ href, children, className = "" }) => (
    <Link href={href}
        className={`flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-3 rounded-xl font-bold shadow-lg shadow-indigo-100 dark:shadow-none transition-all active:scale-95 text-sm ${className}`}>
        {children}
    </Link>
);

export const GhostButton = ({ children, className = "", ...props }) => (
    <button {...props}
        className={`flex items-center justify-center gap-2 p-3 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl text-gray-500 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-all shadow-sm text-sm font-bold disabled:opacity-60 ${className}`}>
        {children}
    </button>
);

export const Card = ({ title, icon: Icon, action, children, className = "", bodyClassName = "p-6" }) => (
    <section className={`bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden ${className}`}>
        {(title || action) && (
            <header className="px-6 pt-6 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    {Icon && (
                        <div className="w-9 h-9 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl flex items-center justify-center shrink-0">
                            <Icon size={18} />
                        </div>
                    )}
                    <h3 className="text-xs font-black uppercase tracking-widest text-gray-700 dark:text-gray-300 truncate">{title}</h3>
                </div>
                {action}
            </header>
        )}
        <div className={bodyClassName}>{children}</div>
    </section>
);

export default WealthShell;
