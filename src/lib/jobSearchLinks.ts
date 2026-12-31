// ─── External job-site search links ───
// Builds "search on other sites" URLs from a role, city and fresher flag.
// Nothing is fetched from these sites; the links are only opened in a new tab.

export interface JobSearchLink {
  id: string;
  name: string;
  url: string;
  category?: 'india' | 'tech' | 'remote' | 'design';
}

export interface JobSearchParams {
  role: string;
  city: string;
  fresher: boolean;
}

// Sites that are more internship/startup oriented get "intern" instead of
// "fresher" appended to the keywords when the fresher flag is on.

const SITES: Array<{
  id: string;
  name: string;
  internshipStyle: boolean;
  category?: 'india' | 'tech' | 'remote' | 'design';
  generalUrl: string;
  searchUrl: (params: { keyword: string; city: string; fresher?: boolean }) => string;
}> = [
  {
    id: 'linkedin',
    name: 'LinkedIn',
    internshipStyle: false,
    generalUrl: 'https://www.linkedin.com/jobs/',
    searchUrl: ({ keyword, city }) => {
      const params = new URLSearchParams();
      if (keyword) params.set('keywords', keyword);
      if (city) params.set('location', city);
      return `https://www.linkedin.com/jobs/search/?${params.toString()}`;
    },
  },
  {
    id: 'naukri',
    name: 'Naukri',
    internshipStyle: false,
    generalUrl: 'https://www.naukri.com/',
    searchUrl: ({ keyword, city }) => {
      const roleSlug = slugify(keyword);
      if (!roleSlug) return 'https://www.naukri.com/';
      const citySlug = city ? slugify(city) : '';
      if (citySlug) return `https://www.naukri.com/${roleSlug}-jobs-in-${citySlug}`;
      return `https://www.naukri.com/${roleSlug}-jobs`;
    },
  },
  {
    id: 'instahyre',
    name: 'Instahyre',
    internshipStyle: false,
    generalUrl: 'https://www.instahyre.com/',
    searchUrl: () => 'https://www.instahyre.com/',
  },
  {
    id: 'glassdoor',
    name: 'Glassdoor',
    internshipStyle: false,
    generalUrl: 'https://www.glassdoor.co.in/Job/jobs.htm',
    searchUrl: ({ keyword, city }) => {
      const params = new URLSearchParams();
      if (keyword) params.set('sc.keyword', keyword);
      if (city) params.set('locKeyword', city);
      return `https://www.glassdoor.co.in/Job/jobs.htm?${params.toString()}`;
    },
  },
  {
    id: 'indeed',
    name: 'Indeed',
    internshipStyle: false,
    generalUrl: 'https://in.indeed.com/jobs',
    searchUrl: ({ keyword, city }) => {
      const params = new URLSearchParams();
      if (keyword) params.set('q', keyword);
      if (city) params.set('l', city);
      return `https://in.indeed.com/jobs?${params.toString()}`;
    },
  },
  {
    id: 'wellfound',
    name: 'Wellfound',
    internshipStyle: true,
    generalUrl: 'https://wellfound.com/jobs',
    searchUrl: () => 'https://wellfound.com/jobs',
  },
  {
    id: 'workatastartup',
    name: 'Y Combinator',
    internshipStyle: true,
    generalUrl: 'https://www.workatastartup.com/jobs',
    searchUrl: () => 'https://www.workatastartup.com/jobs',
  },
  {
    id: 'weworkremotely',
    name: 'We Work Remotely',
    internshipStyle: false,
    generalUrl: 'https://weworkremotely.com/remote-jobs',
    searchUrl: ({ keyword }) => {
      const params = new URLSearchParams();
      if (keyword) params.set('term', keyword);
      return `https://weworkremotely.com/remote-jobs/search?${params.toString()}`;
    },
  },
  // ── Internships & Freshers (India) ──
  {
    id: 'internshala',
    name: 'Internshala',
    internshipStyle: true,
    category: 'india',
    generalUrl: 'https://internshala.com/internships/',
    searchUrl: ({ keyword, city }) => {
      if (!keyword) return 'https://internshala.com/internships/';
      const roleSlug = slugify(keyword).replace(/(?:-intern|-internship)$/, '');
      if (!roleSlug) return 'https://internshala.com/internships/';
      const cityPart = city ? `-in-${slugify(city)}` : '';
      return `https://internshala.com/internships/${roleSlug}-internship${cityPart}/`;
    },
  },
  {
    id: 'unstop',
    name: 'Unstop',
    internshipStyle: true,
    category: 'india',
    generalUrl: 'https://unstop.com/jobs',
    searchUrl: ({ keyword, city, fresher }) => {
      const params = new URLSearchParams();
      if (keyword) params.set('searchTerm', keyword);
      if (city) params.set('location', city);
      const base = fresher ? 'https://unstop.com/internships' : 'https://unstop.com/jobs';
      return `${base}?${params.toString()}`;
    },
  },
  {
    id: 'cuvette',
    name: 'Cuvette',
    internshipStyle: true,
    category: 'india',
    generalUrl: 'https://cuvette.tech/',
    searchUrl: () => 'https://cuvette.tech/',
  },
  {
    id: 'superset',
    name: 'Superset',
    internshipStyle: true,
    category: 'india',
    generalUrl: 'https://joinsuperset.com/',
    searchUrl: () => 'https://joinsuperset.com/',
  },
  {
    id: 'freshersworld',
    name: 'Freshersworld',
    internshipStyle: false,
    category: 'india',
    generalUrl: 'https://www.freshersworld.com/jobs',
    searchUrl: ({ keyword, city }) => {
      const roleSlug = slugify(keyword);
      if (!roleSlug) return 'https://www.freshersworld.com/jobs';
      const cityPart = city ? `-in-${slugify(city)}` : '';
      return `https://www.freshersworld.com/jobs/jobsearch/${roleSlug}-jobs${cityPart}`;
    },
  },
  // ── Tech & Product Roles (India) ──
  {
    id: 'cutshort',
    name: 'Cutshort',
    internshipStyle: false,
    category: 'tech',
    generalUrl: 'https://cutshort.io/jobs',
    searchUrl: ({ keyword, city }) => {
      const roleSlug = slugify(keyword);
      if (!roleSlug) return 'https://cutshort.io/jobs';
      const cityPart = city ? `-in-${slugify(city)}` : '';
      return `https://cutshort.io/jobs/${roleSlug}-jobs${cityPart}`;
    },
  },
  {
    id: 'hirist',
    name: 'Hirist',
    internshipStyle: false,
    category: 'tech',
    generalUrl: 'https://www.hirist.tech/',
    searchUrl: ({ keyword }) => {
      const roleSlug = slugify(keyword);
      if (!roleSlug) return 'https://www.hirist.tech/';
      return `https://www.hirist.tech/k/${roleSlug}-jobs.html`;
    },
  },
  {
    id: 'foundit',
    name: 'Foundit',
    internshipStyle: false,
    category: 'tech',
    generalUrl: 'https://www.foundit.in/srp/results',
    searchUrl: ({ keyword, city }) => {
      const params = new URLSearchParams();
      if (keyword) params.set('query', keyword);
      if (city) params.set('locations', city);
      return `https://www.foundit.in/srp/results?${params.toString()}`;
    },
  },
  {
    id: 'shine',
    name: 'Shine',
    internshipStyle: false,
    category: 'tech',
    generalUrl: 'https://www.shine.com/job-search/',
    searchUrl: ({ keyword, city }) => {
      const roleSlug = slugify(keyword);
      if (!roleSlug) return 'https://www.shine.com/job-search/';
      const cityPart = city ? `-in-${slugify(city)}` : '';
      return `https://www.shine.com/job-search/${roleSlug}-jobs${cityPart}`;
    },
  },
  // ── Remote / Global / Startup ──
  {
    id: 'remotive',
    name: 'Remotive',
    internshipStyle: false,
    category: 'remote',
    generalUrl: 'https://remotive.com/remote-jobs',
    searchUrl: ({ keyword }) => {
      const params = new URLSearchParams();
      if (keyword) params.set('search', keyword);
      return `https://remotive.com/remote-jobs?${params.toString()}`;
    },
  },
  {
    id: 'remoteok',
    name: 'Remote OK',
    internshipStyle: false,
    category: 'remote',
    generalUrl: 'https://remoteok.com/',
    searchUrl: ({ keyword }) => {
      const roleSlug = slugify(keyword);
      if (!roleSlug) return 'https://remoteok.com/';
      return `https://remoteok.com/remote-${roleSlug}-jobs`;
    },
  },
  {
    id: 'simplify',
    name: 'Simplify Jobs',
    internshipStyle: true,
    category: 'remote',
    generalUrl: 'https://simplify.jobs/jobs',
    searchUrl: ({ keyword, city }) => {
      const params = new URLSearchParams();
      if (keyword) params.set('q', keyword);
      if (city) params.set('location', city);
      return `https://simplify.jobs/jobs?${params.toString()}`;
    },
  },
  {
    id: 'jobspresso',
    name: 'Jobspresso',
    internshipStyle: false,
    category: 'remote',
    generalUrl: 'https://jobspresso.co/remote-work/',
    searchUrl: ({ keyword }) => {
      const params = new URLSearchParams();
      if (keyword) params.set('s', keyword);
      return `https://jobspresso.co/remote-work/?${params.toString()}`;
    },
  },
  // ── Design & Engineering / Comp ──
  {
    id: 'dribbble',
    name: 'Dribbble Jobs',
    internshipStyle: false,
    category: 'design',
    generalUrl: 'https://dribbble.com/jobs',
    searchUrl: ({ keyword, city }) => {
      const params = new URLSearchParams();
      if (keyword) params.set('keyword', keyword);
      if (city) params.set('location', city);
      return `https://dribbble.com/jobs?${params.toString()}`;
    },
  },
  {
    id: 'behance',
    name: 'Behance Jobs',
    internshipStyle: false,
    category: 'design',
    generalUrl: 'https://www.behance.net/joblist',
    searchUrl: ({ keyword }) => {
      const params = new URLSearchParams();
      if (keyword) params.set('search', keyword);
      return `https://www.behance.net/joblist?${params.toString()}`;
    },
  },
  {
    id: 'levelsfyi',
    name: 'Levels.fyi Jobs',
    internshipStyle: false,
    category: 'design',
    generalUrl: 'https://www.levels.fyi/jobs',
    searchUrl: ({ keyword, city }) => {
      const params = new URLSearchParams();
      if (keyword) params.set('searchText', keyword);
      if (city) params.set('locationSlug', city);
      return `https://www.levels.fyi/jobs?${params.toString()}`;
    },
  },
];

// Lowercase slug with hyphens; strips special characters so no encoding
// artifacts appear in path-style URLs.
const slugify = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

export function buildJobSearchLinks({
  role,
  city,
  fresher,
}: JobSearchParams): JobSearchLink[] {
  const hasRole = role.trim().length > 0;

  const links = SITES.map((site) => {
    const modifier = fresher ? (site.internshipStyle ? 'intern' : 'fresher') : '';
    const keyword = hasRole
      ? `${role.trim()}${modifier ? ` ${modifier}` : ''}`.trim()
      : '';

    return {
      id: site.id,
      name: site.name,
      category: site.category,
      url: hasRole
        ? site.searchUrl({ keyword, city: city.trim(), fresher })
        : site.generalUrl,
    };
  });

  // Development-only safety check: %25 means a value was encoded twice.
  if (import.meta.env.DEV) {
    for (const link of links) {
      if (link.url.includes('%25')) {
        console.warn('Double-encoded URL detected:', link.id, link.url);
      }
    }
  }

  return links;
}
