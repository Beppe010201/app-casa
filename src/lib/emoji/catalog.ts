// Emoji offered by the picker, in groups, with Italian names for the search.
// Each page shows its own group first: the shopping categories "Cibo e casa",
// the calendars "Calendari". An emoji in more than one group appears once and
// is found with the words of all its groups. Any other emoji can be typed or
// pasted (checked as one emoji).

export interface CatalogEmoji {
  emoji: string
  /** Read by screen readers and searched. */
  name: string
  /** Other words that find it. */
  keywords?: string
}

const FOOD_HOME: readonly CatalogEmoji[] = [
  // Frutta e verdura
  { emoji: '🍎', name: 'mela', keywords: 'frutta' },
  { emoji: '🍐', name: 'pera', keywords: 'frutta' },
  { emoji: '🍊', name: 'arancia', keywords: 'frutta agrumi mandarino' },
  { emoji: '🍋', name: 'limone', keywords: 'frutta agrumi' },
  { emoji: '🍌', name: 'banana', keywords: 'frutta' },
  { emoji: '🍉', name: 'anguria', keywords: 'frutta cocomero' },
  { emoji: '🍇', name: 'uva', keywords: 'frutta' },
  { emoji: '🍓', name: 'fragola', keywords: 'frutta' },
  { emoji: '🫐', name: 'mirtilli', keywords: 'frutta frutti di bosco' },
  { emoji: '🍒', name: 'ciliegie', keywords: 'frutta' },
  { emoji: '🍑', name: 'pesca', keywords: 'frutta' },
  { emoji: '🥭', name: 'mango', keywords: 'frutta esotica' },
  { emoji: '🍍', name: 'ananas', keywords: 'frutta esotica' },
  { emoji: '🥥', name: 'cocco', keywords: 'frutta esotica' },
  { emoji: '🥝', name: 'kiwi', keywords: 'frutta' },
  { emoji: '🍅', name: 'pomodoro', keywords: 'verdura' },
  { emoji: '🍆', name: 'melanzana', keywords: 'verdura' },
  { emoji: '🥑', name: 'avocado', keywords: 'verdura frutta' },
  { emoji: '🥦', name: 'broccoli', keywords: 'verdura ortaggi' },
  { emoji: '🥬', name: 'insalata', keywords: 'verdura lattuga' },
  { emoji: '🥒', name: 'cetriolo', keywords: 'verdura zucchina' },
  { emoji: '🌶️', name: 'peperoncino', keywords: 'verdura spezie piccante' },
  { emoji: '🫑', name: 'peperone', keywords: 'verdura' },
  { emoji: '🌽', name: 'mais', keywords: 'verdura pannocchia' },
  { emoji: '🥕', name: 'carota', keywords: 'verdura ortaggi' },
  { emoji: '🧄', name: 'aglio', keywords: 'verdura' },
  { emoji: '🧅', name: 'cipolla', keywords: 'verdura' },
  { emoji: '🥔', name: 'patata', keywords: 'verdura' },
  { emoji: '🍄', name: 'funghi', keywords: 'verdura' },
  { emoji: '🫘', name: 'fagioli', keywords: 'legumi' },
  { emoji: '🥜', name: 'arachidi', keywords: 'frutta secca noci' },
  { emoji: '🌰', name: 'castagna', keywords: 'frutta secca' },
  { emoji: '🌿', name: 'erbe aromatiche', keywords: 'basilico prezzemolo' },
  // Pane e dolci
  { emoji: '🍞', name: 'pane', keywords: 'forno pancarrè' },
  { emoji: '🥖', name: 'baguette', keywords: 'pane forno' },
  { emoji: '🥐', name: 'cornetto', keywords: 'brioche colazione forno' },
  { emoji: '🥨', name: 'brezel', keywords: 'pane salatini' },
  { emoji: '🥯', name: 'bagel', keywords: 'pane' },
  { emoji: '🥞', name: 'pancake', keywords: 'colazione dolci' },
  { emoji: '🧇', name: 'waffle', keywords: 'colazione dolci' },
  { emoji: '🍪', name: 'biscotti', keywords: 'dolci colazione' },
  { emoji: '🍩', name: 'ciambella', keywords: 'dolci' },
  { emoji: '🎂', name: 'torta', keywords: 'dolci compleanno' },
  { emoji: '🍰', name: 'fetta di torta', keywords: 'dolci' },
  { emoji: '🧁', name: 'dolcetto', keywords: 'dolci muffin' },
  { emoji: '🥧', name: 'crostata', keywords: 'dolci torta' },
  { emoji: '🍫', name: 'cioccolato', keywords: 'dolci' },
  { emoji: '🍬', name: 'caramelle', keywords: 'dolci' },
  // Carne e pesce
  { emoji: '🥩', name: 'carne', keywords: 'bistecca macelleria' },
  { emoji: '🍗', name: 'pollo', keywords: 'carne' },
  { emoji: '🍖', name: 'carne con osso', keywords: 'carne' },
  { emoji: '🥓', name: 'pancetta', keywords: 'salumi carne' },
  { emoji: '🌭', name: 'wurstel', keywords: 'salumi carne' },
  { emoji: '🍔', name: 'hamburger', keywords: 'carne' },
  { emoji: '🐟', name: 'pesce', keywords: 'pescheria' },
  { emoji: '🐠', name: 'pesce tropicale', keywords: 'pescheria' },
  { emoji: '🦐', name: 'gamberi', keywords: 'pesce' },
  { emoji: '🦑', name: 'calamari', keywords: 'pesce' },
  { emoji: '🐙', name: 'polpo', keywords: 'pesce' },
  { emoji: '🦀', name: 'granchio', keywords: 'pesce' },
  { emoji: '🦪', name: 'cozze', keywords: 'pesce ostriche' },
  { emoji: '🍣', name: 'sushi', keywords: 'pesce' },
  // Latticini e frigo
  { emoji: '🥛', name: 'latte', keywords: 'latticini' },
  { emoji: '🧀', name: 'formaggio', keywords: 'latticini formaggi' },
  { emoji: '🧈', name: 'burro', keywords: 'latticini' },
  { emoji: '🥚', name: 'uova', keywords: 'frigo' },
  { emoji: '🍦', name: 'gelato', keywords: 'surgelati dolci' },
  { emoji: '🧊', name: 'ghiaccio', keywords: 'surgelati freezer' },
  // Dispensa
  { emoji: '🍝', name: 'pasta', keywords: 'dispensa' },
  { emoji: '🍚', name: 'riso', keywords: 'dispensa' },
  { emoji: '🍕', name: 'pizza', keywords: 'surgelati' },
  { emoji: '🥫', name: 'scatolame', keywords: 'dispensa barattoli conserve' },
  { emoji: '🫙', name: 'barattolo', keywords: 'dispensa conserve' },
  { emoji: '🍯', name: 'miele', keywords: 'dispensa colazione marmellata' },
  { emoji: '🧂', name: 'sale', keywords: 'dispensa spezie' },
  { emoji: '🫒', name: 'olive', keywords: 'olio dispensa' },
  { emoji: '🥣', name: 'cereali', keywords: 'colazione dispensa' },
  { emoji: '🍿', name: 'popcorn', keywords: 'snack' },
  { emoji: '🥡', name: 'cibo pronto', keywords: 'gastronomia asporto' },
  { emoji: '🍲', name: 'zuppa', keywords: 'gastronomia minestra' },
  { emoji: '🥗', name: 'insalata pronta', keywords: 'gastronomia' },
  // Bevande
  { emoji: '💧', name: 'acqua', keywords: 'bevande' },
  { emoji: '🧃', name: 'succo', keywords: 'bevande' },
  { emoji: '🥤', name: 'bibita', keywords: 'bevande' },
  { emoji: '☕', name: 'caffè', keywords: 'bevande colazione' },
  { emoji: '🍵', name: 'tè', keywords: 'bevande tisane' },
  { emoji: '🍺', name: 'birra', keywords: 'bevande alcolici' },
  { emoji: '🍷', name: 'vino', keywords: 'bevande alcolici' },
  { emoji: '🥂', name: 'spumante', keywords: 'bevande alcolici' },
  // Casa, igiene e altro
  { emoji: '🧻', name: 'carta igienica', keywords: 'casa igiene' },
  { emoji: '🧼', name: 'sapone', keywords: 'igiene' },
  { emoji: '🧽', name: 'spugna', keywords: 'casa pulizia' },
  { emoji: '🧴', name: 'detergente', keywords: 'igiene shampoo crema' },
  { emoji: '🪥', name: 'spazzolino', keywords: 'igiene denti' },
  { emoji: '🧹', name: 'scopa', keywords: 'casa pulizia' },
  { emoji: '🧺', name: 'bucato', keywords: 'casa detersivo' },
  { emoji: '🪣', name: 'secchio', keywords: 'casa pulizia' },
  { emoji: '🗑️', name: 'sacchi spazzatura', keywords: 'casa rifiuti' },
  { emoji: '💡', name: 'lampadine', keywords: 'casa' },
  { emoji: '🔋', name: 'pile', keywords: 'casa batterie' },
  { emoji: '🕯️', name: 'candele', keywords: 'casa' },
  { emoji: '🩹', name: 'cerotti', keywords: 'farmacia' },
  { emoji: '💊', name: 'farmaci', keywords: 'farmacia medicine' },
  { emoji: '👶', name: 'bambini', keywords: 'neonato pannolini' },
  { emoji: '🐶', name: 'cane', keywords: 'animali' },
  { emoji: '🐱', name: 'gatto', keywords: 'animali' },
  { emoji: '🪴', name: 'piante', keywords: 'giardino' },
  { emoji: '🌸', name: 'fiori', keywords: 'giardino' },
  { emoji: '👕', name: 'vestiti', keywords: 'abbigliamento' },
  { emoji: '✏️', name: 'cancelleria', keywords: 'scuola ufficio' },
  { emoji: '🎁', name: 'regali', keywords: 'feste' },
  { emoji: '🛒', name: 'carrello', keywords: 'spesa varie' },
  { emoji: '📦', name: 'pacco', keywords: 'varie altro' },
]

