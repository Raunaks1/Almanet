export function usesOriginalTemplate(id?: string) {
  return usesGuidedLayout(id) || id === 'sourabh' || id === 'mnit';
}

export function usesGuidedLayout(id?: string) {
  return id === 'jakes' || id === 'iitm-compact' || supportsPaperFields(id);
}

export function supportsPaperFields(id?: string) {
  return id === 'low' || id === 'medium' || id === 'bulky';
}
