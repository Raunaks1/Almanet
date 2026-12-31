import { describe, expect, it } from 'vitest';
import { formatJobApplication, readJobApplication } from './jobApplication';

describe('job application links', () => {
  const opening = 'https://careers.example.org/jobs/478?team=R%26D&ref=alumni#apply';

  it('uses the labeled opening and leaves other description links in place', () => {
    const details = 'Learn about us at https://example.org';
    const result = readJobApplication(details + '\r\n  APPLY:  ' + opening + '  \r\nRemote');
    expect(result.url?.href).toBe(opening);
    expect(result.description).toBe(details + '\nRemote');
  });

  it('round-trips the separate opening URL and job details through the saved description', () => {
    const details = 'Build interfaces.\n\nRead more at https://example.org/about';
    const post = formatJobApplication(details, '  ' + opening + '  ');
    expect(post.error).toBeUndefined();
    expect(post.description).toBe(details + '\n\nApply: ' + opening);
    const edit = readJobApplication(post.description);
    expect(edit.description).toBe(details);
    expect(edit.url?.href).toBe(opening);

    const updated = formatJobApplication(edit.description, 'https://example.org/jobs/2');
    expect(readJobApplication(updated.description).url?.href).toBe('https://example.org/jobs/2');
    expect(updated.description).not.toContain(opening);
    const cleared = formatJobApplication(edit.description, '');
    expect(readJobApplication(cleared.description)).toEqual({ description: details, url: null });
  });

  it('requires real details even when the opening URL is filled in', () => {
    expect(formatJobApplication('   ', opening).description.trim()).toBe('');
  });

  it('flags a pasted Apply line that would compete with the separate URL field', () => {
    expect(formatJobApplication('Role\nApply: https://example.org/1', opening).error).toBeTruthy();
  });

  it.each(['javascript:alert(1)', 'https://', 'http://example.org/jobs/1', 'https://user:pass@example.org'])(
    'flags an invalid job opening URL (%s)', (input) => {
      const post = formatJobApplication('Role', input);
      expect(post.error).toBeTruthy();
      expect(post.description).toBe('Role');
    },
  );

  it('does not choose between competing links or guess from other URLs', () => {
    for (const description of [
      'Company website: https://example.org',
      'How to apply: ' + opening,
      'Apply: ' + opening + '\nApply: https://example.org/jobs/2',
    ]) {
      expect(readJobApplication(description)).toMatchObject({ url: null, description });
    }
  });

  it.each([
    '', 'javascript:alert(1)', 'data:text/plain,hello', '//example.org/jobs',
    'https://', 'https://careers.example.org@other.example/jobs', 'https://example.org/ a',
  ])('keeps an invalid Apply line as plain text (%s)', (value) => {
    const description = 'Apply: ' + value;
    expect(readJobApplication(description)).toMatchObject({ url: null, description });
  });
});