const CALENDAR: readonly CatalogEmoji[] = [
  { emoji: '📅', name: 'calendario', keywords: 'appuntamento agenda data' },
  { emoji: '🗓️', name: 'agenda', keywords: 'calendario programma settimana' },
  { emoji: '🏠', name: 'casa', keywords: 'famiglia condiviso' },
  {
    emoji: '🔧',
    name: 'manutenzione',
    keywords: 'attrezzi riparazione chiave',
  },
  {
    emoji: '🛠️',
    name: 'lavori',
    keywords: 'attrezzi manutenzione riparazioni',
  },
  { emoji: '🧹', name: 'faccende', keywords: 'pulizie casa' },
  {
    emoji: '🚗',
    name: 'auto',
    keywords: 'macchina tagliando revisione bollo assicurazione',
  },
  { emoji: '🎂', name: 'compleanno', keywords: 'torta festa auguri' },
  { emoji: '🎉', name: 'festa', keywords: 'evento anniversario celebrazione' },
  { emoji: '❤️', name: 'coppia', keywords: 'anniversario amore cuore' },
  { emoji: '🦷', name: 'dentista', keywords: 'denti medico visita' },
  { emoji: '🏥', name: 'medico', keywords: 'ospedale visita salute esami' },
  { emoji: '🩺', name: 'visita medica', keywords: 'medico salute controllo' },
  {
    emoji: '💊',
    name: 'farmaci',
    keywords: 'medicine pastiglie terapia medico',
  },
  { emoji: '👶', name: 'bambini', keywords: 'figli neonato pediatra' },
  { emoji: '🐶', name: 'cane', keywords: 'animali veterinario' },
  { emoji: '🐱', name: 'gatto', keywords: 'animali veterinario' },
  { emoji: '✈️', name: 'viaggio', keywords: 'aereo volo vacanza' },
  { emoji: '🏖️', name: 'vacanze', keywords: 'mare ferie viaggio' },
  {
    emoji: '💡',
    name: 'luce',
    keywords: 'bollette energia elettricità utenze',
  },
  {
    emoji: '🔥',
    name: 'gas',
    keywords: 'bollette riscaldamento caldaia utenze',
  },
  {
    emoji: '🚿',
    name: 'doccia',
    keywords: 'acqua bagno idraulico bollette utenze',
  },
  {
    emoji: '🧾',
    name: 'scadenze',
    keywords: 'bollette ricevute tasse pagamenti',
  },
  {
    emoji: '💶',
    name: 'soldi',
    keywords: 'pagamenti spese tasse banca bollette',
  },
  { emoji: '💼', name: 'lavoro', keywords: 'ufficio riunione' },
  { emoji: '🎓', name: 'scuola', keywords: 'università studio esami corso' },
  {
    emoji: '⚽',
    name: 'sport',
    keywords: 'calcio palestra partita allenamento',
  },
  { emoji: '🎵', name: 'musica', keywords: 'concerto lezione' },
  { emoji: '📞', name: 'telefonata', keywords: 'chiamare telefono' },
  { emoji: '🌱', name: 'giardino', keywords: 'piante orto' },
  { emoji: '♻️', name: 'raccolta differenziata', keywords: 'rifiuti riciclo' },
  {
    emoji: '🗑️',
    name: 'rifiuti',
    keywords: 'spazzatura immondizia secchio raccolta',
  },
]

