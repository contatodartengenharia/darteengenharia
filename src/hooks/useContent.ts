import { useEffect, useState } from 'react'

export interface Service {
  id: string
  title: string
  description: string
  detail: string
  includes: string[]
  active: boolean
}

export interface Project {
  id: string
  title: string
  subtitle: string
  cover: string
  gallery: string[]
}

interface Content {
  services: Service[]
  projects: Project[]
}

async function getJson(url: string): Promise<Content> {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000) })
  if (!res.ok) throw new Error(res.statusText)
  return res.json()
}

let request: Promise<Content> | null = null

/* Conteúdo editado no painel. Sem PHP (ex.: npm run dev), usa o conteúdo inicial. */
function loadContent() {
  request ??= getJson('/api/content.php')
    .catch(() => getJson('/api/seed.json'))
    .catch(() => ({ services: [], projects: [] }))
  return request
}

export function useContent() {
  const [content, setContent] = useState<Content>({ services: [], projects: [] })
  useEffect(() => { loadContent().then(setContent) }, [])
  return content
}
