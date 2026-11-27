import { useCallback, useEffect, useState } from 'react';
import { homeDoctorsStyles, iconSize } from '../assets/dummyStyles';
import { Link } from 'react-router-dom';
import { Medal, ChevronRight, MousePointer2 } from 'lucide-react';

//  backend URL
const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

// Normalize doctor data received from the backend.
const normalizeDoctor = (d) => {
  const id = d._id || d.id;

  const image = d.imageUrl || d.image || d.imageSmall || d.imageSrc || '';

  const available =
    typeof d.availability === 'string'
      ? d.availability.toLowerCase() === 'available'
      : typeof d.available === 'boolean'
        ? d.available
        : d.availability === true;

  return {
    id,
    name: d.name || 'Unknown',
    specialization: d.specialization || '',
    image,
    experience:
      d.experience !== undefined && d.experience !== null
        ? String(d.experience)
        : '',
    fee: d.fee ?? d.price ?? 0,
    available,
    raw: d,
  };
};

const HomeDoctors = ({ previewCount = 8 }) => {
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Fetch doctors from backend.
  const loadDoctors = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_BASE}/api/doctors`);

      const json = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(
          json?.message || `Failed to load doctors (${res.status})`,
        );
      }

      const items = json?.data || json;

      if (!Array.isArray(items)) {
        throw new Error('Invalid doctors response from server.');
      }

      const normalized = items.map(normalizeDoctor);

      setDoctors(normalized);
    } catch (err) {
      console.error('Load doctors error:', err);

      setError(err.message || 'Network error while loading doctors.');

      setDoctors([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDoctors();
  }, [loadDoctors]);

  // Display only preview doctors.
  const preview = doctors.slice(0, previewCount);

  return (
    <section className={homeDoctorsStyles.section}>
      <div className={homeDoctorsStyles.container}>
        {/* Header */}
        <div className={homeDoctorsStyles.header}>
          <h1 className={homeDoctorsStyles.title}>
            Our{' '}
            <span className={homeDoctorsStyles.titleSpan}>Medical Team</span>
          </h1>

          <p className={homeDoctorsStyles.subtitle}>
            Book appointments quickly with our verified specialists
          </p>
        </div>

        {/* Error / Retry */}
        {error && (
          <div className={homeDoctorsStyles.errorContainer}>
            <div className={homeDoctorsStyles.errorText}>{error}</div>

            <button
              onClick={loadDoctors}
              className={homeDoctorsStyles.retryButton}
              disabled={loading}
            >
              {loading ? 'Retrying...' : 'Retry'}
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading ? (
          <div className={homeDoctorsStyles.skeletonGrid}>
            {Array.from({ length: previewCount }).map((_, i) => (
              <div key={i} className={homeDoctorsStyles.skeletonCard}>
                <div className={homeDoctorsStyles.skeletonImage}></div>

                <div className={homeDoctorsStyles.skeletonText1}></div>

                <div className={homeDoctorsStyles.skeletonText2}></div>

                <div className="flex gap-2 mt-auto">
                  <div className={homeDoctorsStyles.skeletonButton}></div>
                </div>
              </div>
            ))}
          </div>
        ) : error ? null : doctors.length === 0 ? (
          <div className={homeDoctorsStyles.errorContainer}>
            <p className={homeDoctorsStyles.errorText}>
              No doctors available at the moment.
            </p>
          </div>
        ) : (
          /* Doctors Grid */
          <div className={homeDoctorsStyles.doctorsGrid}>
            {preview.map((doctor) => (
              <article
                key={doctor.id || doctor.name}
                className={homeDoctorsStyles.article}
              >
                {/* Doctor Image */}
                {doctor.available ? (
                  <Link
                    to={`/doctors/${doctor.id}`}
                    state={{ doctor: doctor.raw }}
                  >
                    <div className={homeDoctorsStyles.imageContainerAvailable}>
                      <img
                        src={doctor.image || '/placeholder-doctor.jpg'}
                        alt={doctor.name}
                        loading="lazy"
                        className={homeDoctorsStyles.image}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/placeholder-doctor.jpg';
                        }}
                      />
                    </div>
                  </Link>
                ) : (
                  <div className={homeDoctorsStyles.imageContainerUnavailable}>
                    <img
                      src={doctor.image || '/placeholder-doctor.jpg'}
                      alt={doctor.name}
                      loading="lazy"
                      className={homeDoctorsStyles.image}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = '/placeholder-doctor.jpg';
                      }}
                    />

                    <div className={homeDoctorsStyles.unavailableBadge}>
                      Not available
                    </div>
                  </div>
                )}

                {/* Doctor Details */}
                <div className={homeDoctorsStyles.cardBody}>
                  <h3
                    className={homeDoctorsStyles.doctorName}
                    id={`doctor-${doctor.id}`}
                  >
                    {doctor.name}
                  </h3>

                  <p className={homeDoctorsStyles.specialization}>
                    {doctor.specialization}
                  </p>

                  {/* Experience */}
                  <div className={homeDoctorsStyles.experienceContainer}>
                    <div className={homeDoctorsStyles.experienceBadge}>
                      <Medal className={`${iconSize.small} h-4`} />

                      <span>{doctor.experience || 'N/A'} years Experience</span>
                    </div>
                  </div>

                  {/* Book Appointment Button */}
                  <div className={homeDoctorsStyles.buttonContainer}>
                    <div className="w-full">
                      {doctor.available ? (
                        <Link
                          to={`/doctors/${doctor.id}`}
                          state={{ doctor: doctor.raw }}
                          className={homeDoctorsStyles.buttonAvailable}
                        >
                          <ChevronRight className="w-5 h-5" />
                          Book Now
                        </Link>
                      ) : (
                        <button
                          disabled
                          className={homeDoctorsStyles.buttonUnavailable}
                        >
                          <MousePointer2 className="w-5 h-5" />
                          Not Available
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <style>{homeDoctorsStyles.customCSS}</style>
    </section>
  );
};

export default HomeDoctors;
