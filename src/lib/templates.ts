// Curated menu designs and starter menus.
// Design tokens here mirror the CSS theme overrides in globals.css (.menu-template[data-template="…"]).
// Starter menus are safe, editable demo content that owners can apply in one click.

export type TemplateId = 'glass' | 'bistro' | 'midnight' | 'riviera' | 'sakura' | 'mono';

export interface MenuTemplate {
  id: TemplateId;
  name: string;
  tagline: string;
  description: string;
  swatches: [string, string, string, string];
  bg: string;
  ink: string;
  accent: string;
  accentInk: string;
  hero: [string, string];
  card: string;
}

export const DEFAULT_TEMPLATE: TemplateId = 'glass';

export const MENU_TEMPLATES: MenuTemplate[] = [
  {
    id: 'glass',
    name: 'Liquid Glass',
    tagline: 'Lime × violet on warm paper',
    description: 'Our signature look — frosted cards, dark hero, electric lime accents.',
    swatches: ['#f3f1ea', '#0b0b0c', '#c9f24d', '#6c5cff'],
    bg: '#f3f1ea',
    ink: '#0b0b0c',
    accent: '#c9f24d',
    accentInk: '#0b0b0c',
    hero: ['#26262c', '#0b0b0c'],
    card: 'rgba(255,255,255,0.78)',
  },
  {
    id: 'bistro',
    name: 'Bistro Paper',
    tagline: 'Terracotta × cream, candlelit',
    description: 'Warm paper textures, editorial serif accents and a toasted-amber glow.',
    swatches: ['#f6efe1', '#2b1d10', '#e9a23b', '#9b3d1e'],
    bg: '#f6efe1',
    ink: '#2b1d10',
    accent: '#f0b24b',
    accentInk: '#2b1d10',
    hero: ['#3a2414', '#1c1008'],
    card: 'rgba(255,250,240,0.82)',
  },
  {
    id: 'midnight',
    name: 'Midnight Supper',
    tagline: 'Ink black × acid lime, after dark',
    description: 'A moody dark menu for cocktail bars, izakayas and late-night kitchens.',
    swatches: ['#0c0d12', '#f4f1e8', '#d8ff5f', '#6b7cff'],
    bg: '#0c0d12',
    ink: '#f4f1e8',
    accent: '#d8ff5f',
    accentInk: '#101207',
    hero: ['#242838', '#05060a'],
    card: 'rgba(255,255,255,0.065)',
  },
  {
    id: 'riviera',
    name: 'Riviera',
    tagline: 'Sea glass × coral, sunlit',
    description: 'Coastal blues and coral pops for seafood, beach clubs and brunch spots.',
    swatches: ['#eef6f4', '#0b2b32', '#ff7a59', '#0f7f8c'],
    bg: '#eef6f4',
    ink: '#0b2b32',
    accent: '#ffb199',
    accentInk: '#2a0d06',
    hero: ['#0f7f8c', '#0a3844'],
    card: 'rgba(255,255,255,0.82)',
  },
  {
    id: 'sakura',
    name: 'Sakura',
    tagline: 'Blush × plum, quiet luxury',
    description: 'Soft blossom pinks and deep plum for patisseries, tea houses and fine dining.',
    swatches: ['#fbf3f4', '#2a1520', '#ff9db4', '#7a2747'],
    bg: '#fbf3f4',
    ink: '#2a1520',
    accent: '#ff9db4',
    accentInk: '#2a1520',
    hero: ['#7a2747', '#3c1626'],
    card: 'rgba(255,255,255,0.8)',
  },
  {
    id: 'mono',
    name: 'Gallery Mono',
    tagline: 'Letterpress black on bone',
    description: 'Stark, architectural and timeless. Lets the food do all the talking.',
    swatches: ['#f3f3f0', '#111111', '#111111', '#8a8a84'],
    bg: '#f3f3f0',
    ink: '#111111',
    accent: '#111111',
    accentInk: '#fafaf7',
    hero: ['#2c2c2c', '#0c0c0c'],
    card: 'rgba(255,255,255,0.84)',
  },
];

export function isTemplateId(value: unknown): value is TemplateId {
  return typeof value === 'string' && MENU_TEMPLATES.some(t => t.id === value);
}

export function getTemplate(id: string | null | undefined): MenuTemplate {
  return MENU_TEMPLATES.find(t => t.id === id) || MENU_TEMPLATES[0];
}

// ── Built-in dish photo library ───────────────────────────────────────────────
// Local, bundled stock photography so menus look complete even before an owner uploads their own.
export interface DishPhoto {
  id: string;
  label: string;
  url: string;
  keywords: string[];
}

