export function title(input: unknown): string {
  return (input as any).title
}

export function root(): HTMLElement {
  return document.getElementById('root')!
}
