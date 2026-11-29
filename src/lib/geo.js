// Location lookup for "Find services" (Story F26SHS-STY-5).
// Addresses the story comment: "What if the provided address is incorrect? Any verification?"
// Every query is verified against a built-in Bay Area gazetteer before searching:
//   1. empty input            -> inline error, nothing searched
//   2. shelter/service name   -> matched directly (think-aloud: "search by shelter name")
//   3. 5-digit ZIP            -> must be a known Bay Area ZIP, otherwise "We don't recognize ZIP …"
//   4. malformed ZIP (e.g. 9460) -> "ZIP codes have 5 digits"
//   5. city, or an address that contains a known city/ZIP -> resolved to that place
//   6. anything else          -> "We couldn't find …" with suggested places (no results shown)
// No account and no GPS are required; GPS is an optional shortcut.

export const PLACES = [
  { city: 'Oakland', zips: ['94601', '94602', '94603', '94605', '94606', '94607', '94608', '94609', '94610', '94611', '94612', '94619', '94621'], lat: 37.8044, lng: -122.2712 },
  { city: 'Berkeley', zips: ['94702', '94703', '94704', '94705', '94709', '94710'], lat: 37.8715, lng: -122.273 },
  { city: 'Emeryville', zips: ['94608'], lat: 37.8313, lng: -122.2852 },
  { city: 'Alameda', zips: ['94501', '94502'], lat: 37.7652, lng: -122.2416 },
  { city: 'San Leandro', zips: ['94577', '94578', '94579'], lat: 37.7249, lng: -122.1561 },
  { city: 'Hayward', zips: ['94541', '94542', '94544', '94545'], lat: 37.6688, lng: -122.0808 },
  { city: 'Fremont', zips: ['94536', '94538', '94539', '94555'], lat: 37.5485, lng: -121.9886 },
  { city: 'Richmond', zips: ['94801', '94804', '94805'], lat: 37.9358, lng: -122.3478 },
  { city: 'San Francisco', zips: ['94102', '94103', '94107', '94109', '94110', '94112', '94124'], lat: 37.7749, lng: -122.4194 },
  { city: 'Daly City', zips: ['94014', '94015'], lat: 37.6879, lng: -122.4702 },
  { city: 'San Mateo', zips: ['94401', '94402', '94403'], lat: 37.563, lng: -122.3255 },
  { city: 'Palo Alto', zips: ['94301', '94303', '94306'], lat: 37.4419, lng: -122.143 },
  { city: 'Mountain View', zips: ['94040', '94041', '94043'], lat: 37.3861, lng: -122.0839 },
  { city: 'Sunnyvale', zips: ['94085', '94086', '94087', '94089'], lat: 37.3688, lng: -122.0363 },
  { city: 'Santa Clara', zips: ['95050', '95051', '95054'], lat: 37.3541, lng: -121.9552 },
  { city: 'San Jose', zips: ['95110', '95112', '95113', '95116', '95122', '95125', '95126'], lat: 37.3382, lng: -121.8863 },
];

const norm = (s) => (s || '').toLowerCase().replace(/[.,#]/g, ' ').replace(/\s+/g, ' ').trim();

export function milesBetween(a, b) {
  const R = 3958.8, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function placeForZip(zip) {
  return PLACES.find((p) => p.zips.includes(zip));
}

function placeForCity(text) {
  const t = norm(text);
  // Prefer the longest city name contained in the text ("san jose" over "san").
  return [...PLACES].sort((a, b) => b.city.length - a.city.length)
    .find((p) => new RegExp(`(^|\\s)${norm(p.city)}(\\s|$)`).test(t));
}

export function suggestPlaces(text) {
  const t = norm(text).slice(0, 3);
  const hits = PLACES.filter((p) => t && norm(p.city).startsWith(t)).map((p) => p.city);
  return (hits.length ? hits : ['Oakland', 'San Francisco', 'San Jose']).slice(0, 3);
}

/**
 * Verify a free-text location. `named` is a list of {id, name, street} records that can be matched by name/street.
 * Returns { ok:true, kind, center, label, matchIds? } or { ok:false, error, suggestions }.
 */
export function resolveLocation(query, named = []) {
  const raw = (query || '').trim();
  if (!raw) return { ok: false, error: 'Enter a city, ZIP code, shelter name, or address.' };
  if (raw.length < 2) return { ok: false, error: 'Enter at least 2 letters or a 5-digit ZIP code.' };
  const t = norm(raw);

  // An exact city name always means "near this city" (so "Oakland" isn't read as "West Oakland …").
  const exactCity = PLACES.find((p) => norm(p.city) === t || `${norm(p.city)} ca` === t);
  if (exactCity) return { ok: true, kind: 'city', center: exactCity, label: exactCity.city };

  // Name or street match (e.g. "Harbor House", "240 Harbor Way") — not for bare numbers like ZIPs
  const nameHits = /^\d+$/.test(t) ? [] : named.filter((n) => norm(n.name).includes(t) || (t.length >= 4 && norm(n.street).includes(t)));
  if (nameHits.length) {
    const first = nameHits[0];
    return { ok: true, kind: 'name', center: { lat: first.lat, lng: first.lng }, label: `“${raw}”`, matchIds: nameHits.map((n) => n.id) };
  }

  const zipMatch = raw.match(/\b(\d{5})(?:-\d{4})?\b/);
  if (zipMatch) {
    const place = placeForZip(zipMatch[1]);
    if (place) return { ok: true, kind: 'zip', center: place, label: `${place.city} ${zipMatch[1]}`, zip: zipMatch[1] };
    if (/^\s*\d{5}\s*$/.test(raw)) {
      return { ok: false, error: `We don't recognize ZIP ${zipMatch[1]} in the Bay Area. Check the number, or try a city name.`, suggestions: ['94607', '94103', '95110'] };
    }
  } else if (/^\s*\d{1,4}\s*$/.test(raw) || /^\s*\d{6,}\s*$/.test(raw)) {
    return { ok: false, error: 'ZIP codes have 5 digits, like 94607.', suggestions: ['94607', '94103', '95110'] };
  }

  const city = placeForCity(raw);
  if (city) {
    const isAddress = /\d/.test(raw) && norm(raw) !== norm(city.city);
    return { ok: true, kind: isAddress ? 'address' : 'city', center: city, label: isAddress ? raw : city.city };
  }

  return {
    ok: false,
    error: `We couldn't find “${raw}”. Check the spelling, or add a city or ZIP code (for example “240 Harbor Way, Oakland”).`,
    suggestions: suggestPlaces(raw),
  };
}

export function nearestPlace(lat, lng) {
  return PLACES.map((p) => ({ p, d: milesBetween({ lat, lng }, p) })).sort((a, b) => a.d - b.d)[0].p;
}

export const fullAddress = (s) => `${s.street}, ${s.city}, CA ${s.zip}`;
export const directionsUrl = (address) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
export const telUrl = (phone) => `tel:+1${(phone || '').replace(/\D/g, '')}`;
