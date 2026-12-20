/* Pure text word counting shared by the editor and statistics. */
export function countWords(value) {
  const text = String(value ?? '').trim();
  return text ? text.split(/\s+/u).length : 0;
}