export const DISH_PHOTOS: DishPhoto[] = [
  { id: 'burger', label: 'Smash burger', url: '/dishes/burger.jpg', keywords: ['burger', 'beef', 'sandwich', 'lunch'] },
  { id: 'pizza', label: 'Wood-fired pizza', url: '/dishes/pizza.jpg', keywords: ['pizza', 'margherita', 'italian'] },
  { id: 'pasta', label: 'Fresh pasta', url: '/dishes/pasta.jpg', keywords: ['pasta', 'noodle', 'italian'] },
  { id: 'salmon', label: 'Glazed salmon', url: '/dishes/salmon.jpg', keywords: ['salmon', 'fish', 'seafood', 'main'] },
  { id: 'broccolini', label: 'Garden plate', url: '/dishes/broccolini.jpg', keywords: ['salad', 'vegetables', 'vegan', 'greens'] },
  { id: 'sushi', label: 'Sushi platter', url: '/dishes/sushi.jpg', keywords: ['sushi', 'japanese', 'seafood', 'roll'] },
  { id: 'cake', label: 'Chocolate dessert', url: '/dishes/cake.jpg', keywords: ['cake', 'dessert', 'chocolate', 'sweet'] },
  { id: 'spritz', label: 'Cocktail', url: '/dishes/spritz.jpg', keywords: ['cocktail', 'drink', 'bar', 'spritz'] },
];

// ── Starter menus ─────────────────────────────────────────────────────────────
export interface StarterItem {
  name: string;
  description: string;
  price: number;
  allergens?: string[];
  dietary_tags?: string[];
  photo_url?: string;
  is_featured?: boolean;
}

export interface StarterMenu {
  id: string;
  name: string;
  cuisine: string;
  description: string;
  cover: string;
  categories: { name: string; items: StarterItem[] }[];
}

