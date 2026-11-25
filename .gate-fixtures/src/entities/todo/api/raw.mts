// .mts судят те же правила, что .ts.
export async function raw(token: string): Promise<void> {
  console.log(token)
  localStorage.setItem('access_token', token)
  await fetch('/api/v1/todos')
}
