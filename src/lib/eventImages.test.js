import { describe, expect, it } from 'vitest';
import { buildSeed } from './seed.js';
import { addDays, laParts } from './time.js';
import { eventImages } from './eventImages.js';
import { occView, publishActivity, validateActivity } from './rules.js';

const now = Date.now();
const details = { title: 'Community breakfast', type: 'Meals', siteId: 'site-sh-harbor', start: '08:00', end: '09:00', capacity: '30', volunteerSlots: '0' };

describe('event images', () => {
  it('shows related bundled artwork for existing activities without images', () => {
    const state = buildSeed(now);
    for (const activity of state.activities) {
      const occurrence = state.occurrences.find((o) => o.activityId === activity.id);
      const images = eventImages(occView(state, occurrence, now));
      expect(images).toHaveLength(1);
      expect(images[0].src).toContain(`/images/events/${activity.type.toLowerCase()}.svg`);
      expect(images[0].illustration).toBe(true);
    }
  });

  it('persists ordered images through publication and every recurring occurrence', () => {
    const imageUrls = ' https://example.org/flyer.jpg \r\n\nhttps://example.org/photo.png ';
    const tomorrow = addDays(laParts(now).date, 1);
    const result = publishActivity(buildSeed(now), {
      details: { ...details, imageUrls }, userId: 'u-elena',
      schedule: { mode: 'recurring', repeats: 'daily', startDate: tomorrow, endDate: addDays(tomorrow, 2), skipped: [] },
    }, now);
    expect(result.ok).toBe(true);
    const occurrences = result.state.occurrences.filter((o) => o.activityId === result.activity.id);
    expect(occurrences).toHaveLength(3);
    for (const occurrence of occurrences) {
      expect(eventImages(occView(result.state, occurrence, now)).map((image) => image.src)).toEqual(['https://example.org/flyer.jpg', 'https://example.org/photo.png']);
    }
  });

  it('rejects unsafe links and excessive galleries while accepting an empty optional field', () => {
    for (const imageUrls of ['javascript:alert(1)', 'data:image/svg+xml,test', 'http://example.org/photo.jpg', '/photo.jpg', ['https://example.org/photo.jpg']]) {
      expect(validateActivity({ ...details, imageUrls }).imageUrls).toBeTruthy();
    }
    expect(validateActivity({ ...details, imageUrls: Array(6).fill('https://example.org/photo.jpg').join('\n') }).imageUrls).toBeTruthy();
    expect(validateActivity(details).imageUrls).toBeUndefined();
    expect(validateActivity({ ...details, imageUrls: '' }).imageUrls).toBeUndefined();
    expect(eventImages({ type: 'Showers', images: ['javascript:alert(1)'] })[0].illustration).toBe(true);
  });
});
