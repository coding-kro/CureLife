import { useCallback, useEffect, useState } from 'react';
import { servicePageStyles, serviceCardStyles } from '../assets/dummyStyles';
import { Link } from 'react-router-dom';
import { ChevronsRight, MousePointer2Off } from 'lucide-react';

const PlaceholderImg = '/placeholder-service.jpg';

const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

const ServiceCard = ({ service }) => {
  const hasSrcSet =
    !!service.imageSrcSet ||
    !!(service.imageSmall || service.imageMedium || service.imageLarge);

  const src =
    service.imageUrl ||
    service.image ||
    service.imageSmall ||
    service.imageMedium ||
    service.imageLarge ||
    '';

  const srcSet =
    service.imageSrcSet ||
    (hasSrcSet
      ? [
          service.imageSmall || src
            ? `${service.imageSmall || src} 480w`
            : null,
          service.imageMedium ? `${service.imageMedium} 768w` : null,
          service.imageLarge ? `${service.imageLarge} 1200w` : null,
        ]
          .filter(Boolean)
          .join(', ')
      : null);

  const name = service.name || 'Service';

  const handleImageError = (event) => {
    event.currentTarget.onerror = null;
    event.currentTarget.src = PlaceholderImg;
    event.currentTarget.removeAttribute('srcset');
  };

  return (
    <div className={serviceCardStyles.card}>
      <div className={serviceCardStyles.imageContainer} aria-hidden="true">
        {hasSrcSet ? (
          <picture className={serviceCardStyles.picture}>
            {service.imageWebp && (
              <source srcSet={service.imageWebp} type="image/webp" />
            )}

            <img
              src={src || PlaceholderImg}
              srcSet={srcSet || undefined}
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
              alt={name}
              loading="lazy"
              decoding="async"
              className={serviceCardStyles.responsiveImage}
              onError={handleImageError}
            />
          </picture>
        ) : (
          <img
            src={src || PlaceholderImg}
            alt={name}
            loading="lazy"
            decoding="async"
            className={serviceCardStyles.fallbackImage}
            onError={handleImageError}
          />
        )}
      </div>

      <div className={serviceCardStyles.content}>
        <h3 className={serviceCardStyles.serviceName}>{name}</h3>

        <div className={serviceCardStyles.buttonContainer}>
          {service.available ? (
            <Link
              to={`/services/${service.id}`}
              state={{ service: service.raw || service }}
              className={serviceCardStyles.buttonAvailable}
              aria-label={`Book ${name}`}
            >
              <ChevronsRight className="w-5 h-5" aria-hidden="true" />
              Book Now
            </Link>
          ) : (
            <button
              type="button"
              disabled
              className={serviceCardStyles.buttonUnavailable}
              aria-label={`${name} not available`}
            >
              <MousePointer2Off className="w-5 h-5" aria-hidden="true" />
              Not Available
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const ServicePage = ({ previewCount = 9999 }) => {
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadServices = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_BASE}/api/services`);
      const json = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          json?.message || `Failed to load services (${response.status})`,
        );
      }

      const items = Array.isArray(json)
        ? json
        : Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.services)
            ? json.services
            : [];

      const normalized = items.map((service) => {
        const id = service._id || service.id;

        const availabilityValue =
          typeof service.available === 'boolean'
            ? service.available
            : service.availability;

        const available =
          typeof availabilityValue === 'boolean'
            ? availabilityValue
            : String(availabilityValue || '').toLowerCase() === 'available';

        return {
          id,
          name: service.name || 'Service',
          shortDescription: service.shortDescription || service.about || '',
          image: service.imageUrl || service.image || '',
          imageUrl: service.imageUrl || '',
          imageSmall: service.imageSmall || null,
          imageMedium: service.imageMedium || null,
          imageLarge: service.imageLarge || null,
          imageSrcSet: service.imageSrcSet || null,
          imageWebp: service.imageWebp || null,
          price: service.price ?? service.fee ?? 0,
          available,
          raw: service,
        };
      });

      setServices(normalized);
    } catch (err) {
      console.error('Load services error:', err);
      setError(err.message || 'Network error while loading services.');
      setServices([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const shown = services.slice(0, previewCount);

  return (
    <div className={servicePageStyles.pageContainer}>
      <div className={servicePageStyles.maxWidthContainer}>
        <header className={servicePageStyles.header}>
          <h1 className={servicePageStyles.title}>Our Diagnostic Services</h1>

          <p className={servicePageStyles.subtitle}>
            Safe, accurate & reliable testing.
          </p>
        </header>

        {error && (
          <div className={servicePageStyles.errorContainer}>
            <div className={servicePageStyles.errorText}>{error}</div>

            <button
              type="button"
              onClick={loadServices}
              className={servicePageStyles.retryButton}
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <section className={servicePageStyles.skeletonGrid}>
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className={servicePageStyles.skeletonCard}>
                <div className={servicePageStyles.skeletonImage}></div>
                <div className={servicePageStyles.skeletonText1}></div>
                <div className={servicePageStyles.skeletonText2}></div>
                <div className={servicePageStyles.skeletonButton}></div>
              </div>
            ))}
          </section>
        ) : (
          <section className={servicePageStyles.servicesGrid}>
            {shown.length > 0 ? (
              shown.map((service) => (
                <ServiceCard
                  key={service.id || service.name}
                  service={service}
                />
              ))
            ) : (
              <div className={servicePageStyles.emptyState}>
                No services available.
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};

export default ServicePage;
