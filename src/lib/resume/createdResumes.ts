import { readResumeDraft } from './editorDraft';
import type { StructuredResume } from '../../types/resume';

const prefix = (userId: string) => `almanet_created_resume_${userId}_`;
export const createdResumeKey = (userId: string, id: string) => prefix(userId) + id;
export const createdResumePath = (id: string) => `/jobs/resumes/${id}`;

export function listCreatedResumes(userId: string): { id: string; data: StructuredResume }[] {
  try {
    const entries = [];
    const keyPrefix = prefix(userId);
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith(keyPrefix)) continue;
      const data = readResumeDraft(localStorage, key);
      if (data) entries.push({ id: key.slice(keyPrefix.length), data });
    }
    return entries;
  } catch {
    return [];
  }
}
