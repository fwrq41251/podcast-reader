const modules = import.meta.glob('../transcripts/*.md', { eager: true });

export const transcripts = Object.fromEntries(
  Object.entries(modules).map(([path, transcript]) => [
    path.split('/').pop().replace(/\.md$/, ''),
    transcript,
  ])
);
