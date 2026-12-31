import { fetchProjects } from '../utils/projects-source'

export default defineEventHandler(async () => await fetchProjects())
