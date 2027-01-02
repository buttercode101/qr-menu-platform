// Paste-a-menu parser: turns plain text (copied from a doc, website or notes app)
// into structured categories + dishes. Heuristics are deliberately conservative:
// if a line can't be a dish, it's treated as a description or a category heading.

export interface ParsedItem {
  name: string;
  description?: string;
  price: number;
  dietary_tags?: string[];
}

export interface ParsedCategory {
  name: string;
  items: ParsedItem[];
}

export interface ParsedMenu {
  categories: ParsedCategory[];
  itemCount: number;
}

const CURRENCY = '(?:US\\$|CA\\$|AU\\$|NZ\\$|R\\$|A\\$|S\\$|Rs\\.?|Rp|RM|kr|zł|\\$|€|£|₹|¥|₺|₦|₨|৳|฿|₩|₫|AED|SAR|QAR|USD|EUR|GBP|INR|PKR|BDT|JPY|CNY|TRY|NGN|ZAR)';
const NUMBER = '(?:\\d{1,3}(?:[.,]\\d{3})+(?:[.,]\\d{1,2})?|\\d{1,5}(?:[.,]\\d{1,2})?)';
const PRICE_AT_END = new RegExp(
  `^(.*?)(?:\\s*(?:\\.{2,}|-{2,}|_{2,}|\\|+|\\t+|\\s{2,}|\\s[-–—]\\s)\\s*|\\s+)(${CURRENCY}?\\s*${NUMBER}\\s*${CURRENCY}?)\\.?\\s*$`
);
const PRICE_ONLY = new RegExp(`^(${CURRENCY}?\\s*${NUMBER}\\s*${CURRENCY}?)$`);

const DIETARY_MAP: Record<string, string> = {
  v: 'vegetarian',
  veg: 'vegetarian',
  vegetarian: 'vegetarian',
  vg: 'vegan',
  ve: 'vegan',
  vegan: 'vegan',
  gf: 'gluten-free',
  'gluten-free': 'gluten-free',
  'gluten free': 'gluten-free',
  df: 'dairy-free',
  'dairy-free': 'dairy-free',
  spicy: 'spicy',
  'nut-free': 'nut-free',
};

function cleanPrice(raw: string): number | null {
  let numeric = raw
    .replace(new RegExp(CURRENCY, 'gi'), '')
    .replace(/[A-Za-z]+\.?/g, '')
    .replace(/\s/g, '')
    .replace(/[^\d.,-]/g, '');
  if (!numeric) return null;

  if (numeric.includes(',') && numeric.includes('.')) {
    // Whichever separator comes last is the decimal separator.
    if (numeric.lastIndexOf(',') > numeric.lastIndexOf('.')) {
      numeric = numeric.replace(/\./g, '').replace(',', '.');
    } else {
      numeric = numeric.replace(/,/g, '');
    }
  } else if (numeric.includes(',')) {
    const parts = numeric.split(',');
    if (parts.length > 2) numeric = parts.join('');
    else if (parts[1]?.length === 3 && parts[0].length <= 3) numeric = parts.join(''); // 1,250 = thousands
    else numeric = numeric.replace(',', '.'); // 12,50 = decimal
  } else if ((numeric.match(/\./g) || []).length > 1) {
    numeric = numeric.replace(/\./g, ''); // 1.250.000 = thousands
  }

  const value = Number(numeric);
  if (!Number.isFinite(value) || value < 0 || value > 100000) return null;
  return Math.round(value * 100) / 100;
}

