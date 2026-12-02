// Bundled artwork also covers activities already stored in localStorage or the API.
export const EVENT_ART = {
  Meals: { file: 'meals.svg', alt: 'Community meals illustration with a bowl of fresh food' },
  Laundry: { file: 'laundry.svg', alt: 'Community laundry illustration with a washing machine and folded towels' },
  Showers: { file: 'showers.svg', alt: 'Community showers illustration with a mobile shower van' },
  Clothing: { file: 'clothing.svg', alt: 'Community clothing illustration with clothes on a rack' },
  Benefits: { file: 'benefits.svg', alt: 'Benefits support illustration with application forms' },
};

export function parseImageUrls(value = '') {
  return typeof value === 'string' ? value.split(/\r?\n/).map((url) => url.trim()).filter(Boolean) : [];
}

export function isImageUrl(value) {
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}

export function defaultEventImage(type) {
  const art = EVENT_ART[type] || EVENT_ART.Benefits;
  return { src: `${import.meta.env.BASE_URL}images/events/${art.file}`, alt: art.alt, illustration: true };
}

export function eventImages(event) {
  const urls = Array.isArray(event.images) ? event.images.filter(isImageUrl).slice(0, 5) : [];
  return urls.length ? urls.map((src, i) => ({ src, alt: `${event.title} — event image ${i + 1}` })) : [defaultEventImage(event.type)];
}
