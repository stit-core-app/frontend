// Законно: объявление модуля описывает чужой default export.
declare module '*.md' {
  const text: string
  export default text
}
