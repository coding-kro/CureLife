import { useCallback, useEffect, useMemo, useState } from 'react';

import { doctorsPageStyles } from '../assets/dummyStyles';

import {
  ChevronRight,
  CircleChevronDown,
  CircleChevronUp,
  Medal,
  MousePointer2Off,
  Search,
  X,
} from 'lucide-react';

import { Link } from 'react-router-dom';

// API configuration
const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

const DOCTORS_API = `${API_BASE}/api/doctors`;

const getDoctorAvailability = (doctor) => {
  if (typeof doctor.available === 'boolean') {
    return doctor.available;
  }

  if (typeof doctor.availability === 'boolean') {
    return doctor.availability;
  }

  if (typeof doctor.availability === 'string') {
    return doctor.availability.toLowerCase() === 'available';
  }

  return false;
};

// Normalize backend doctor data
const normalizeDoctor = (doctor) => {
  const id = doctor._id || doctor.id || '';

  return {
    id,
    name: doctor.name || 'Unknown Doctor',
    specialization: doctor.specialization || 'General Physician',
    image:
      doctor.imageUrl ||
      doctor.image ||
      doctor.imageSmall ||
      doctor.imageSrc ||
      '',
    experience:
      doctor.experience !== undefined && doctor.experience !== null
        ? String(doctor.experience)
        : '—',
    fee: doctor.fee ?? doctor.price ?? 0,
    available: getDoctorAvailability(doctor),
    raw: doctor,
  };
};

// Extract doctors from common API response formats
const extractDoctors = (json) => {
  if (Array.isArray(json)) {
    return json;
  }

  if (Array.isArray(json?.data)) {
    return json.data;
  }

  if (Array.isArray(json?.doctors)) {
    return json.doctors;
  }

  if (Array.isArray(json?.data?.doctors)) {
    return json.data.doctors;
  }

  return [];
};

