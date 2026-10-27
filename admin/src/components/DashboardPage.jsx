import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@clerk/react';

import { dashboardStyles as s } from '../assets/dummyStyles';

import {
  BadgeIndianRupee,
  CalendarRange,
  CheckCircle,
  Search,
  UserRoundCheck,
  Users,
  XCircle,
} from 'lucide-react';

// Supports VITE_API_URL with or without the /api suffix.
const configuredApiUrl =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_BACKEND_URL ||
  'http://localhost:3000';

const API_BASE = configuredApiUrl.replace(/\/+$/, '').replace(/\/api$/i, '');

const DOCTORS_API = `${API_BASE}/api/doctors`;
const PATIENT_COUNT_API = `${API_BASE}/api/appointments/patients/count`;

const INITIAL_COUNT = 8;

// Safely convert values into finite numbers.
const safeNumber = (value, fallback = 0) => {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

// Format amounts consistently.
const formatCurrency = (value) =>
  `₹ ${safeNumber(value).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`;

// Extract a useful error message from API responses.
async function getResponseError(response) {
  const body = await response.json().catch(() => ({}));

  return (
    body?.message ||
    body?.error ||
    `Request failed with status ${response.status}`
  );
}

// Extract doctors from common API response formats.
function extractDoctors(body) {
  if (Array.isArray(body)) return body;
  if (!body || typeof body !== 'object') return [];

  const candidates = [
    body.doctors,
    body.data?.doctors,
    body.data?.items,
    body.data,
    body.items,
    body.results,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate;
  }

  return [];
}

// Normalize doctor data without inventing IDs or earnings.
function normalizeDoctor(doc, index) {
  const id = String(doc._id || doc.id || `doctor-${index}`);

  const name =
    doc.name ||
    doc.fullName ||
    `${doc.firstName || ''} ${doc.lastName || ''}`.trim() ||
    'Unknown Doctor';

  const specialization =
    doc.specialization ||
    doc.speciality ||
    (Array.isArray(doc.specializations)
      ? doc.specializations.join(', ')
      : '') ||
    'General';

  const fee = safeNumber(
    doc.fee ?? doc.fees ?? doc.consultationFee ?? doc.consultation_fee,
  );

  const rawImage = doc.imageUrl || doc.image || doc.avatar;

  const image =
    (typeof rawImage === 'string' && rawImage.trim()) ||
    (typeof rawImage?.url === 'string' && rawImage.url.trim()) ||
    `https://i.pravatar.cc/150?u=${encodeURIComponent(id)}`;

  const appointments = {
    total: safeNumber(
      doc.appointments?.total ?? doc.totalAppointments ?? doc.appointmentsTotal,
    ),
    completed: safeNumber(
      doc.appointments?.completed ??
        doc.completedAppointments ??
        doc.appointmentsCompleted,
    ),
    canceled: safeNumber(
      doc.appointments?.canceled ??
        doc.canceledAppointments ??
        doc.appointmentsCanceled,
    ),
  };

  // Use reported earnings only. Do not assume every completed
  // appointment has been paid or that the current fee was charged.
  const reportedEarnings = doc.earnings ?? doc.revenue;

  const earnings =
    reportedEarnings !== null && reportedEarnings !== undefined
      ? safeNumber(reportedEarnings)
      : null;

  return {
    id,
    name,
    specialization,
    fee,
    image,
    appointments,
    earnings,
  };
}

const DashboardPage = () => {
  const { getToken, isLoaded: authLoaded, isSignedIn } = useAuth();

  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [patientCount, setPatientCount] = useState(null);
  const [patientCountLoading, setPatientCountLoading] = useState(true);
  const [patientCountError, setPatientCountError] = useState('');

  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  // Load doctors from the configured backend.
  useEffect(() => {
    if (!authLoaded) return;

    if (!isSignedIn) {
      setDoctors([]);
      setError('Please sign in to load dashboard data.');
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    async function loadDoctors() {
      setLoading(true);
      setError('');

      try {
        const token = await getToken();

        if (!token) {
          throw new Error('Unable to retrieve your authentication token.');
        }

        const response = await fetch(`${DOCTORS_API}?limit=200`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(await getResponseError(response));
        }

        const body = await response.json();
        const list = extractDoctors(body);

        if (body?.success === false) {
          throw new Error(body.message || 'Unable to load doctors.');
        }

        const normalized = list.map((doctor, index) =>
          normalizeDoctor(doctor, index),
        );

        if (!controller.signal.aborted) {
          setDoctors(normalized);
        }
      } catch (err) {
        if (err.name === 'AbortError') return;

        console.error('Failed to load doctors:', err);

        if (!controller.signal.aborted) {
          setDoctors([]);
          setError(err.message || 'Failed to load doctors.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadDoctors();

    return () => controller.abort();
  }, [authLoaded, isSignedIn, getToken]);

  // Load the registered-patient count.
  useEffect(() => {
    if (!authLoaded) return;

    if (!isSignedIn) {
      setPatientCount(null);
      setPatientCountError('Sign in required.');
      setPatientCountLoading(false);
      return;
    }

    const controller = new AbortController();

    async function loadPatientCount() {
      setPatientCountLoading(true);
      setPatientCountError('');

      try {
        const token = await getToken();

        if (!token) {
          throw new Error('Unable to retrieve your authentication token.');
        }

        const response = await fetch(PATIENT_COUNT_API, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(await getResponseError(response));
        }

        const body = await response.json();

        if (body?.success === false) {
          throw new Error(body.message || 'Unable to load patient count.');
        }

        const countValue =
          body?.count ??
          body?.totalPatients ??
          body?.totalUsers ??
          body?.data?.count ??
          body?.data?.totalPatients ??
          body?.data;

        const count =
          typeof countValue === 'number' || typeof countValue === 'string'
            ? Number(countValue)
            : NaN;

        if (!Number.isFinite(count) || count < 0) {
          throw new Error('The patient count response has an invalid format.');
        }

        if (!controller.signal.aborted) {
          setPatientCount(count);
        }
      } catch (err) {
        if (err.name === 'AbortError') return;

        console.error('Failed to fetch patient count:', err);

        if (!controller.signal.aborted) {
          setPatientCount(null);
          setPatientCountError(err.message || 'Unable to load patient count.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setPatientCountLoading(false);
        }
      }
    }

    loadPatientCount();

    return () => controller.abort();
  }, [authLoaded, isSignedIn, getToken]);

  // Calculate dashboard totals.
  const totals = useMemo(() => {
    return {
      totalDoctors: doctors.length,

      totalAppointments: doctors.reduce(
        (sum, doctor) => sum + doctor.appointments.total,
        0,
      ),

      completed: doctors.reduce(
        (sum, doctor) => sum + doctor.appointments.completed,
        0,
      ),

      canceled: doctors.reduce(
        (sum, doctor) => sum + doctor.appointments.canceled,
        0,
      ),

      // Null indicates that actual earnings were not supplied.
      totalEarnings: doctors.every((doctor) => doctor.earnings !== null)
        ? doctors.reduce((sum, doctor) => sum + doctor.earnings, 0)
        : null,
    };
  }, [doctors]);

  // Search by name, specialization, or fee.
  const filteredDoctors = useMemo(() => {
    const searchTerm = query.trim().toLowerCase();

    if (!searchTerm) return doctors;

    return doctors.filter((doctor) => {
      return (
        doctor.name.toLowerCase().includes(searchTerm) ||
        doctor.specialization.toLowerCase().includes(searchTerm) ||
        String(doctor.fee).includes(searchTerm)
      );
    });
  }, [doctors, query]);

  const visibleDoctors = showAll
    ? filteredDoctors
    : filteredDoctors.slice(0, INITIAL_COUNT);

  return (
    <div className={s.pageContainer}>
      <div className={s.maxWidthContainer}>
        {/* Dashboard heading */}
        <div className={s.headerContainer}>
          <div>
            <h1 className={s.headerTitle}>DASHBOARD</h1>
            <p className={s.headerSubtitle}>
              Overview of doctors &amp; appointments
            </p>
          </div>
        </div>

        {/* Statistics */}
        <div className={s.statsGrid}>
          <StatCard
            icon={<Users className="w-6 h-6" />}
            label="Total Doctors"
            value={loading && !error ? 'Loading...' : totals.totalDoctors}
          />

          <StatCard
            icon={<UserRoundCheck className="w-6 h-6" />}
            label="Total Registered Users"
            value={patientCountLoading ? 'Loading...' : (patientCount ?? '—')}
          />

          <StatCard
            icon={<CalendarRange className="w-6 h-6" />}
            label="Total Appointments"
            value={loading && !error ? 'Loading...' : totals.totalAppointments}
          />

          <StatCard
            icon={<BadgeIndianRupee className="w-6 h-6" />}
            label="Total Earnings"
            value={
              loading && !error
                ? 'Loading...'
                : totals.totalEarnings === null
                  ? '—'
                  : formatCurrency(totals.totalEarnings)
            }
          />

          <StatCard
            icon={<CheckCircle className="w-6 h-6" />}
            label="Completed"
            value={loading && !error ? 'Loading...' : totals.completed}
          />

          <StatCard
            icon={<XCircle className="w-6 h-6" />}
            label="Canceled"
            value={loading && !error ? 'Loading...' : totals.canceled}
          />
        </div>

        {patientCountError && (
          <p className="mb-4 text-sm text-amber-700" role="status">
            Registered-patient count unavailable: {patientCountError}
          </p>
        )}

        {/* Search */}
        <div className="mb-6">
          <label htmlFor="doctor-search" className={s.searchLabel}>
            Search Doctors
          </label>

          <div className={s.searchContainer}>
            <div className={s.searchInputContainer}>
              <input
                id="doctor-search"
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setShowAll(false);
                }}
                className={s.searchInput}
                placeholder="Search name / specialization / fee"
                autoComplete="off"
              />

              <Search className={s.searchIcon} aria-hidden="true" />
            </div>

            <button
              type="button"
              onClick={() => {
                setQuery('');
                setShowAll(false);
              }}
              className={`${s.clearButton} ${s.cursorPointer}`}
            >
              Clear
            </button>
          </div>
        </div>

        {/* Doctors table */}
        <div className={s.tableContainer}>
          <div className={s.tableHeader}>
            <h2 className={s.tableTitle}>Doctors</h2>

            <p className={s.tableCount} aria-live="polite">
              {loading
                ? 'Loading doctors...'
                : `Showing ${visibleDoctors.length} of ${filteredDoctors.length}`}
            </p>
          </div>

          {error && (
            <div className={s.errorContainer} role="alert">
              <p>Error loading doctors: {error}</p>
              <p className="mt-1 text-sm">
                Check your backend URL, authentication, and API response.
              </p>
            </div>
          )}

          {!loading && !error && filteredDoctors.length === 0 && (
            <div className="p-8 text-center text-gray-500">
              {query.trim()
                ? 'No doctors match your search.'
                : 'No doctors have been added yet.'}
            </div>
          )}

          {/* Desktop table */}
          <div className={s.tableWrapper}>
            <table className={s.table}>
              <thead className={s.tableHead}>
                <tr>
                  <th scope="col" className={s.tableHeaderCell}>
                    Doctor
                  </th>
                  <th scope="col" className={s.tableHeaderCell}>
                    Specialization
                  </th>
                  <th scope="col" className={s.tableHeaderCell}>
                    Fee
                  </th>
                  <th scope="col" className={s.tableHeaderCell}>
                    Appointments
                  </th>
                  <th scope="col" className={s.tableHeaderCell}>
                    Completed
                  </th>
                  <th scope="col" className={s.tableHeaderCell}>
                    Canceled
                  </th>
                  <th scope="col" className={s.tableHeaderCell}>
                    Total Earnings
                  </th>
                </tr>
              </thead>

              <tbody className={s.tableBody}>
                {visibleDoctors.map((doctor, index) => (
                  <tr
                    key={doctor.id}
                    className={`${s.tableRow} ${
                      index % 2 === 0 ? s.tableRowEven : s.tableRowOdd
                    }`}
                  >
                    <td className={`${s.tableCell} ${s.tableCellFlex}`}>
                      <div className={s.verticalLine} />

                      <img
                        src={doctor.image}
                        alt={doctor.name}
                        className={s.doctorImage}
                        loading="lazy"
                        onError={(event) => {
                          event.currentTarget.onerror = null;
                          event.currentTarget.src =
                            'https://placehold.co/80x80?text=Doctor';
                        }}
                      />

                      <div>
                        <div className={s.doctorName}>{doctor.name}</div>
                        <div className={s.doctorId}>ID: {doctor.id}</div>
                      </div>
                    </td>

                    <td className={`${s.tableCell} ${s.doctorSpecialization}`}>
                      {doctor.specialization}
                    </td>

                    <td className={`${s.tableCell} ${s.feeText}`}>
                      {formatCurrency(doctor.fee)}
                    </td>

                    <td className={`${s.tableCell} ${s.appointmentsText}`}>
                      {doctor.appointments.total}
                    </td>

                    <td className={`${s.tableCell} ${s.completedText}`}>
                      {doctor.appointments.completed}
                    </td>

                    <td className={`${s.tableCell} ${s.canceledText}`}>
                      {doctor.appointments.canceled}
                    </td>

                    <td className={`${s.tableCell} ${s.earningsText}`}>
                      {doctor.earnings === null
                        ? '—'
                        : formatCurrency(doctor.earnings)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile doctor cards */}
          <div className={s.mobileDoctorContainer}>
            <div className={s.mobileDoctorGrid}>
              {visibleDoctors.map((doctor) => (
                <MobileDoctorCard key={doctor.id} doctor={doctor} />
              ))}
            </div>
          </div>

          {/* Show more / less */}
          {!loading && filteredDoctors.length > INITIAL_COUNT && (
            <div className="flex justify-center p-4">
              <button
                type="button"
                onClick={() => setShowAll((previous) => !previous)}
                className={`${s.showMoreButton} ${s.cursorPointer}`}
                aria-expanded={showAll}
              >
                {showAll
                  ? 'Show less'
                  : `Show more (${filteredDoctors.length - INITIAL_COUNT})`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;

// Reusable statistics card.
function StatCard({ icon, label, value }) {
  return (
    <div className={s.statCard}>
      <div className={s.statCardContent}>
        <div className={s.statIconContainer} aria-hidden="true">
          {icon}
        </div>

        <div className="flex-1 min-w-0">
          <div className={s.statLabel}>{label}</div>
          <div className={s.statValue}>{value}</div>
        </div>
      </div>
    </div>
  );
}

// Responsive doctor card.
function MobileDoctorCard({ doctor }) {
  const { name, specialization, fee, image, appointments, earnings } = doctor;

  return (
    <article className={s.mobileDoctorCard}>
      <div className={s.mobileDoctorHeader}>
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={image}
            alt={name}
            className={s.mobileDoctorImage}
            loading="lazy"
            onError={(event) => {
              event.currentTarget.onerror = null;
              event.currentTarget.src =
                'https://placehold.co/80x80?text=Doctor';
            }}
          />

          <div className="min-w-0">
            <div className={s.mobileDoctorName}>{name}</div>
            <div className={s.mobileDoctorSpecialization}>{specialization}</div>
          </div>
        </div>

        <div className={s.mobileDoctorFee}>{formatCurrency(fee)}</div>
      </div>

      <div className={s.mobileStatsGrid}>
        <div>
          <div className={s.mobileStatLabel}>Appointments</div>
          <div className={s.mobileStatValue}>{appointments.total}</div>
        </div>

        <div>
          <div className={s.mobileStatLabel}>Completed</div>
          <div className={`${s.mobileStatValue} ${s.textEmerald600}`}>
            {appointments.completed}
          </div>
        </div>

        <div>
          <div className={s.mobileStatLabel}>Canceled</div>
          <div className={`${s.mobileStatValue} ${s.textRose500}`}>
            {appointments.canceled}
          </div>
        </div>
      </div>

      <div className={s.mobileEarningsContainer}>
        <div>Earnings</div>
        <div className="font-semibold">
          {earnings === null ? '—' : formatCurrency(earnings)}
        </div>
      </div>
    </article>
  );
}