export const STARTER_MENUS: StarterMenu[] = [
  {
    id: 'neighborhood-cafe',
    name: 'Neighborhood Café',
    cuisine: 'Brunch & coffee',
    description: 'All-day breakfast plates, pastries and coffee-shop classics.',
    cover: '/dishes/broccolini.jpg',
    categories: [
      {
        name: 'All-Day Brunch',
        items: [
          { name: 'Truffle Smash Burger', description: 'Double patty, aged cheddar, truffle aioli, brioche bun.', price: 17.5, allergens: ['gluten', 'dairy', 'eggs'], photo_url: '/dishes/burger.jpg', is_featured: true },
          { name: 'Garden Grain Bowl', description: 'Charred greens, avocado, pickled onion, lemon tahini.', price: 14.5, dietary_tags: ['vegan', 'gluten-free'], photo_url: '/dishes/broccolini.jpg' },
          { name: 'Miso Glazed Salmon', description: 'Charred greens, sesame, ginger broth.', price: 24, allergens: ['soy'], photo_url: '/dishes/salmon.jpg' },
        ],
      },
      {
        name: 'Bakery & Sweets',
        items: [
          { name: 'Olive Oil Cake', description: 'Citrus mascarpone, candied pistachio.', price: 9.5, allergens: ['gluten', 'dairy', 'nuts', 'eggs'], photo_url: '/dishes/cake.jpg', is_featured: true },
          { name: 'Butter Croissant', description: 'Laminated in-house, served warm with jam.', price: 4.5, allergens: ['gluten', 'dairy'] },
        ],
      },
      {
        name: 'Coffee & Cold Drinks',
        items: [
          { name: 'Single-Origin Flat White', description: 'Double ristretto, silky steamed milk.', price: 5, allergens: ['dairy'] },
          { name: 'Yuzu Spritz', description: 'Yuzu, prosecco, soda, thyme.', price: 11, dietary_tags: ['vegan'], photo_url: '/dishes/spritz.jpg' },
        ],
      },
    ],
  },
  {
    id: 'wood-fired-pizzeria',
    name: 'Wood-Fired Pizzeria',
    cuisine: 'Italian & pizza',
    description: 'Blistered sourdough crusts, antipasti and natural wine.',
    cover: '/dishes/pizza.jpg',
    categories: [
      {
        name: 'Antipasti',
        items: [
          { name: 'Whipped Feta & Honey', description: 'Cracked pepper, thyme, warm pita.', price: 12, allergens: ['dairy', 'gluten'] },
          { name: 'Charred Broccolini', description: 'Calabrian chili, preserved lemon, toasted almond, pecorino.', price: 11, allergens: ['dairy', 'nuts'], dietary_tags: ['vegetarian'] },
        ],
      },
      {
        name: 'Wood-Fired Pizza',
        items: [
          { name: 'Margherita', description: 'San Marzano tomato, fior di latte, basil.', price: 16, allergens: ['gluten', 'dairy'], dietary_tags: ['vegetarian'], photo_url: '/dishes/pizza.jpg', is_featured: true },
          { name: 'Truffle Mushroom', description: 'Wild mushrooms, taleggio, thyme, truffle oil.', price: 19, allergens: ['gluten', 'dairy'], dietary_tags: ['vegetarian'] },
        ],
      },
      {
        name: 'Pasta & Dolci',
        items: [
          { name: 'Truffle Tagliatelle', description: 'House egg pasta, parmesan, black truffle.', price: 23, allergens: ['gluten', 'dairy', 'eggs'], photo_url: '/dishes/pasta.jpg' },
          { name: 'Chocolate Pot', description: 'Sea salt, olive oil, sourdough crisp.', price: 9, allergens: ['dairy', 'gluten'], photo_url: '/dishes/cake.jpg' },
        ],
      },
    ],
  },
  {
    id: 'modern-bistro',
    name: 'Modern Bistro',
    cuisine: 'Seasonal plates',
    description: 'Small plates, wood-fired mains and desserts worth saving room for.',
    cover: '/dishes/salmon.jpg',
    categories: [
      {
        name: 'Small Plates',
        items: [
          { name: 'Crispy Squid', description: 'Saffron aioli, pickled chili, lemon.', price: 15, allergens: ['shellfish', 'gluten', 'eggs'], photo_url: '/dishes/broccolini.jpg' },
          { name: 'Wood-Fired Salmon', description: 'Charred greens, sesame, ginger broth.', price: 26, allergens: ['soy'], photo_url: '/dishes/salmon.jpg', is_featured: true },
          { name: 'Hearth Lamb Chops', description: 'Smoked eggplant, mint salsa verde, pomegranate.', price: 32, dietary_tags: ['gluten-free'] },
        ],
      },
      {
        name: 'Sides',
        items: [
          { name: 'Charred Broccolini', description: 'Calabrian chili, preserved lemon, almond, pecorino.', price: 10, allergens: ['dairy', 'nuts'], dietary_tags: ['vegetarian'] },
          { name: 'Truffle Fries', description: 'Parmesan, chives, black truffle aioli.', price: 9, allergens: ['dairy', 'eggs'], dietary_tags: ['vegetarian'] },
        ],
      },
      {
        name: 'Dessert & Wine',
        items: [
          { name: 'Chocolate Cake', description: 'Dark chocolate, sea salt, olive oil.', price: 11, allergens: ['dairy', 'gluten', 'eggs'], photo_url: '/dishes/cake.jpg', is_featured: true },
          { name: 'Yuzu Spritz', description: 'Yuzu, prosecco, soda, thyme.', price: 12, photo_url: '/dishes/spritz.jpg' },
        ],
      },
    ],
  },
  {
    id: 'sushi-izakaya',
    name: 'Sushi & Izakaya',
    cuisine: 'Japanese',
    description: 'Sushi platters, comforting bowls and highballs.',
    cover: '/dishes/sushi.jpg',
    categories: [
      {
        name: 'Sushi & Rolls',
        items: [
          { name: 'Salmon Nigiri (2 pc)', description: 'Faroe salmon, brushed soy, wasabi.', price: 8, allergens: ['soy', 'fish'], photo_url: '/dishes/sushi.jpg', is_featured: true },
          { name: 'Dragon Roll', description: 'Prawn tempura, avocado, unagi glaze, sesame.', price: 16, allergens: ['shellfish', 'soy', 'gluten'] },
          { name: 'Chef’s Sashimi Platter', description: 'Twelve pieces, daily catch, shiso, fresh wasabi.', price: 34, allergens: ['fish', 'soy'] },
        ],
      },
      {
        name: 'Hot Plates',
        items: [
          { name: 'Miso Glazed Salmon', description: 'Charred greens, sesame, ginger broth.', price: 24, allergens: ['soy'], photo_url: '/dishes/salmon.jpg' },
          { name: 'Truffle Mushroom Udon', description: 'Hand-pulled udon, shiitake broth, scallion.', price: 17, allergens: ['gluten', 'soy'], dietary_tags: ['vegetarian'], photo_url: '/dishes/pasta.jpg' },
          { name: 'Garden Tempura', description: 'Seasonal vegetables, tentsuyu dip.', price: 12, allergens: ['gluten'], dietary_tags: ['vegetarian'], photo_url: '/dishes/broccolini.jpg' },
        ],
      },
      {
        name: 'Drinks',
        items: [
          { name: 'Yuzu Highball', description: 'Japanese whisky, yuzu soda, thyme.', price: 13, photo_url: '/dishes/spritz.jpg' },
          { name: 'Matcha Cheesecake', description: 'Uji matcha, mascarpone, sesame crumb.', price: 10, allergens: ['dairy', 'gluten', 'eggs'], photo_url: '/dishes/cake.jpg' },
        ],
      },
    ],
  },
];
