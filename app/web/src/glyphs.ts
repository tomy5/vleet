// Iterate by Unicode scalar, including supplementary-plane names and emoji.
export function unsupported(text:string,coverage:string) {
  const available = new Set(coverage)
  return [...new Set(text)].filter(c => !/^[\t\r\n]$/.test(c) && !available.has(c))
}
