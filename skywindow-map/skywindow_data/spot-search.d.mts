export function searchUSCities(query: string, options?: { signal?: AbortSignal }): Promise<{
  id: number
  name: string
  state: string
  coordinates: [number, number]
}[]>
