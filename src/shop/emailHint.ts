// "Vouliez-vous dire nom@gmail.com ?" (§17): a domain one or two keys away
// from a common one gets a one-tap fix. Keep in step with WordPress's
// wordpress/src/js/emailHint.ts (same list, same matching).

const DOMAINS = [
  'gmail.com',
  'hotmail.com',
  'hotmail.ca',
  'outlook.com',
  'live.ca',
  'live.com',
  'yahoo.com',
  'yahoo.ca',
  'icloud.com',
  'videotron.ca',
  'bell.net',
  'sympatico.ca',
]

// Edit distance (insert, delete, replace, swap of two neighbours).
function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

/** The corrected address, or null when the domain looks right (or too far from any known one). */
export function suggestEmail(value: string): string | null {
  const at = value.lastIndexOf('@')
  if (at < 1) return null
  const local = value.slice(0, at).trim()
  const typed = value.slice(at + 1).trim().toLowerCase()
  const domain = typed.replace(/\.(con|cmo|cm|om|co)$/, '.com')
  if (!domain) return null
  if (DOMAINS.includes(domain)) return domain === typed ? null : `${local}@${domain}`
  let best: string | null = null
  let score = 3
  for (const known of DOMAINS) {
    const d = distance(domain, known)
    if (d < score) {
      score = d
      best = known
    }
  }
  return best && score <= 2 ? `${local}@${best}` : null
}
