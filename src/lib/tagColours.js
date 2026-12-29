/**
 * Colours for product tags. The admin picks one per tag and customers see the tag in it,
 * so the values are data (stored with the tag), not design tokens. Text on a tag is dark or
 * white, whichever reads better, so every colour stays legible in both themes.
 */
export const TAG_COLOURS = [
  { value: '#ffce20', label: 'Yellow' },
  { value: '#c2570c', label: 'Orange' },
  { value: '#a42b2b', label: 'Red' },
  { value: '#a21c6b', label: 'Pink' },
  { value: '#6d3fc0', label: 'Purple' },
  { value: '#375fc1', label: 'Blue' },
  { value: '#0f766e', label: 'Teal' },
  { value: '#10704b', label: 'Green' },
  { value: '#5d605a', label: 'Grey' },
];

/** What a colour must look like to be saved. */
export const TAG_COLOUR_PATTERN = /^#[0-9a-f]{6}$/i;

const DARK = '#191a18';
const WHITE = '#ffffff';

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Dark or white text, by contrast with the tag's colour. */
export function textOnTag(hex) {
  const l = luminance(hex);
  return (l + 0.05) / (luminance(DARK) + 0.05) >= 1.05 / (l + 0.05) ? DARK : WHITE;
}
