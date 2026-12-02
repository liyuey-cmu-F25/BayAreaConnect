import { useState } from 'react';
import { Link } from 'react-router-dom';
import { defaultEventImage, eventImages } from '../lib/eventImages.js';

function EventImage({ image, type, ...props }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const displayed = failedSrc === image.src ? defaultEventImage(type) : image;
  return <img {...props} src={displayed.src} alt={displayed.alt} decoding="async" onError={() => setFailedSrc(image.src)} />;
}

export function EventThumbnail({ event }) {
  return (
    <Link className="event-thumbnail" to={`/event/${event.id}`} aria-label={`View photos and details for ${event.title}`}>
      <EventImage image={eventImages(event)[0]} type={event.type} loading="lazy" width="800" height="480" />
    </Link>
  );
}

export function EventGallery({ event }) {
  const images = eventImages(event);
  const [selection, setSelection] = useState({ eventId: event.id, index: 0 });
  const index = selection.eventId === event.id && selection.index < images.length ? selection.index : 0;
  return (
    <section className="card event-gallery" aria-label={`Images for ${event.title}`}>
      <EventImage image={images[index]} type={event.type} className="event-gallery-main" width="800" height="480" />
      <div className="event-gallery-caption">
        <span>{images[index].illustration ? `${event.type} · Community services` : 'Event photos & flyers'}</span>
        {images.length > 1 && <span aria-live="polite">{index + 1} of {images.length}</span>}
      </div>
      {images.length > 1 && (
        <div className="event-gallery-options" role="group" aria-label="Choose an event image">
          {images.map((image, i) => (
            <button type="button" key={`${image.src}-${i}`} aria-label={`Show event image ${i + 1}`} aria-pressed={i === index} onClick={() => setSelection({ eventId: event.id, index: i })}>
              <EventImage image={image} type={event.type} loading="lazy" width="120" height="80" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
