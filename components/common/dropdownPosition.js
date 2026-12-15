// Fixed-position style for a suggestion list anchored to an input's bounding rect.
// Opens below the input, or above it when the viewport has more room there,
// and caps its height to the space available so it never runs off-screen.
const DROPDOWN_MAX = 320;

export const dropdownPosition = (rect, minWidth = 320) => {
    const margin = 8;
    const width = Math.min(Math.max(rect.width, minWidth), window.innerWidth - margin * 2);
    const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));
    const spaceBelow = window.innerHeight - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openUp = spaceBelow < Math.min(DROPDOWN_MAX, 240) && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(DROPDOWN_MAX, (openUp ? spaceAbove : spaceBelow) - 4));
    return openUp
        ? { position: 'fixed', bottom: window.innerHeight - rect.top + 4, left, width, maxHeight }
        : { position: 'fixed', top: rect.bottom + 4, left, width, maxHeight };
};
