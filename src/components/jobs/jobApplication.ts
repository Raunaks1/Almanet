const applyLabel = /^\s*apply\s*:\s*/i;

function parseOpeningUrl(link: string): URL | null {
  if (!/^https:\/\/[^\s/\\][^\s\\]*$/i.test(link)) return null;

  try {
    const url = new URL(link);
    if (url.username || url.password || !/^[^.]+(\.[^.]+)+$/.test(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

// Only a standalone Apply line identifies the opening. Descriptions may also
// contain unrelated company, benefits or privacy links.
export function readJobApplication(description: string) {
  const lines = description.split(/\r?\n/);
  const matches = lines.filter((line) => applyLabel.test(line));
  const url = matches.length === 1 ? parseOpeningUrl(matches[0].replace(applyLabel, '').trim()) : null;
  if (!url) return { description, url: null };

  return {
    description: lines.filter((line) => line !== matches[0]).join('\n').trim(),
    url,
  };
}

// The form edits two controls for the existing description format. A link alone
// must never satisfy the required job details field.
export function formatJobApplication(details: string, openingUrl: string) {
  const link = openingUrl.trim();
  const url = parseOpeningUrl(link);
  let error: string | undefined;
  if (link && !url) {
    error = 'Enter a valid HTTPS link to the job opening.';
  } else if (link && details.split(/\r?\n/).some((line) => applyLabel.test(line))) {
    error = 'Remove the “Apply:” line from Job details to use this link.';
  }
  const description = url && !error && details.trim()
    ? details.trimEnd() + '\n\nApply: ' + url.href
    : details;
  return { description, url, error };
}
