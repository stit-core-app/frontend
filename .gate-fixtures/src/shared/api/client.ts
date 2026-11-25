// Законно: клиент — то место, через которое идёт сеть.
export const apiClient = {
  async get(path: string): Promise<unknown> {
    const response = await fetch(`/api${path}`)
    return response.json()
  },
}
