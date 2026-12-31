export function usesOriginalTemplate(id?: string) {
  return usesGuidedLayout(id) || id === 'sourabh' || id === 'mnit';
}

export function usesGuidedLayout(id?: string) {
  return id === 'jakes' || id === 'iitm-compact' || id === 'bulky';
}
