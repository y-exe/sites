import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseProjectRow, validateProjectInput } from '../utils/projects.ts'
import { getProjectTags } from '../utils/project-tags.ts'

const validInput = {
  slug: 'demo',
  title: 'Demo',
  summary: 'summary',
  intro: 'intro',
  body: '# Body',
  readmeSource: 'manual',
  repo: 'demo',
  galleryMode: 'custom',
  images: ['/media/projects/a.png', 'https://example.com/b.png', '/media/projects/a.png'],
  tags: ['#Web', 'tool', 'web'],
  homepage: 'example.com',
  links: ['https://example.com/a'],
  language: 'TypeScript',
  license: 'GPL-3.0',
  updatedLabel: '2026-12-31',
  published: true,
}

test('valid project input is normalized and deduplicated', () => {
  const result = validateProjectInput(validInput)
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.deepEqual(result.value.images, ['/media/projects/a.png', 'https://example.com/b.png'])
  assert.deepEqual(result.value.tags, ['web', 'tool'])
  assert.equal(result.value.homepage, 'https://example.com/')
  assert.equal(result.value.links[0], 'https://example.com/a')
})

test('unsafe or malformed fields are rejected', () => {
  const cases = [
    { slug: '../x' },
    { title: '' },
    { readmeSource: 'other' },
    { galleryMode: 'other' },
    { repo: '../secret' },
    { images: ['//evil.example/x.png'] },
    { images: ['/\\evil.example/x.png'] },
    { images: ['javascript:alert(1)'] },
    { homepage: 'javascript:alert(1)' },
    { links: ['data:text/html,hi'] },
    { updatedLabel: '2026/12/31' },
    { published: 'yes' },
  ]
  for (const patch of cases) {
    const result = validateProjectInput({ ...validInput, ...patch })
    assert.equal(result.ok, false, JSON.stringify(patch))
  }
  assert.equal(validateProjectInput(null).ok, false)
  assert.equal(validateProjectInput([]).ok, false)
})

test('project rows parse JSON columns and defaults', () => {
  const project = parseProjectRow({
    id: 7,
    slug: 'demo',
    title: 'Demo',
    images: '["/a.png"]',
    tags: '["web"]',
    links: '["https://example.com"]',
    published: 1,
    sort_order: 3,
  })
  assert.equal(project.id, 7)
  assert.deepEqual(project.images, ['/a.png'])
  assert.deepEqual(project.tags, ['web'])
  assert.equal(project.published, true)
  assert.equal(project.readmeSource, 'none')
  assert.equal(project.galleryMode, 'custom')
})

test('explicit tags win over inferred categories', () => {
  assert.deepEqual(getProjectTags({ slug: 'demo', summary: 'Android app', tags: ['Custom', '#custom'] }), ['custom'])
})
