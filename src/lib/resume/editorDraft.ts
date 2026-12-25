import type { StructuredResume } from '../../types/resume';

export function resumeDraftKey(userId: string, jobId: string, resumeId: string) {
  return `almanet_resume_draft_${userId}_${jobId}_${resumeId}`;
}

export function readResumeDraft(storage: Pick<Storage, 'getItem'>, key: string): StructuredResume | null {
  try {
    const value = JSON.parse(storage.getItem(key) ?? 'null');
    return value?.version === 1 && value.data?.personalInfo &&
      Array.isArray(value.data.experience) && Array.isArray(value.data.education) &&
      Array.isArray(value.data.projects) && Array.isArray(value.data.skills) &&
      Array.isArray(value.data.certifications) && Array.isArray(value.data.unclassified)
      ? value.data : null;
  } catch {
    return null;
  }
}

export function writeResumeDraft(storage: Pick<Storage, 'setItem'>, key: string, data: StructuredResume) {
  storage.setItem(key, JSON.stringify({ version: 1, data }));
}

/** A re-read may finish after a new edit, another re-read or navigation. */
export function createResumeReadGuard() {
  let revision = 0;
  return {
    start: () => ++revision,
    invalidate: () => { revision++; },
    isCurrent: (request: number) => request === revision,
  };
}
