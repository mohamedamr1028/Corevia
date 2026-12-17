/**
 * Turns what someone typed into the international number WhatsApp needs, digits only.
 * 01012345678, +20 101 234 5678 and 201012345678 all become 201012345678.
 * Returns '' for an empty value and null when it cannot be a real number.
 * Keep this in step with normalizePhone in server/notify.mjs.
 */
export function normalizePhone(raw: string | undefined | null): string | null {
  let digits = String(raw ?? '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (/^01[0125]\d{8}$/.test(digits)) return `2${digits}`
  if (/^1[0125]\d{8}$/.test(digits)) return `20${digits}`
  if (/^201[0125]\d{8}$/.test(digits)) return digits
  // Any other international number: country code first, 8 to 15 digits in all.
  if (digits.length >= 8 && digits.length <= 15 && !digits.startsWith('0')) return digits
  return null
}
