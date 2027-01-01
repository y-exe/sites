type TaggedProject = {
  name?: string
  slug?: string
  tags?: string[]
  topics?: string[]
  language?: string | null
  description?: string | null
  summary?: string | null
}

export const getProjectTags = (project: TaggedProject): readonly string[] => {
  if (Array.isArray(project.tags) && project.tags.length) {
    const tags = [...new Set(project.tags.map((tag) => tag.trim().replace(/^#+/, '').toLowerCase()).filter(Boolean))]
    if (tags.length) return tags
  }
  const name = project.name ?? project.slug ?? ''
  const topics = (project.topics || []).map((topic) => topic.toLowerCase())
  const tags = new Set<string>()
  if (
    topics.some((topic) => /^(web|website|nextjs|nuxtjs|vuejs|react|frontend)$/.test(topic)) ||
    ['HTML', 'CSS', 'Vue', 'Svelte'].includes(project.language || '')
  )
    tags.add('web')
  const description = project.description || project.summary || ''
  if (topics.includes('android') || /\bandroid\b/i.test(description)) tags.add('android')
  if (topics.some((topic) => /^discord(?:-|$)/.test(topic))) tags.add('discord')
  if (/self-?bot/i.test(name)) tags.add('selfbot')
  else if (/(?:^|-)bot(?:-|$)/i.test(name)) tags.add('bot')
  return tags.size ? [...tags] : ['tool']
}

export const getProjectTagCounts = (projects: TaggedProject[]) => {
  const counts = new Map<string, number>()
  for (const project of projects) {
    for (const tag of getProjectTags(project)) counts.set(tag, (counts.get(tag) || 0) + 1)
  }
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}
