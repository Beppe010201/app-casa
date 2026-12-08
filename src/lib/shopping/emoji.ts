// Checks for the category icon: exactly one emoji, as people paste it.

const segmenter = new Intl.Segmenter('it', { granularity: 'grapheme' })

// An emoji picture, a flag letter, or a keycap (1️⃣)
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u

/**
 * True if the text is one single emoji. Composite emoji count as one
 * (👨‍👩‍👧, 👍🏽, 🇮🇹, 1️⃣), plain letters and digits do not.
 */
export function isSingleEmoji(text: string): boolean {
  if (text.length === 0 || text.length > 16 || text.trim() !== text)
    return false
  const graphemes = [...segmenter.segment(text)]
  return graphemes.length === 1 && EMOJI.test(text)
}