const DoctorsPage = () => {
  const [allDoctors, setAllDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);

  // Fetch doctors
  const loadDoctors = useCallback(async (signal) => {
    setLoading(true);
    setError('');

    try {
      const response = await fetch(DOCTORS_API, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal,
      });

      const json = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          json?.message || `Failed to load doctors (${response.status})`,
        );
      }

      const items = extractDoctors(json);

      const normalizedDoctors = items.map(normalizeDoctor);

      setAllDoctors(normalizedDoctors);
    } catch (err) {
      if (err.name === 'AbortError') return;

      console.error('Load doctors error:', err);

      setError(err.message || 'Network error while loading doctors.');

      setAllDoctors([]);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  // Initial fetch and retry
  useEffect(() => {
    const controller = new AbortController();

    loadDoctors(controller.signal);

    return () => {
      controller.abort();
    };
  }, [loadDoctors, reloadCount]);

  // Search filtering
  const filteredDoctors = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    if (!query) return allDoctors;

    return allDoctors.filter((doctor) => {
      return (
        doctor.name.toLowerCase().includes(query) ||
        doctor.specialization.toLowerCase().includes(query)
      );
    });
  }, [allDoctors, searchTerm]);

  // Display first 8 doctors or all doctors
  const displayedDoctors = showAll
    ? filteredDoctors
    : filteredDoctors.slice(0, 8);

  // Retry loading doctors
  const retry = () => {
    setReloadCount((previous) => previous + 1);
  };

  // Clear search
  const clearSearch = () => {
    setSearchTerm('');
    setShowAll(false);
  };

  // Image fallback
  const handleImageError = (event) => {
    event.currentTarget.onerror = null;
    event.currentTarget.src = '/placeholder-doctor.jpg';
  };

  return (
    <div className={doctorsPageStyles.mainContainer}>
      {/* Background Shapes */}
      <div
        className={doctorsPageStyles.backgroundShape1}
        aria-hidden="true"
      ></div>

      <div
        className={doctorsPageStyles.backgroundShape2}
        aria-hidden="true"
      ></div>

      <div className={doctorsPageStyles.wrapper}>
        {/* Header */}
        <div className={doctorsPageStyles.headerContainer}>
          <h1 className={doctorsPageStyles.headerTitle}>Our Medical Experts</h1>

          <p className={doctorsPageStyles.headerSubtitle}>
            Find your ideal doctor by name or specialization
          </p>
        </div>

        {/* Search */}
        <div className={doctorsPageStyles.searchContainer}>
          <div className={doctorsPageStyles.searchWrapper}>
            <input
              type="search"
              placeholder="Search doctors by name or specialization..."
              value={searchTerm}
              onChange={(event) => {
                setSearchTerm(event.target.value);
                setShowAll(false);
              }}
              className={doctorsPageStyles.searchInput}
              aria-label="Search doctors by name or specialization"
            />

            <Search
              className={doctorsPageStyles.searchIcon}
              aria-hidden="true"
            />

            {searchTerm.length > 0 && (
              <button
                type="button"
                onClick={clearSearch}
                className={doctorsPageStyles.clearButton}
                aria-label="Clear search"
              >
                <X size={20} strokeWidth={2.5} />
              </button>
            )}
          </div>
        </div>

        {/* Error Message */}
        {error && !loading && (
          <div className={doctorsPageStyles.errorContainer} role="alert">
            <div className={doctorsPageStyles.errorText}>{error}</div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={retry}
                className={doctorsPageStyles.retryButton}
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading ? (
          <div
            className={doctorsPageStyles.skeletonGrid}
            aria-label="Loading doctors"
            aria-busy="true"
          >
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className={doctorsPageStyles.skeletonCard}>
                <div className={doctorsPageStyles.skeletonImage}></div>
                <div className={doctorsPageStyles.skeletonName}></div>
                <div className={doctorsPageStyles.skeletonSpecialization}></div>
                <div className={doctorsPageStyles.skeletonButton}></div>
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* Doctors Grid */}
            {!error && (
              <div
                className={`${doctorsPageStyles.doctorsGrid} ${
                  filteredDoctors.length === 0 ? 'opacity-70' : 'opacity-100'
                }`}
              >
                {displayedDoctors.length > 0 ? (
                  displayedDoctors.map((doctor, index) => {
                    const canBook = doctor.available && Boolean(doctor.id);

                    return (
                      <article
                        key={doctor.id || `${doctor.name}-${index}`}
                        className={`${doctorsPageStyles.doctorCard} ${
                          !canBook
                            ? doctorsPageStyles.doctorCardUnavailable
                            : ''
                        }`}
                        style={{
                          animationDelay: `${index * 90}ms`,
                        }}
                      >
                        {/* Doctor Image */}
                        {canBook ? (
                          <Link
                            to={`/doctors/${doctor.id}`}
                            state={{ doctor: doctor.raw }}
                            className={doctorsPageStyles.focusRing}
                            aria-label={`View ${doctor.name}'s profile`}
                          >
                            <div className={doctorsPageStyles.imageContainer}>
                              <img
                                src={doctor.image || '/placeholder-doctor.jpg'}
                                alt={doctor.name}
                                loading="lazy"
                                decoding="async"
                                className={doctorsPageStyles.doctorImage}
                                onError={handleImageError}
                              />
                            </div>
                          </Link>
                        ) : (
                          <div
                            className={`${doctorsPageStyles.imageContainer} ${
                              doctorsPageStyles.imageContainerUnavailable
                            }`}
                          >
                            <img
                              src={doctor.image || '/placeholder-doctor.jpg'}
                              alt={doctor.name}
                              loading="lazy"
                              decoding="async"
                              className={
                                doctorsPageStyles.doctorImageUnavailable
                              }
                              onError={handleImageError}
                            />
                          </div>
                        )}

                        {/* Doctor Information */}
                        <h3 className={doctorsPageStyles.doctorName}>
                          {doctor.name}
                        </h3>

                        <p className={doctorsPageStyles.doctorSpecialization}>
                          {doctor.specialization}
                        </p>

                        {/* Experience */}
                        <div className={doctorsPageStyles.experienceBadge}>
                          <Medal
                            className={doctorsPageStyles.experienceIcon}
                            aria-hidden="true"
                          />

                          <span>
                            {doctor.experience === '—'
                              ? 'Experience not specified'
                              : `${doctor.experience} years Experience`}
                          </span>
                        </div>

                        {/* Booking Button */}
                        {canBook ? (
                          <Link
                            to={`/doctors/${doctor.id}`}
                            state={{ doctor: doctor.raw }}
                            className={doctorsPageStyles.bookButton}
                          >
                            <ChevronRight
                              className={doctorsPageStyles.bookButtonIcon}
                              aria-hidden="true"
                            />
                            Book Now
                          </Link>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className={doctorsPageStyles.notAvailableButton}
                          >
                            <MousePointer2Off
                              className={doctorsPageStyles.notAvailableIcon}
                              aria-hidden="true"
                            />
                            Not Available
                          </button>
                        )}
                      </article>
                    );
                  })
                ) : (
                  <div className={doctorsPageStyles.noResults} role="status">
                    No doctors found matching your search criteria.
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* Show More / Show Less */}
        {!loading && !error && filteredDoctors.length > 8 && (
          <div className={doctorsPageStyles.showMoreContainer}>
            <button
              type="button"
              onClick={() => setShowAll((previous) => !previous)}
              className={doctorsPageStyles.showMoreButton}
              aria-expanded={showAll}
            >
              {showAll ? (
                <>
                  <CircleChevronUp
                    className={doctorsPageStyles.showMoreIcon}
                    aria-hidden="true"
                  />
                  Show Less
                </>
              ) : (
                <>
                  <CircleChevronDown
                    className={doctorsPageStyles.showMoreIcon}
                    aria-hidden="true"
                  />
                  Show More
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Animations */}
      <style>{`
        @keyframes fade-in {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes fade-in-up {
          from {
            opacity: 0;
            transform: translateY(40px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes slide-up {
          from {
            opacity: 0;
            transform: translateY(30px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .animate-fade-in {
          animation: fade-in 0.9s ease-out;
        }

        .animate-fade-in-up {
          animation: fade-in-up 0.9s ease-out both;
        }

        .animate-slide-up {
          animation: slide-up 0.8s ease-out;
        }

        @media (max-width: 420px) {
          .max-w-7xl {
            padding-left: 10px;
            padding-right: 10px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          *,
          *::before,
          *::after {
            animation: none !important;
            transition: none !important;
            scroll-behavior: auto !important;
          }
        }
      `}</style>
    </div>
  );
};

export default DoctorsPage;
