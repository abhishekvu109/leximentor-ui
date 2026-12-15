// Display name for a routine: its own name, else its description (older routines),
// else a stable fallback built from the refId so every routine is still distinguishable.
export const routineDisplayName = (routine) => {
    if (!routine) return '';
    const name = routine.name?.trim();
    if (name) return name;
    const description = routine.description?.trim();
    if (description) return description;
    const id = String(routine.refId || '');
    return id ? `Routine #${id.slice(-6)}` : 'Untitled Routine';
};

// True when the routine has no name of its own and the title is a fallback.
export const isFallbackName = (routine) => !routine?.name?.trim();
