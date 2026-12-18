// The tag vocabulary. Each field is a group of chips in the editor.
// Users can add their own values; these are just the starting set.

export const FIELDS = [
  { key: 'type', label: 'Type', multi: false, values: [
    'Top', 'T-shirt', 'Shirt', 'Knitwear', 'Dress', 'Skirt', 'Trousers', 'Jeans',
    'Shorts', 'Jacket', 'Coat', 'Suit', 'Activewear', 'Shoes', 'Bag', 'Accessory',
  ] },
  // Brands start empty: the chips are the brands already used.
  { key: 'brand', label: 'Brand', multi: false, values: [] },
  { key: 'colour', label: 'Colour', multi: true, values: [
    'Black', 'White', 'Grey', 'Navy', 'Blue', 'Brown', 'Beige', 'Green',
    'Red', 'Pink', 'Yellow', 'Orange', 'Purple', 'Gold', 'Silver', 'Multi',
  ] },
  { key: 'occasion', label: 'Occasion', multi: true, values: [
    'Everyday', 'Work', 'Formal', 'Party', 'Wedding', 'Sport', 'Lounge', 'Travel',
  ] },
  { key: 'season', label: 'Season', multi: true, values: [
    'Spring', 'Summer', 'Autumn', 'Winter',
  ] },
  // Where the piece is right now. Wishlist pieces aren't owned yet,
  // so they are left out of stats.
  { key: 'status', label: 'Status', multi: false, values: [
    'Laundry', 'Repair', 'Donate', 'Wishlist',
  ] },
];

// Type lists for whose wardrobe this is. Chosen in Settings.
export const TYPE_PRESETS = {
  women: [
    'Top', 'T-shirt', 'Shirt', 'Blouse', 'Knitwear', 'Dress', 'Skirt', 'Trousers', 'Jeans', 'Shorts',
    'Jacket', 'Coat', 'Kurta', 'Saree', 'Activewear', 'Shoes', 'Heels', 'Bag', 'Jewellery', 'Accessory',
  ],
  men: [
    'T-shirt', 'Shirt', 'Polo', 'Knitwear', 'Trousers', 'Jeans', 'Shorts', 'Jacket', 'Coat', 'Suit',
    'Kurta', 'Activewear', 'Shoes', 'Bag', 'Watch', 'Accessory',
  ],
};
TYPE_PRESETS.everyone = [...new Set([...TYPE_PRESETS.women, ...TYPE_PRESETS.men])];

// Season lists for the climate. Chosen in Settings.
export const SEASON_PRESETS = {
  four: ['Spring', 'Summer', 'Autumn', 'Winter'],
  tropical: ['Summer', 'Monsoon', 'Winter'],
};

// Swatches used for placeholder cards and colour chips.
export const SWATCH = {
  Black: '#22201e', White: '#f4f1ea', Grey: '#9a968f', Navy: '#26314a',
  Blue: '#4d6fa3', Brown: '#6e4b32', Beige: '#d6c6a8', Green: '#566b4a',
  Red: '#9c3b32', Pink: '#d9a3a6', Yellow: '#d8b84a', Orange: '#c9733a',
  Purple: '#6b4f7a', Gold: '#b8995a', Silver: '#bfc1c2',
  // Shades people often add themselves.
  Maroon: '#6a2430', Burgundy: '#6a2430', Cream: '#efe6d2', Ivory: '#f2ecdc', Olive: '#6b6a3a', Khaki: '#b5a77a',
  Teal: '#2f6b6b', Mustard: '#c9a13a', Lavender: '#b7a6cc', Peach: '#e8b49a', Tan: '#b98b5e', Camel: '#c19a6b',
  Rust: '#a5512d', Coral: '#e07b67', Mint: '#a8d1bc', Wine: '#5a1e2c', Magenta: '#a43a78', Turquoise: '#3aa6a0',
};
