const modules = import.meta.glob('../content/*.md', { eager: true });
const requiredFields = ['originalTitle', 'show', 'guest', 'date', 'video', 'description'];

export const episodes = Object.entries(modules).map(([path, episode]) => {
  const slug = path.split('/').pop().replace(/\.md$/, '');
  const { frontmatter } = episode;

  for (const field of requiredFields) {
    if (typeof frontmatter[field] !== 'string' || !frontmatter[field].trim()) {
      throw new Error(`${path}: "${field}" must be a non-empty string`);
    }
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(frontmatter.date)) {
    throw new Error(`${path}: "date" must be a quoted YYYY-MM-DD string`);
  }

  return { slug, ...episode };
}).sort((first, second) =>
  second.frontmatter.date.localeCompare(first.frontmatter.date) || first.slug.localeCompare(second.slug)
);