function looksLikeHeading(line: string): boolean {
  const t = line.trim();
  if (!t) return false;
  if (/^#{1,4}\s+/.test(t)) return true;
  if (/^\*\*[^*]+\*\*:?$/.test(t)) return true;
  if (/:$/.test(t) && t.length <= 48) return true;
  const letters = t.replace(/[^A-Za-zÀ-ÿ]/g, '');
  if (letters.length >= 2 && letters.length <= 32 && letters === letters.toUpperCase() && !/\d/.test(t) && t.split(/\s+/).length <= 5) {
    return true;
  }
  return false;
}

function stripHeading(line: string): string {
  return line
    .trim()
    .replace(/^#{1,4}\s+/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/:$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTags(name: string): { name: string; tags: string[] } {
  const tags: string[] = [];
  const cleaned = name
    .replace(/\(([^)]{1,24})\)/g, (match, inner) => {
      const key = String(inner).trim().toLowerCase();
      if (DIETARY_MAP[key]) {
        tags.push(DIETARY_MAP[key]);
        return '';
      }
      return match;
    })
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { name: cleaned || name, tags: Array.from(new Set(tags)) };
}

function parseDishLine(line: string): ParsedItem | null {
  const t = line.trim().replace(/^[-•*·]\s+/, '');
  const match = t.match(PRICE_AT_END);
  if (!match) return null;
  const rawName = match[1].trim();
  const rawPrice = match[2].trim();
  if (!rawName) return null;

  // Avoid treating e.g. "Table 12", "2 persons" or a description ending in a
  // number as a dish: require either a currency symbol, a decimal price, or a
  // short non-sentence name with a small integer price.
  const hasCurrency = new RegExp(CURRENCY, 'i').test(rawPrice);
  const strippedPrice = rawPrice.replace(new RegExp(CURRENCY, 'gi'), '').trim();
  const hasDecimal = /\d[.,]\d{1,2}$/.test(strippedPrice);
  const words = rawName.split(/\s+/).filter(Boolean);
  if (!hasCurrency && !hasDecimal) {
    if (words.length < 2 || words.length > 8 || rawName.length > 60) return null;
    if (/[.!?]$/.test(rawName)) return null;
    if (Number(strippedPrice.replace(/[^\d]/g, '')) > 999) return null;
  }

  const price = cleanPrice(rawPrice);
  if (price === null) return null;

  const { name, tags } = extractTags(rawName);
  if (!name || name.length > 120) return null;
  return { name, price, ...(tags.length ? { dietary_tags: tags } : {}) };
}

export function parseMenuText(input: string): ParsedMenu {
  const lines = input
    .replace(/\r/g, '')
    .split('\n')
    .map(l => l.replace(/\t+/g, '\t').trimEnd());
  const categories: ParsedCategory[] = [];
  let current: ParsedCategory | null = null;
  let currentItem: ParsedItem | null = null;

  const ensureCategory = (name = 'Menu') => {
    if (!current) {
      current = { name, items: [] };
      categories.push(current);
    }
    return current;
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line) {
      currentItem = null;
      continue;
    }
    if (/^[-=_*~]{3,}$/.test(line)) {
      currentItem = null;
      continue;
    }

    // Handle "Dish .... 12.50" and "Dish 12.50" styles
    const dish = parseDishLine(line);
    if (dish) {
      ensureCategory().items.push(dish);
      currentItem = dish;
      continue;
    }

    // Price on its own line after a dish name ("Truffle Burger\n12.50")
    if (PRICE_ONLY.test(line) && currentItem === null && i > 0) {
      // previous non-empty line may be a dish name without price — handled below barely;
      // skip to avoid mis-attributing random numbers.
    }

    if (looksLikeHeading(line)) {
      const name = stripHeading(line);
      if (name) {
        // Reuse the category if it was auto-created empty ("Menu")
        if (current && current.name === 'Menu' && current.items.length === 0) {
          current.name = name;
        } else {
          current = { name, items: [] };
          categories.push(current);
        }
        currentItem = null;
        continue;
      }
    }

    // Lookahead heading: "Starters" on its own line followed by a priced dish
    if (line.length <= 34 && !/[.!?]$/.test(line) && line.split(/\s+/).length <= 5) {
      let j = i + 1;
      while (j < lines.length && !lines[j].trim()) j++;
      const next = j < lines.length ? lines[j] : '';
      if (next) {
        const nextDish = parseDishLine(next);
        const nextIsHeading = looksLikeHeading(next);
        if ((nextDish || nextIsHeading) && !nextIsHeading) {
          // Only treat as a heading if it doesn't look like a lowercase description
          const startsUpper = /^[A-ZÀ-Ý0-9]/.test(line);
          if (startsUpper) {
            if (current && current.name === 'Menu' && current.items.length === 0) current.name = line;
            else {
              current = { name: line, items: [] };
              categories.push(current);
            }
            currentItem = null;
            continue;
          }
        }
      }
    }

    // Otherwise: description for the previous dish
    if (currentItem && !currentItem.description && line.length >= 3) {
      currentItem.description = line;
      continue;
    }
    if (!currentItem && current && current.items.length === 0) {
      // Free text under an empty category heading — ignore gracefully
      continue;
    }
    // New item name without a price? Could be a dish name whose price is on the next line.
    // Keep it as a pending name only if the next non-empty line is a bare price.
    if (line.length <= 80 && !/[.!?]$/.test(line)) {
      let j = i + 1;
      while (j < lines.length && !lines[j].trim()) j++;
      const next = j < lines.length ? lines[j].trim() : '';
      if (PRICE_ONLY.test(next)) {
        const price = cleanPrice(next);
        if (price !== null) {
          const { name, tags } = extractTags(line.replace(/^[-•*·]\s+/, ''));
          const item: ParsedItem = { name, price, ...(tags.length ? { dietary_tags: tags } : {}) };
          ensureCategory().items.push(item);
          currentItem = item;
          i = j; // consume the price line
          continue;
        }
      }
    }
  }

  const cleaned = categories
    .map(c => ({ ...c, items: c.items.filter(it => it.name && it.price >= 0) }))
    .filter(c => c.items.length > 0);
  const itemCount = cleaned.reduce((sum, c) => sum + c.items.length, 0);
  return { categories: cleaned, itemCount };
}

export const SAMPLE_MENU_TEXT = `Starters
Crispy Calamari 11.50
Golden squid, lemon aioli, sea salt.
Roasted Tomato Soup (V) 8.00
Basil oil, sourdough croutons.
Burrata & Heirloom Tomato (V, GF) 14.00
Pesto, aged balsamic, toasted pine nuts.

Mains
Truffle Smash Burger 17.50
Double patty, aged cheddar, truffle aioli, brioche bun.
Miso Glazed Salmon (GF) 26.00
Charred broccolini, sesame, ginger glaze.
Wild Mushroom Risotto (V, GF) 19.00
Porcini, parmesan, truffle oil.
Buttermilk Fried Chicken 18.00
Slaw, pickles, hot honey.

Desserts
Dark Chocolate Torte (V, GF) 9.50
Salted caramel, cocoa nib.
Lemon Posset (V, GF) 8.50
Shortbread crumble, raspberries.

Drinks
House Lemonade 4.50
Rosemary syrup, sparkling water.
Cold Brew 5.00
Single origin, slow steeped.`;
