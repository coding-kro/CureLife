import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  pageStyles,
  statusClasses,
  keyframesStyles,
} from '../assets/dummyStyles';

import { BadgeIndianRupee, Calendar, Search } from 'lucide-react';

// API configuration
const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

// Format YYYY-MM-DD as 13 Nov 2026
function formatDateISO(iso) {
  if (!iso) return 'Date not available';

  const [year, month, day] = String(iso).split('-').map(Number);

  if (!year || !month || !day) return iso;

  const date = new Date(year, month - 1, day);

  if (Number.isNaN(date.getTime())) return iso;

  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

// Convert appointment date and time into a Date object
function dateTimeFromSlot(slot) {
  if (!slot?.date) return new Date(0);

  const [year, month, day] = String(slot.date).split('-').map(Number);

  if (!year || !month || !day) return new Date(0);

  const date = new Date(year, month - 1, day);

  const timeMatch = String(slot.time || '').match(
    /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i,
  );

  if (!timeMatch) return date;

  let hours = Number(timeMatch[1]);
  const minutes = Number(timeMatch[2]);
  const period = (timeMatch[3] || '').toUpperCase();

  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;

  date.setHours(hours, minutes, 0, 0);

  return date;
}

// Normalize API appointment response
function normalizeAppointment(a) {
  const doctor = a.doctorId && typeof a.doctorId === 'object' ? a.doctorId : {};

  return {
    id: a._id || a.id,

    patientName: a.patientName || '',
    age: a.age ?? '',
    gender: a.gender || '',
    mobile: a.mobile || a.patientMobile || '',

    doctorName: doctor.name || a.doctorName || '',

    speciality:
      doctor.specialization || a.speciality || a.specialization || 'General',

    fee: Number(a.fees ?? a.fee ?? 0),

    slot: {
      date: a.date || a.slot?.date || '',
      time: a.time || a.slot?.time || 'Not specified',
    },

    status: a.status || a.payment?.status || 'Pending',

    raw: a,
  };
}

// Extract appointments from different supported response formats
function extractAppointments(body) {
  if (Array.isArray(body?.appointments)) {
    return body.appointments;
  }

  if (Array.isArray(body?.data)) {
    return body.data;
  }

  if (Array.isArray(body?.data?.appointments)) {
    return body.data.appointments;
  }

  return [];
}

const AppointmentsPage = () => {
  // This controls presentation only.
  // Actual admin authorization MUST be enforced by the backend.
  const isAdmin = true;

  const [appointments, setAppointments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [query, setQuery] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterSpeciality, setFilterSpeciality] = useState('all');

  const [showAll, setShowAll] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);

  // Fetch appointments
  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_BASE}/api/appointments?limit=200`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
        },
      });

      const body = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          body?.message || `Failed to fetch appointments (${response.status})`,
        );
      }

      if (body?.success === false) {
        throw new Error(body.message || 'Unable to load appointments.');
      }

      const list = extractAppointments(body);

      const normalized = list
        .map(normalizeAppointment)
        .filter((appointment) => appointment.id);

      setAppointments(normalized);
    } catch (err) {
      console.error('Load appointments error:', err);

      setError(err.message || 'Failed to load appointments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  // Get available specialities
  const specialities = useMemo(() => {
    const values = new Set(
      appointments.map((appointment) => appointment.speciality || 'General'),
    );

    return ['all', ...Array.from(values).sort()];
  }, [appointments]);

  // Filter appointments
  const filtered = useMemo(() => {
    const searchTerm = query.trim().toLowerCase();

    return appointments.filter((appointment) => {
      // Speciality filter
      if (
        filterSpeciality !== 'all' &&
        appointment.speciality.toLowerCase() !== filterSpeciality.toLowerCase()
      ) {
        return false;
      }

      // Date filter
      if (filterDate && appointment.slot.date !== filterDate) {
        return false;
      }

      // Search filter
      if (!searchTerm) return true;

      return (
        appointment.doctorName.toLowerCase().includes(searchTerm) ||
        appointment.speciality.toLowerCase().includes(searchTerm) ||
        appointment.patientName.toLowerCase().includes(searchTerm) ||
        appointment.mobile.toLowerCase().includes(searchTerm)
      );
    });
  }, [appointments, query, filterDate, filterSpeciality]);

  // Sort appointments by date and time (newest first)
  const sortedFiltered = useMemo(() => {
    return [...filtered].sort((a, b) => {
      return (
        dateTimeFromSlot(b.slot).getTime() - dateTimeFromSlot(a.slot).getTime()
      );
    });
  }, [filtered]);

  // Show eight appointments initially
  const displayed = useMemo(() => {
    return showAll ? sortedFiltered : sortedFiltered.slice(0, 8);
  }, [sortedFiltered, showAll]);

  // Clear all filters
  function clearFilters() {
    setQuery('');
    setFilterDate('');
    setFilterSpeciality('all');
    setShowAll(false);
    setError('');
  }

  // Admin cancellation
  async function adminCancelAppointment(id) {
    const appointment = appointments.find((item) => item.id === id);

    if (!appointment || cancellingId) return;

    const status = String(appointment.status || '').toLowerCase();

    const isCancelled = status === 'canceled' || status === 'cancelled';

    const isCompleted = status === 'completed';

    if (isCancelled || isCompleted) return;

    const confirmed = window.confirm(
      `As admin, cancel the appointment for ${
        appointment.patientName
      } with ${appointment.doctorName} on ${formatDateISO(
        appointment.slot.date,
      )} at ${appointment.slot.time}?`,
    );

    if (!confirmed) return;

    setCancellingId(id);
    setError('');

    try {
      const response = await fetch(
        `${API_BASE}/api/appointments/${encodeURIComponent(id)}/cancel`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
        },
      );

      const body = await response.json().catch(() => null);

      if (!response.ok || body?.success === false) {
        throw new Error(
          body?.message || `Cancellation failed (${response.status})`,
        );
      }

      const updated = body?.appointment || body?.data?.appointment || null;

      // Update local appointment after server confirms cancellation
      setAppointments((previous) =>
        previous.map((item) =>
          item.id === id
            ? {
                ...item,
                status: updated?.status || 'Canceled',
                slot: {
                  date: updated?.date || item.slot.date,
                  time: updated?.time || item.slot.time,
                },
                raw: updated || item.raw,
              }
            : item,
        ),
      );
    } catch (err) {
      console.error('Appointment cancellation error:', err);

      setError(err.message || 'Failed to cancel appointment.');

      // Reload server data to ensure UI stays synchronized
      await fetchAppointments();
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <div className={pageStyles.container}>
      <style>{keyframesStyles}</style>

      <div className={pageStyles.maxWidthContainer}>
        {/* Header */}
        <header className={pageStyles.headerContainer}>
          <div className={pageStyles.headerTitleSection}>
            <h1 className={pageStyles.headerTitle}>Appointments</h1>

            <p className={pageStyles.headerSubtitle}>
              Manage and search patient appointments
            </p>
          </div>

          {/* Search and filters */}
          <div className={pageStyles.headerControlsSection}>
            <div className="flex flex-col md:flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
              {/* Search */}
              <div className={pageStyles.searchContainer}>
                <Search size={16} className={pageStyles.searchIcon} />

                <input
                  type="text"
                  className={pageStyles.searchInput}
                  placeholder="Search doctor, patient, speciality or mobile no."
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setShowAll(false);
                  }}
                />
              </div>

              <div className={pageStyles.filterContainer}>
                {/* Date filter */}
                <div className={pageStyles.dateFilter}>
                  <Calendar size={14} className={pageStyles.dateFilterIcon} />

                  <input
                    type="date"
                    className={pageStyles.dateInput}
                    value={filterDate}
                    onChange={(e) => {
                      setFilterDate(e.target.value);
                      setShowAll(false);
                    }}
                  />
                </div>

                {/* Speciality filter */}
                <select
                  className={pageStyles.selectFilter}
                  value={filterSpeciality}
                  onChange={(e) => {
                    setFilterSpeciality(e.target.value);
                    setShowAll(false);
                  }}
                >
                  {specialities.map((speciality) => (
                    <option value={speciality} key={speciality}>
                      {speciality === 'all' ? 'All Specialties' : speciality}
                    </option>
                  ))}
                </select>

                {/* Clear filters */}
                <button
                  type="button"
                  onClick={clearFilters}
                  className={pageStyles.clearButton}
                >
                  Clear
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Error message */}
        {error && (
          <div className={pageStyles.errorContainer} role="alert">
            {error}
          </div>
        )}

        {/* Loading */}
        {loading ? (
          <div className={pageStyles.loadingErrorContainer}>
            Loading appointments...
          </div>
        ) : sortedFiltered.length === 0 ? (
          <div className={pageStyles.noResultsContainer}>
            No appointments found.
          </div>
        ) : (
          <main className={pageStyles.gridContainer}>
            {displayed.map((appointment, index) => {
              const status = String(appointment.status || '').toLowerCase();

              const isCancelled =
                status === 'canceled' || status === 'cancelled';

              const isCompleted = status === 'completed';

              const isDisabled = isCancelled || isCompleted;

              const isCancelling = cancellingId === appointment.id;

              return (
                <div
                  key={appointment.id}
                  style={{
                    animation: 'fadeUp 420ms cubic-bezier(.2,.9,.2,1) forwards',
                    animationDelay: `${index * 70}ms`,
                    opacity: 0,
                  }}
                  className={pageStyles.card}
                >
                  {/* Patient and doctor information */}
                  <div className={pageStyles.cardHeader}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className={pageStyles.cardTitle}>
                          {appointment.patientName || 'Unknown Patient'}
                        </h3>

                        <div className={pageStyles.patientInfo}>
                          <span>
                            {appointment.age ? `${appointment.age} yrs` : ''}
                          </span>

                          <span>{appointment.age ? ':' : ''}</span>

                          <span>{appointment.gender}</span>

                          <span className="hidden md:inline">:</span>

                          <span className="max-w-30">{appointment.mobile}</span>
                        </div>
                      </div>

                      <div className={pageStyles.doctorInfo}>
                        {appointment.doctorName || 'Unknown Doctor'}:{' '}
                        <span className={pageStyles.doctorSpeciality}>
                          {appointment.speciality}
                        </span>
                      </div>
                    </div>

                    {/* Fees */}
                    <div className="text-right">
                      <div className={pageStyles.feeLabel}>Fees</div>

                      <div className={pageStyles.feeAmount}>
                        <BadgeIndianRupee size={16} />

                        <span>{appointment.fee}</span>
                      </div>
                    </div>
                  </div>

                  {/* Appointment status and actions */}
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    {/* Date and time */}
                    <div className={pageStyles.slotContainer}>
                      <Calendar size={14} className={pageStyles.slotIcon} />

                      <span>
                        {formatDateISO(appointment.slot.date)}
                        {' — '}
                        {appointment.slot.time}
                      </span>
                    </div>

                    {/* Status */}
                    <div
                      className={`${pageStyles.statusBadge} ${statusClasses(
                        appointment.status,
                      )}`}
                    >
                      {appointment.status
                        ? appointment.status.toUpperCase()
                        : 'PENDING'}
                    </div>

                    {/* Admin action */}
                    <div className="flex items-center gap-2">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => adminCancelAppointment(appointment.id)}
                          title={
                            isCompleted
                              ? 'Cannot cancel a completed appointment'
                              : isCancelled
                                ? 'Already cancelled'
                                : 'Cancel this appointment'
                          }
                          disabled={isDisabled || Boolean(cancellingId)}
                          aria-disabled={isDisabled || Boolean(cancellingId)}
                          className={pageStyles.cancelButton(
                            isDisabled || Boolean(cancellingId),
                            isCompleted,
                          )}
                        >
                          {isCancelling
                            ? 'Cancelling...'
                            : isCompleted
                              ? 'Completed'
                              : isCancelled
                                ? 'Admin Cancelled'
                                : 'Admin Cancel'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </main>
        )}

        {/* Show more / less */}
        {!loading && sortedFiltered.length > 8 && (
          <div className="flex justify-center mt-4">
            <button
              type="button"
              onClick={() => setShowAll((previous) => !previous)}
              className={pageStyles.showMoreButton}
            >
              {showAll
                ? 'Show Less'
                : `Show More (${sortedFiltered.length - 8})`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AppointmentsPage;
