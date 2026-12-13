/**
 * Shared vocabulary for the Wealth pages: formatters, labels, colours and enum options.
 *
 * Asset-class colours follow a fixed categorical order validated for colour-vision
 * deficiency on both the light and dark surfaces (adjacent pairs). Several light steps sit
 * under 3:1 contrast, so every chart that uses them also shows labels/values in text.
 */

// ---------------------------------------------------------------- formatting

export const formatINR = (value, { compact = false, decimals = 0 } = {}) => {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
    const n = Number(value);
    const sign = n < 0 ? '-' : '';
    const abs = Math.abs(n);
    if (compact) {
        if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(abs >= 1e9 ? 0 : 2)} Cr`;
        if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(abs >= 1e7 ? 0 : 1)} L`;
        if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}K`;
    }
    return `${sign}₹${abs.toLocaleString('en-IN', { maximumFractionDigits: decimals, minimumFractionDigits: decimals })}`;
};

export const formatPct = (value, digits = 1) =>
    value === null || value === undefined ? '—' : `${Number(value).toFixed(digits)}%`;

export const formatDate = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const humanize = (value) =>
    !value ? '' : String(value).toLowerCase().split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

/** Unwraps the backend's { meta, data } envelope (apiClient already returns response.data). */
export const unwrap = (res) => (res && Object.prototype.hasOwnProperty.call(res, 'data') ? res.data : res);

export const apiError = (err, fallback = 'Something went wrong') =>
    err?.response?.data?.meta?.description || err?.message || fallback;

// ---------------------------------------------------------------- asset classes

export const ASSET_CLASSES = ['EQUITY', 'DEBT', 'GOLD', 'CASH', 'REAL_ESTATE', 'ALTERNATIVE'];

const CLASS_COLORS = {
    light: { EQUITY: '#2a78d6', DEBT: '#1baf7a', GOLD: '#eda100', CASH: '#6250d6', REAL_ESTATE: '#e87ba4', ALTERNATIVE: '#008300' },
    dark: { EQUITY: '#3987e5', DEBT: '#199e70', GOLD: '#c98500', CASH: '#9085e9', REAL_ESTATE: '#d55181', ALTERNATIVE: '#008300' },
};

export const classColor = (assetClass, theme = 'light') =>
    (CLASS_COLORS[theme === 'dark' ? 'dark' : 'light'][assetClass]) || '#8a8984';

export const CLASS_LABELS = {
    EQUITY: 'Equity', DEBT: 'Debt', GOLD: 'Gold', CASH: 'Cash', REAL_ESTATE: 'Real estate', ALTERNATIVE: 'Alternative',
};

/** Dominant class of an asset (from the backend's look-through exposure map). */
export const dominantClass = (exposure) => {
    if (!exposure) return 'ALTERNATIVE';
    return Object.entries(exposure).sort((a, b) => b[1] - a[1])[0]?.[0] || 'ALTERNATIVE';
};

// ---------------------------------------------------------------- chart chrome

export const chartChrome = (theme) => theme === 'dark'
    ? { grid: '#2b3340', axis: '#7b8494', text: '#c3c2b7', surface: '#1f2937', muted: '#4b5563' }
    : { grid: '#eef0f3', axis: '#9ca3af', text: '#52514e', surface: '#ffffff', muted: '#d1d5db' };

// ---------------------------------------------------------------- status / severity

/** Fixed status palette: always paired with an icon and a text label. */
export const SEVERITY = {
    CRITICAL: { label: 'Critical', color: '#d03b3b', tint: 'bg-red-50 dark:bg-red-500/10', ring: 'border-red-100 dark:border-red-500/20' },
    HIGH: { label: 'High', color: '#ec835a', tint: 'bg-orange-50 dark:bg-orange-500/10', ring: 'border-orange-100 dark:border-orange-500/20' },
    MEDIUM: { label: 'Medium', color: '#fab219', tint: 'bg-amber-50 dark:bg-amber-500/10', ring: 'border-amber-100 dark:border-amber-500/20' },
    LOW: { label: 'Low', color: '#0ca30c', tint: 'bg-green-50 dark:bg-green-500/10', ring: 'border-green-100 dark:border-green-500/20' },
    INFO: { label: 'Info', color: '#6b7280', tint: 'bg-gray-50 dark:bg-white/5', ring: 'border-gray-100 dark:border-white/10' },
};

// ---------------------------------------------------------------- enums (mirror the backend)

const opts = (values) => values.map(v => ({ value: v, label: humanize(v) }));

export const ASSET_TYPES = opts([
    'SAVINGS_ACCOUNT', 'CASH', 'FIXED_DEPOSIT', 'RECURRING_DEPOSIT', 'MUTUAL_FUND', 'STOCK', 'ETF', 'BOND',
    'EPF', 'PPF', 'NPS', 'SMALL_SAVINGS_SCHEME', 'SOVEREIGN_GOLD_BOND', 'PHYSICAL_GOLD', 'DIGITAL_GOLD',
    'REAL_ESTATE', 'INSURANCE_SAVINGS_POLICY', 'CRYPTO', 'OTHER',
]).map(o => ({
    ...o,
    label: { EPF: 'EPF', PPF: 'PPF', NPS: 'NPS', ETF: 'ETF', SOVEREIGN_GOLD_BOND: 'Sovereign Gold Bond' }[o.value] || o.label,
}));

export const MF_CATEGORIES = opts([
    'EQUITY_LARGE_CAP', 'EQUITY_MID_CAP', 'EQUITY_SMALL_CAP', 'EQUITY_FLEXI_CAP', 'ELSS', 'INDEX_FUND',
    'SECTORAL_THEMATIC', 'INTERNATIONAL', 'HYBRID_AGGRESSIVE', 'HYBRID_BALANCED_ADVANTAGE', 'HYBRID_CONSERVATIVE',
    'MULTI_ASSET', 'ARBITRAGE', 'DEBT_SHORT_DURATION', 'DEBT_CORPORATE_BOND', 'DEBT_GILT', 'LIQUID', 'OVERNIGHT', 'GOLD_FUND',
]).map(o => (o.value === 'ELSS' ? { ...o, label: 'ELSS (tax saver)' } : o));

export const COMPOUNDING = opts(['QUARTERLY', 'MONTHLY', 'HALF_YEARLY', 'YEARLY', 'SIMPLE']);
export const INCOME_TYPES = opts(['SALARY', 'BONUS', 'BUSINESS', 'FREELANCE', 'RENTAL', 'INTEREST', 'DIVIDEND', 'PENSION', 'SIDE_HUSTLE', 'OTHER']);
export const FREQUENCIES = opts(['MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'ANNUAL', 'ONE_TIME']);
export const LIABILITY_TYPES = opts(['HOME_LOAN', 'CAR_LOAN', 'EDUCATION_LOAN', 'PERSONAL_LOAN', 'GOLD_LOAN', 'LOAN_AGAINST_SECURITIES', 'CREDIT_CARD', 'BNPL', 'OTHER'])
    .map(o => (o.value === 'BNPL' ? { ...o, label: 'Buy now, pay later' } : o));
export const GOAL_PRIORITIES = opts(['ESSENTIAL', 'IMPORTANT', 'ASPIRATIONAL']);
export const RISK_APPETITES = opts(['CONSERVATIVE', 'MODERATE', 'AGGRESSIVE']);

export const LIQUIDITY_ORDER = ['INSTANT', 'WITHIN_A_WEEK', 'PENALTY_TO_EXIT', 'LOCKED_IN', 'ILLIQUID'];
export const LIQUIDITY_LABELS = {
    INSTANT: 'Instant',
    WITHIN_A_WEEK: 'Within a week',
    PENALTY_TO_EXIT: 'Penalty to exit',
    LOCKED_IN: 'Locked in',
    ILLIQUID: 'Illiquid',
};
export const LIQUIDITY_HINTS = {
    INSTANT: 'Savings, cash, liquid funds',
    WITHIN_A_WEEK: 'Stocks, mutual funds, gold',
    PENALTY_TO_EXIT: 'FDs and RDs',
    LOCKED_IN: 'EPF, PPF, NPS, ELSS < 3y',
    ILLIQUID: 'Property',
};

// Which optional asset fields make sense for which type.
const MARKET = ['MUTUAL_FUND', 'STOCK', 'ETF', 'SOVEREIGN_GOLD_BOND', 'DIGITAL_GOLD', 'PHYSICAL_GOLD', 'CRYPTO'];
const INTEREST = ['FIXED_DEPOSIT', 'RECURRING_DEPOSIT', 'PPF', 'EPF', 'SMALL_SAVINGS_SCHEME', 'BOND'];
const MATURITY = ['FIXED_DEPOSIT', 'RECURRING_DEPOSIT', 'BOND', 'SMALL_SAVINGS_SCHEME', 'SOVEREIGN_GOLD_BOND', 'INSURANCE_SAVINGS_POLICY'];
const CONTRIBUTION = ['MUTUAL_FUND', 'RECURRING_DEPOSIT', 'PPF', 'EPF', 'NPS', 'SMALL_SAVINGS_SCHEME', 'STOCK', 'ETF', 'DIGITAL_GOLD', 'INSURANCE_SAVINGS_POLICY'];
const EQUITY_SPLIT_CATEGORIES = ['HYBRID_AGGRESSIVE', 'HYBRID_BALANCED_ADVANTAGE', 'HYBRID_CONSERVATIVE', 'MULTI_ASSET'];

export const assetFieldRules = {
    market: (f) => MARKET.includes(f.assetType),
    interest: (f) => INTEREST.includes(f.assetType),
    maturity: (f) => MATURITY.includes(f.assetType),
    contribution: (f) => CONTRIBUTION.includes(f.assetType),
    equitySplit: (f) => f.assetType === 'NPS' || f.assetType === 'INSURANCE_SAVINGS_POLICY'
        || (f.assetType === 'MUTUAL_FUND' && EQUITY_SPLIT_CATEGORIES.includes(f.mutualFundCategory)),
    mutualFund: (f) => f.assetType === 'MUTUAL_FUND',
};
