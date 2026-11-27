import { useCallback, useEffect, useMemo, useState } from 'react';

import { doctorListStyles } from '../assets/dummyStyles';

import {
  BadgeIndianRupee,
  EyeClosed,
  Search,
  Star,
  Trash2,
  Users,
} from 'lucide-react';

// API configuration
const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

// Format YYYY-MM-DD into DD Mon YYYY
function formatDateISO(iso) {
  if (!iso || typeof iso !== 'string') return iso;

  const [year, month, day] = iso.split('-');

  if (!year || !month || !day) return iso;

  const date = new Date(Number(year), Number(month) - 1, Number(day));

  if (Number.isNaN(date.getTime())) return iso;

  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  return `${Number(day)} ${monthNames[date.getMonth()]} ${year}`;
}

// Normalize date without changing YYYY-MM-DD due to timezone conversion
function normalizeToDateString(value) {
  if (!value) return null;

  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

// Normalize schedule object
function buildScheduleMap(schedule) {
  const map = {};

  if (!schedule || typeof schedule !== 'object') {
    return map;
  }

  Object.entries(schedule).forEach(([key, value]) => {
    const normalizedDate = normalizeToDateString(key);

    if (!normalizedDate) return;

    map[normalizedDate] = Array.isArray(value) ? value.slice() : [];
  });

  return map;
}

// Get past dates first, followed by today's and future dates
function getSortedScheduleDates(scheduleLike) {
  let keys = [];

  if (Array.isArray(scheduleLike)) {
    keys = scheduleLike.map(normalizeToDateString).filter(Boolean);
  } else if (scheduleLike && typeof scheduleLike === 'object') {
    keys = Object.keys(scheduleLike).map(normalizeToDateString).filter(Boolean);
  }

  keys = [...new Set(keys)];

  const toUTC = (dateString) => {
    const [year, month, day] = dateString.split('-').map(Number);

    return Date.UTC(year, month - 1, day);
  };

  const now = new Date();

  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');

  const todayValue = toUTC(today);

  const past = keys
    .filter((date) => toUTC(date) < todayValue)
    .sort((a, b) => toUTC(b) - toUTC(a));

  const upcoming = keys
    .filter((date) => toUTC(date) >= todayValue)
    .sort((a, b) => toUTC(a) - toUTC(b));

  return [...past, ...upcoming];
}

const ListPage = () => {
  const [doctors, setDoctors] = useState([]);
  const [expanded, setExpanded] = useState(null);

  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [filterStatus, setFilterStatus] = useState('all');

  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [isMobileScreen, setIsMobileScreen] = useState(false);

  // Responsive screen detection
  useEffect(() => {
    const onResize = () => {
      setIsMobileScreen(window.innerWidth < 640);
    };

    onResize();

    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
    };
  }, []);

  // Fetch doctors
  const fetchDoctors = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/api/doctors`, {
        method: 'GET',
        credentials: 'include',
      });

      const body = await response.json().catch(() => null);

      if (!response.ok || !body?.success) {
        throw new Error(body?.message || 'Failed to fetch doctors.');
      }

      const list = Array.isArray(body.data)
        ? body.data
        : Array.isArray(body.doctors)
          ? body.doctors
          : [];

      const normalized = list.map((doctor) => ({
        ...doctor,
        schedule: buildScheduleMap(doctor.schedule),
      }));

      setDoctors(normalized);
    } catch (error) {
      console.error('Error fetching doctors:', error);

      setDoctors([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDoctors();
  }, [fetchDoctors]);

  // Filter doctors
  const filtered = useMemo(() => {
    const searchTerm = query.trim().toLowerCase();

    let list = doctors;

    if (filterStatus === 'available') {
      list = list.filter(
        (doctor) =>
          String(doctor.availability || '').toLowerCase() === 'available',
      );
    } else if (filterStatus === 'unavailable') {
      list = list.filter(
        (doctor) =>
          String(doctor.availability || '').toLowerCase() !== 'available',
      );
    }

    if (!searchTerm) return list;

    return list.filter((doctor) => {
      const name = String(doctor.name || '').toLowerCase();
      const specialization = String(doctor.specialization || '').toLowerCase();

      return name.includes(searchTerm) || specialization.includes(searchTerm);
    });
  }, [doctors, query, filterStatus]);

  // Display six doctors initially
  const displayed = useMemo(() => {
    return showAll ? filtered : filtered.slice(0, 6);
  }, [filtered, showAll]);

  // Expand / collapse doctor details
  function toggle(id) {
    setExpanded((previous) => (previous === id ? null : id));
  }

  // Delete doctor
  async function removeDoctor(id) {
    const doctor = doctors.find((item) => (item._id || item.id) === id);

    if (!doctor) return;

    const confirmed = window.confirm(
      `Delete ${doctor.name || 'this doctor'}? This cannot be undone.`,
    );

    if (!confirmed) return;

    setDeletingId(id);

    try {
      const response = await fetch(
        `${API_BASE}/api/doctors/${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          credentials: 'include',
        },
      );

      const body = await response.json().catch(() => null);

      if (!response.ok || body?.success === false) {
        throw new Error(body?.message || 'Failed to delete doctor.');
      }

      setDoctors((previous) =>
        previous.filter((item) => (item._id || item.id) !== id),
      );

      setExpanded((previous) => (previous === id ? null : previous));
    } catch (error) {
      console.error('Doctor deletion failed:', error);

      window.alert(error.message || 'Network error deleting doctor.');
    } finally {
      setDeletingId(null);
    }
  }

  // Apply availability filter
  function applyStatusFilter(status) {
    setFilterStatus((previous) => (previous === status ? 'all' : status));

    setExpanded(null);
    setShowAll(false);
  }

  // Clear search and filters
  function clearFilters() {
    setQuery('');
    setExpanded(null);
    setShowAll(false);
    setFilterStatus('all');
  }

  return (
    <div className={doctorListStyles.container}>
      {/* Header */}
      <header className={doctorListStyles.headerContainer}>
        <div className={doctorListStyles.headerTopSection}>
          <div className={doctorListStyles.headerIconContainer}>
            <div className={doctorListStyles.headerIcon}>
              <Users size={20} className={doctorListStyles.headerIconSvg} />
            </div>

            <div>
              <h1 className={doctorListStyles.headerTitle}>Find a Doctor</h1>

              <p className={doctorListStyles.headerSubtitle}>
                Search by name or specialization
              </p>
            </div>
          </div>

          {/* Search */}
          <div className={doctorListStyles.headerSearchContainer}>
            <div className={doctorListStyles.searchBox}>
              <Search size={16} className={doctorListStyles.searchIcon} />

              <input
                type="text"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setShowAll(false);
                  setExpanded(null);
                }}
                placeholder="Search doctors, specialization"
                className={doctorListStyles.searchInput}
              />
            </div>

            <button
              type="button"
              onClick={clearFilters}
              className={doctorListStyles.clearButton}
            >
              Clear
            </button>
          </div>
        </div>

        {/* Availability filters */}
        <div className={doctorListStyles.filterContainer}>
          <button
            type="button"
            onClick={() => applyStatusFilter('available')}
            className={doctorListStyles.filterButton(
              filterStatus === 'available',
              'emerald',
            )}
          >
            Available
          </button>

          <button
            type="button"
            onClick={() => applyStatusFilter('unavailable')}
            className={doctorListStyles.filterButton(
              filterStatus === 'unavailable',
              'red',
            )}
          >
            Unavailable
          </button>
        </div>
      </header>

      {/* Doctor list */}
      <main className={doctorListStyles.gridContainer}>
        {loading && (
          <div className={doctorListStyles.loadingContainer}>
            Loading Doctors...
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div className={doctorListStyles.noResultsContainer}>
            No doctors match your search.
          </div>
        )}

        {!loading &&
          displayed.map((doctor) => {
            const id = doctor._id || doctor.id;

            const isOpen = expanded === id;

            const isAvailable =
              String(doctor.availability || '').toLowerCase() === 'available';

            const scheduleMap = buildScheduleMap(doctor.schedule);

            const sortedDates = getSortedScheduleDates(scheduleMap);

            return (
              <article key={id} className={doctorListStyles.article}>
                {/* Doctor card */}
                <div className={doctorListStyles.articleContent}>
                  <img
                    src={doctor.imageUrl || doctor.image || ''}
                    alt={doctor.name || 'Doctor'}
                    className={doctorListStyles.doctorImage}
                    loading="lazy"
                  />

                  <div className={doctorListStyles.doctorInfoContainer}>
                    <div className={doctorListStyles.doctorHeader}>
                      <div className="min-w-0 w-full">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className={doctorListStyles.doctorName}>
                            {doctor.name || 'Unnamed Doctor'}
                          </h3>

                          <span
                            className={doctorListStyles.availabilityBadge(
                              isAvailable,
                            )}
                          >
                            <span
                              className={doctorListStyles.availabilityDot(
                                isAvailable,
                              )}
                            />

                            {isAvailable ? 'Available' : 'Unavailable'}
                          </span>
                        </div>

                        <div className={doctorListStyles.doctorDetails}>
                          {doctor.specialization || 'General'} •{' '}
                          {doctor.experience ?? 0} years
                        </div>
                      </div>

                      <div className={doctorListStyles.ratingContainer}>
                        <div className={doctorListStyles.rating}>
                          <Star size={14} />
                          {doctor.rating ?? 0}
                        </div>

                        <button
                          type="button"
                          onClick={() => toggle(id)}
                          className={doctorListStyles.toggleButton(isOpen)}
                          aria-label={
                            isOpen
                              ? 'Hide doctor details'
                              : 'Show doctor details'
                          }
                          aria-expanded={isOpen}
                        >
                          <EyeClosed size={18} />
                        </button>
                      </div>
                    </div>

                    {/* Doctor stats */}
                    <div className={doctorListStyles.statsContainer}>
                      <div className={doctorListStyles.statsLabel}>
                        Patients
                      </div>

                      <div className={doctorListStyles.statsValue}>
                        <Users size={14} />
                        {doctor.patients ?? 0}
                      </div>

                      <div className={doctorListStyles.actionContainer}>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => removeDoctor(id)}
                            disabled={deletingId === id}
                            className={doctorListStyles.deleteButton}
                          >
                            <Trash2 size={14} />

                            {deletingId === id ? 'Deleting...' : 'Delete'}
                          </button>

                          <div className={doctorListStyles.feesLabel}>
                            Fees:
                          </div>

                          <div className={doctorListStyles.feesValue}>
                            <BadgeIndianRupee />
                            {doctor.fee ?? 0}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Expandable doctor details */}
                <div
                  className={doctorListStyles.expandableContent}
                  style={{
                    maxHeight: isOpen ? 'none' : 0,
                    overflow: isOpen ? 'visible' : 'hidden',
                    transition:
                      'max-height 420ms cubic-bezier(.2,.9,.2,1), padding 220ms ease',
                    paddingTop: isOpen ? 16 : 0,
                    paddingBottom: isOpen ? 16 : 0,
                  }}
                >
                  {isOpen && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                      {/* About */}
                      <div className={doctorListStyles.aboutSection}>
                        <h4 className={doctorListStyles.aboutHeading}>About</h4>

                        <p className={doctorListStyles.aboutText}>
                          {doctor.about || 'No information available.'}
                        </p>

                        <div className="mt-4">
                          <div
                            className={doctorListStyles.qualificationsHeading}
                          >
                            Qualifications
                          </div>

                          <div className={doctorListStyles.qualificationsText}>
                            {Array.isArray(doctor.qualifications)
                              ? doctor.qualifications.join(', ')
                              : doctor.qualifications || 'Not specified'}
                          </div>
                        </div>

                        {/* Schedule */}
                        <div className="mt-4">
                          <div className={doctorListStyles.scheduleHeading}>
                            Schedule
                          </div>

                          <div className="mt-2 flex flex-wrap gap-2">
                            {sortedDates.length > 0 ? (
                              sortedDates.map((date) => {
                                const slots = scheduleMap[date] || [];

                                return (
                                  <div
                                    key={date}
                                    className="min-w-full md:min-w-0"
                                  >
                                    <div
                                      className={doctorListStyles.scheduleDate}
                                    >
                                      {formatDateISO(date)}
                                    </div>

                                    <div className="mt-1 flex flex-wrap gap-2">
                                      {slots.length > 0 ? (
                                        slots.map((slot, index) => (
                                          <span
                                            key={`${date}-${index}`}
                                            className={
                                              doctorListStyles.scheduleSlot
                                            }
                                          >
                                            {slot}
                                          </span>
                                        ))
                                      ) : (
                                        <span className="text-sm text-gray-400">
                                          No slots available
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })
                            ) : (
                              <p className="text-sm text-gray-400">
                                No schedule available.
                              </p>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Statistics sidebar */}
                      <aside className={doctorListStyles.statsSidebar}>
                        <div className={doctorListStyles.statsItemHeading}>
                          Success
                        </div>

                        <div className={doctorListStyles.statsItemValue}>
                          {doctor.success ?? 0}%
                        </div>

                        <div className={doctorListStyles.statsItemHeading}>
                          Patients
                        </div>

                        <div className={doctorListStyles.statsItemValue}>
                          {doctor.patients ?? 0}
                        </div>

                        <div className={doctorListStyles.statsItemHeading}>
                          Location
                        </div>

                        <div className={doctorListStyles.locationValue}>
                          {doctor.location || 'Not specified'}
                        </div>
                      </aside>
                    </div>
                  )}
                </div>
              </article>
            );
          })}

        {/* Show more / less */}
        {!loading && filtered.length > 6 && (
          <div className={doctorListStyles.showMoreContainer}>
            <button
              type="button"
              onClick={() => setShowAll((previous) => !previous)}
              className={doctorListStyles.showMoreButton}
            >
              {showAll ? 'Show Less' : `Show More (${filtered.length - 6})`}
            </button>
          </div>
        )}
      </main>
    </div>
  );
};

export default ListPage;