export type EmojiGroupId = 'food-home' | 'calendar'

export interface EmojiGroup {
  id: EmojiGroupId
  label: string
  entries: readonly CatalogEmoji[]
}

export const EMOJI_GROUPS: readonly EmojiGroup[] = [
  { id: 'food-home', label: 'Cibo e casa', entries: FOOD_HOME },
  { id: 'calendar', label: 'Calendari', entries: CALENDAR },
]

/**
 * All the emoji, the chosen group first. An emoji in more than one group
 * appears once, with the name of the first group and the words of all.
 */
export function emojiCatalog(first: EmojiGroupId): CatalogEmoji[] {
  const groups = [
    ...EMOJI_GROUPS.filter((group) => group.id === first),
    ...EMOJI_GROUPS.filter((group) => group.id !== first),
  ]
  const byEmoji = new Map<string, CatalogEmoji>()
  for (const group of groups) {
    for (const entry of group.entries) {
      const known = byEmoji.get(entry.emoji)
      if (!known) {
        byEmoji.set(entry.emoji, { ...entry })
        continue
      }
      const words = [known.keywords, entry.name, entry.keywords]
        .filter(Boolean)
        .join(' ')
      byEmoji.set(entry.emoji, { ...known, keywords: words })
    }
  }
  return [...byEmoji.values()]
}
