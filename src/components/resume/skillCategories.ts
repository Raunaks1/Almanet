export const skillCategories = [
  { name: 'Programming languages', suggestions: ['C', 'C++', 'C#', 'Java', 'Python', 'JavaScript', 'TypeScript', 'Go', 'Rust', 'Swift', 'Kotlin', 'Dart', 'PHP', 'Ruby', 'R', 'SQL'] },
  { name: 'Frameworks & libraries', suggestions: ['React', 'Next.js', 'Angular', 'Vue', 'Svelte', 'Node.js', 'Express', 'NestJS', 'Django', 'Flask', 'FastAPI', 'Spring Boot', 'ASP.NET', 'Ruby on Rails', 'Laravel', 'Tailwind CSS', 'NumPy'] },
  { name: 'Tools & platforms', suggestions: ['Git', 'GitHub', 'GitLab', 'Bitbucket', 'Docker', 'Kubernetes', 'Postman', 'Jenkins', 'GitHub Actions', 'CI/CD', 'Linux', 'Jira', 'Figma', 'AWS'] },
  { name: 'Databases', suggestions: ['PostgreSQL', 'MySQL', 'SQLite', 'MongoDB', 'Redis', 'Elasticsearch', 'Cassandra', 'DynamoDB', 'Firebase', 'Supabase'] },
  { name: 'Soft skills', suggestions: ['Communication', 'Leadership', 'Teamwork', 'Problem solving', 'Critical thinking', 'Adaptability', 'Time management', 'Stakeholder management', 'Collaboration', 'Decision making', 'Mentoring'] },
  { name: 'Languages', suggestions: ['English', 'Hindi', 'Spanish', 'French', 'German', 'Mandarin', 'Japanese', 'Russian', 'Arabic', 'Portuguese', 'Marathi'] },
];

export function findSkillCategory(label: string) {
  const normalize = (value: string) => value.trim().toLowerCase().replace(/\band\b/g, '&').replace(/\s+/g, ' ');
  return skillCategories.find(category => normalize(category.name) === normalize(label));
}

export function initialSkillGroups() {
  return skillCategories.map(category => ({ label: category.name, values: [] as string[] }));
}
