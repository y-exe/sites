import { siteRouteResponse, projectWebsiteResponse } from '../../utils/site-routing'
import { fetchProjects } from '../utils/projects-source'

export default defineEventHandler(async (event) => {
  const request = new Request(getRequestURL(event), { method: getMethod(event) })
  const response =
    siteRouteResponse(request) ||
    (await projectWebsiteResponse(request, async (slug) => {
      const projects = await fetchProjects()
      const project = projects.find((item) => item.slug === slug)
      return project ? { homepage: project.homepage } : null
    }))
  if (response) return response
})
