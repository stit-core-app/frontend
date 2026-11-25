// Законно: v8 и istanbul здесь — имена движка и города, а не директивы.
export function cn(...classes: Array<string | false>): string {
  return classes.filter(Boolean).join(' ')
}
