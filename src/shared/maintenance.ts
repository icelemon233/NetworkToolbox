export function trackMaintenanceDrafts(document: Document) {
  const changed = (event: Event) => {
    const form = (event.target as HTMLElement | null)?.closest('form');
    if (form) form.dataset.cinnaDirty = 'true';
  };
  const submitted = (event: Event) => {
    if (event.target instanceof HTMLFormElement) delete event.target.dataset.cinnaDirty;
  };
  document.addEventListener('input', changed);
  document.addEventListener('change', changed);
  document.addEventListener('submit', submitted, true);
  document.addEventListener('reset', submitted);
  return () => {
    document.removeEventListener('input', changed);
    document.removeEventListener('change', changed);
    document.removeEventListener('submit', submitted, true);
    document.removeEventListener('reset', submitted);
  };
}
export function activeFormDraft() {
  const form = document.activeElement?.closest('form');
  return () => {
    if (form?.isConnected) form.dataset.cinnaDirty = 'true';
  };
}
