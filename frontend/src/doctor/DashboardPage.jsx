import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Calendar,
  CheckCircle,
  XCircle,
  Users,
  Phone,
  BadgeIndianRupee,
} from 'lucide-react';
import { dashboardStyles } from '../assets/dummyStyles';

const STORAGE_KEY = 'doctorToken_v1';

const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

function getDoctorAuthHeaders() {
  const token = localStorage.getItem(STORAGE_KEY);

  if (!token) {
    throw new Error('Doctor token missing. Please login again.');
  }

  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

function parseDateTime(date, time) {
  return new Date(`${date}T${time}:00`);
}

function formatTimeAMPM(time24) {
  if (!time24) return '';

  const [hh, mm] = time24.split(':');
  let h = parseInt(hh, 10);
  const ampm = h >= 12 ? 'PM' : 'AM';

  h = h % 12 || 12;

  return `${h}:${mm} ${ampm}`;
}

function formatDate(dateStr) {
  if (!dateStr) return '';

  const d = new Date(`${dateStr}T00:00:00`);

  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function backendToFrontendStatus(s) {
  if (!s) return 'pending';

  const v = String(s).toLowerCase();

  if (v === 'pending') return 'pending';
  if (v === 'confirmed') return 'confirmed';
  if (v === 'completed') return 'complete';
  if (v === 'canceled' || v === 'cancelled') return 'cancelled';
  if (v === 'rescheduled') return 'rescheduled';

  return v;
}

function frontendToBackendStatus(fs) {
  if (!fs) return 'Pending';

  const v = String(fs).toLowerCase();

  if (v === 'pending') return 'Pending';
  if (v === 'confirmed') return 'Confirmed';
  if (v === 'complete') return 'Completed';
  if (v === 'cancelled') return 'Canceled';
  if (v === 'rescheduled') return 'Rescheduled';

  return fs;
}

function to24Hour(timeStr) {
  if (!timeStr) return '00:00';

  const m = timeStr.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);

  if (!m) return timeStr;

  let hh = Number(m[1]);
  const mm = m[2];
  const ampm = m[3];

  if (!ampm) {
    return `${String(hh).padStart(2, '0')}:${mm}`;
  }

  const up = ampm.toUpperCase();

  if (up === 'AM') {
    if (hh === 12) hh = 0;
  } else if (hh !== 12) {
    hh += 12;
  }

  return `${String(hh).padStart(2, '0')}:${mm}`;
}

function to12HourFrom24(hhmm) {
  if (!hhmm) return '12:00 AM';

  const [hh, mm] = hhmm.split(':').map(Number);
  const ampm = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;

  return `${String(h12)}:${String(mm).padStart(2, '0')} ${ampm}`;
}

function normalizeAppointment(a) {
  if (!a) return null;

  const id = a._id || a.id || String(Math.random()).slice(2);
  const patient = a.patientName || a.patient || a.name || 'Unknown';
  const age = a.age ?? a.patientAge ?? '';
  const gender = a.gender || '';

  const doctorName =
    (a.doctorId && typeof a.doctorId === 'object' && a.doctorId.name) ||
    a.doctorName ||
    a.doctor ||
    'Doctor';

  const doctorImage =
    (a.doctorId && typeof a.doctorId === 'object' && a.doctorId.imageUrl) ||
    a.doctorImage ||
    a.doctorImageUrl ||
    '';

  const speciality =
    (a.doctorId && (a.doctorId.specialization || a.doctorId.speciality)) ||
    a.speciality ||
    a.specialization ||
    '';

  const mobile = a.mobile || a.phone || '';
  const fee = Number(a.fees ?? a.fee ?? a.payment?.amount ?? 0) || 0;

  // Payment details are separate from the appointment status.
  const paymentMethod = String(
    a.payment?.method || a.paymentMethod || a.paymentMode || '',
  ).trim();

  const paymentStatus = String(
    a.payment?.status || a.paymentStatus || '',
  ).trim();

  const date = a.date || (a.slot && a.slot.date) || '';

  const rawTime =
    a.time ||
    (a.slot && a.slot.time) ||
    (a.hour != null && a.minute != null
      ? `${String(a.hour).padStart(2, '0')}:${String(a.minute).padStart(2, '0')}`
      : '');

  const time24 = to24Hour(rawTime);

  const status = backendToFrontendStatus(
    a.status || (a.payment && a.payment.status) || 'Pending',
  );

  return {
    id,
    patient,
    age,
    gender,
    doctorName,
    doctorImage,
    speciality,
    mobile,
    date,
    time: time24,
    fee,
    paymentMethod,
    paymentStatus,
    status,
    raw: a,
  };
}

export default function DashboardPage() {
  const { id: doctorId } = useParams();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Redirect when doctor authentication is missing or expired.
  const redirectToLogin = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);

    window.dispatchEvent(new Event('doctor-auth-changed'));

    navigate('/doctor-admin/login', {
      replace: true,
    });
  }, [navigate]);

  // Handle API errors consistently.
  const createApiError = async (res, defaultMessage) => {
    const body = await res.json().catch(() => ({}));

    const err = new Error(
      body?.message || body?.error || `${defaultMessage} (${res.status})`,
    );

    err.status = res.status;

    return err;
  };

  const handleAuthError = useCallback(
    (err) => {
      if (
        err?.status === 401 ||
        err?.message?.toLowerCase().includes('token missing')
      ) {
        redirectToLogin();
        return true;
      }

      return false;
    },
    [redirectToLogin],
  );

  // Fetch doctor appointments.
  const fetchAppointments = useCallback(async () => {
    if (!doctorId) {
      setError('Doctor ID is missing.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const url = `${API_BASE}/api/appointments/doctor/${encodeURIComponent(
        doctorId,
      )}`;

      const res = await fetch(url, {
        method: 'GET',
        headers: getDoctorAuthHeaders(),
      });

      if (!res.ok) {
        throw await createApiError(res, 'Failed to fetch appointments');
      }

      const body = await res.json();

      const list = Array.isArray(body.appointments)
        ? body.appointments
        : Array.isArray(body)
          ? body
          : (body.items ?? body.data ?? []);

      const normalized = (Array.isArray(list) ? list : [])
        .map(normalizeAppointment)
        .filter(Boolean);

      setAppointments(normalized);
    } catch (err) {
      console.error('fetchAppointments:', err);

      if (handleAuthError(err)) return;

      setError(err.message || 'Failed to load appointments');
      setAppointments([]);
    } finally {
      setLoading(false);
    }
  }, [doctorId, handleAuthError]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  // Sort appointments by date and time.
  const sorted = useMemo(() => {
    return [...appointments].sort(
      (a, b) => parseDateTime(b.date, b.time) - parseDateTime(a.date, a.time),
    );
  }, [appointments]);

  const top8 = sorted.slice(0, 12);

  const totalAppointments = appointments.length;

  const completedAppointments = appointments.filter(
    (a) => a.status === 'complete',
  ).length;

  const cancelledAppointments = appointments.filter(
    (a) => a.status === 'cancelled',
  ).length;

  const totalEarnings = appointments
    .filter((a) => a.status === 'complete')
    .reduce((s, a) => s + (Number(a.fee) || 0), 0);

  // Update appointment status.
  async function updateStatusRemote(id, newStatusFrontend) {
    const appt = appointments.find((p) => p.id === id);

    if (!appt) return;

    if (appt.status === 'complete' || appt.status === 'cancelled') {
      return;
    }

    const backendStatus = frontendToBackendStatus(newStatusFrontend);

    setAppointments((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: newStatusFrontend } : p)),
    );

    try {
      const res = await fetch(`${API_BASE}/api/appointments/${id}`, {
        method: 'PUT',
        headers: getDoctorAuthHeaders(),
        body: JSON.stringify({
          status: backendStatus,
        }),
      });

      if (!res.ok) {
        throw await createApiError(res, 'Status update failed');
      }

      const data = await res.json();
      const updated = data.appointment || data;

      setAppointments((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p;

          const mergedRaw = {
            ...(p.raw || {}),
            ...(updated || {}),
          };

          const normalized = normalizeAppointment(mergedRaw);

          if (normalized) return normalized;

          return {
            ...p,
            status: backendToFrontendStatus(updated.status || backendStatus),
            raw: mergedRaw,
          };
        }),
      );
    } catch (err) {
      console.error('updateStatusRemote:', err);

      if (handleAuthError(err)) return;

      setAppointments((prev) =>
        prev.map((p) => (p.id === id ? { ...p, status: appt.status } : p)),
      );

      setError(err.message || 'Failed to update status');
    }
  }

  // Reschedule appointment.
  async function rescheduleRemote(id, newDate, newTime24) {
    const appt = appointments.find((p) => p.id === id);

    if (!appt) return;

    if (appt.status === 'complete' || appt.status === 'cancelled') {
      return;
    }

    const hhmm = newTime24;
    const time12 = to12HourFrom24(hhmm);

    setAppointments((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              date: newDate,
              time: hhmm,
              status: 'rescheduled',
            }
          : p,
      ),
    );

    try {
      const res = await fetch(`${API_BASE}/api/appointments/${id}`, {
        method: 'PUT',
        headers: getDoctorAuthHeaders(),
        body: JSON.stringify({
          date: newDate,
          time: time12,
        }),
      });

      if (!res.ok) {
        throw await createApiError(res, 'Reschedule failed');
      }

      const data = await res.json();
      const updated = data.appointment || data;

      setAppointments((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p;

          const mergedRaw = {
            ...(p.raw || {}),
            ...(updated || {}),
          };

          const normalized = normalizeAppointment(mergedRaw);

          if (normalized) return normalized;

          return {
            ...p,
            date: newDate,
            time: hhmm,
            status: backendToFrontendStatus(updated.status || 'Rescheduled'),
            raw: mergedRaw,
          };
        }),
      );
    } catch (err) {
      console.error('rescheduleRemote:', err);

      if (handleAuthError(err)) return;

      setError(err.message || 'Failed to reschedule');

      // Reload original appointment data if the update fails.
      await fetchAppointments();
    }
  }

  function updateStatus(id, newStatus) {
    updateStatusRemote(id, newStatus);
  }

  function updateDateTime(id, newDate, newTime) {
    rescheduleRemote(id, newDate, newTime);
  }

  const doctorNameFromData =
    appointments[0]?.raw?.doctorId?.name ||
    appointments[0]?.raw?.doctorName ||
    null;

  return (
    <div className={dashboardStyles.pageContainer}>
      <div className={dashboardStyles.contentWrapper}>
        <div className={dashboardStyles.headerContainer}>
          <div>
            <h1 className={dashboardStyles.headerTitle}>
              {doctorNameFromData
                ? `${doctorNameFromData} — Dashboard`
                : doctorId
                  ? 'Doctor Dashboard'
                  : 'Doctor Dashboard'}
            </h1>

            <p className={dashboardStyles.headerSubtitle}>
              {doctorId
                ? `Showing appointments for doctor ${doctorId}`
                : 'Overview of latest appointments & earnings'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className={dashboardStyles.headerInfo}>
              {loading ? 'Loading...' : `${appointments.length} total`}
            </div>

            <button
              onClick={fetchAppointments}
              disabled={loading}
              className={dashboardStyles.refreshButton}
            >
              {loading ? 'Loading...' : 'Refresh'}
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {/* Stat cards */}
        <div className={dashboardStyles.statsGrid}>
          <StatCard
            title="Total Appointments"
            value={totalAppointments}
            icon={<Calendar className="w-5 h-5" />}
            accentTop={dashboardStyles.accentTopEmerald}
            accentBottom={dashboardStyles.accentBottomEmerald}
          />

          <StatCard
            title="Total Earnings"
            value={`₹ ${totalEarnings}`}
            icon={<BadgeIndianRupee className="w-5 h-5" />}
            accentTop={dashboardStyles.accentTopAmber}
            accentBottom={dashboardStyles.accentBottomAmber}
          />

          <StatCard
            title="Completed"
            value={completedAppointments}
            icon={<CheckCircle className="w-5 h-5" />}
            accentTop={dashboardStyles.accentTopEmeraldLight}
            accentBottom={dashboardStyles.accentBottomEmerald}
          />

          <StatCard
            title="Cancelled"
            value={cancelledAppointments}
            icon={<XCircle className="w-5 h-5" />}
            accentTop={dashboardStyles.accentTopRose}
            accentBottom={dashboardStyles.accentBottomRose}
          />
        </div>

        <div className={dashboardStyles.appointmentsContainer}>
          <div className={dashboardStyles.appointmentsHeader}>
            <h2 className={dashboardStyles.appointmentsTitle}>
              Latest Appointments
            </h2>

            <div className="flex items-center gap-3">
              <div className={dashboardStyles.appointmentsTotal}>
                <Users className={dashboardStyles.totalIcon} />
                <span>{totalAppointments} total</span>
              </div>
            </div>
          </div>

          {/* Appointment cards */}
          <div className={dashboardStyles.cardsGrid}>
            {top8.map((a) => (
              <div key={a.id} className={dashboardStyles.appointmentCard}>
                <div className={dashboardStyles.cardHeader}>
                  <div className={dashboardStyles.cardAvatar}>
                    {a.doctorImage ? (
                      <img
                        src={a.doctorImage}
                        alt={a.doctorName}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className={dashboardStyles.cardAvatarImage}
                      />
                    ) : (
                      <div className={dashboardStyles.cardAvatarFallback}>
                        {(a.doctorName || 'D').charAt(0)}
                      </div>
                    )}
                  </div>

                  <div className={dashboardStyles.cardContent}>
                    <div className={dashboardStyles.cardPatientName}>
                      {a.patient}
                    </div>

                    <div className={dashboardStyles.cardPatientInfo}>
                      {a.age} yrs · {a.gender}
                    </div>

                    <div className={dashboardStyles.cardDoctorInfo}>
                      <span className={dashboardStyles.cardDoctorName}>
                        {a.doctorName}
                      </span>
                    </div>

                    <div className={dashboardStyles.cardSpeciality}>
                      {a.speciality}
                    </div>

                    <div className={dashboardStyles.cardPhoneContainer}>
                      <Phone className={dashboardStyles.cardPhoneIcon} />
                      <span>{a.mobile}</span>
                    </div>
                  </div>
                </div>

                <div className={dashboardStyles.dateTimeContainer}>
                  <div className={dashboardStyles.dateText}>
                    {formatDate(a.date)}
                  </div>

                  <div className={dashboardStyles.timeText}>
                    {formatTimeAMPM(a.time)}
                  </div>
                </div>

                <div>
                  <div className={dashboardStyles.cardFooter}>
                    <div className={dashboardStyles.feeText}>₹{a.fee}</div>

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-medium text-slate-700">
                        Payment: {a.paymentMethod || 'Not specified'}
                      </span>

                      <span
                        className={`rounded-full border px-3 py-1 font-semibold ${
                          a.paymentStatus.toLowerCase() === 'paid'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : a.paymentStatus.toLowerCase() === 'failed'
                              ? 'border-red-200 bg-red-50 text-red-700'
                              : a.paymentStatus.toLowerCase() === 'pending'
                                ? 'border-amber-200 bg-amber-50 text-amber-700'
                                : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        Payment status: {a.paymentStatus || 'Not specified'}
                      </span>
                    </div>

                    <div className={dashboardStyles.statusContainer}>
                      <StatusBadge status={a.status} />

                      <StatusSelect
                        appointment={a}
                        onChange={(s) => updateStatus(a.id, s)}
                      />
                    </div>

                    <div className="mt-2 w-full">
                      <RescheduleButton
                        appointment={a}
                        onReschedule={(newDate, newTime) =>
                          updateDateTime(a.id, newDate, newTime)
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className={dashboardStyles.showMoreContainer}>
            <Link
              to={
                doctorId
                  ? `/doctor-admin/${doctorId}/appointments`
                  : '/appointments'
              }
              className={dashboardStyles.showMoreButton}
            >
              Show more
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  icon,
  accentTop = dashboardStyles.accentTopEmeraldLight,
  accentBottom = dashboardStyles.accentBottomEmerald,
}) {
  return (
    <div className={dashboardStyles.statCard}>
      <div className={dashboardStyles.statContent}>
        <div className={dashboardStyles.statTextContainer}>
          <div className={dashboardStyles.statTitle}>{title}</div>
          <div className={dashboardStyles.statValue}>{value}</div>
        </div>

        <div
          className={`${dashboardStyles.statIconContainer} ${accentTop} ${accentBottom}`}
        >
          <div className={dashboardStyles.statIcon}>{icon}</div>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const base = dashboardStyles.statusBadgeBase;

  if (status === 'complete') {
    return (
      <span className={`${base} ${dashboardStyles.statusBadgeComplete}`}>
        Completed
      </span>
    );
  }

  if (status === 'cancelled') {
    return (
      <span className={`${base} ${dashboardStyles.statusBadgeCancelled}`}>
        Cancelled
      </span>
    );
  }

  if (status === 'confirmed') {
    return (
      <span className={`${base} ${dashboardStyles.statusBadgeConfirmed}`}>
        Confirmed
      </span>
    );
  }

  if (status === 'rescheduled') {
    return (
      <span className={`${base} ${dashboardStyles.statusBadgeRescheduled}`}>
        Rescheduled
      </span>
    );
  }

  return (
    <span className={`${base} ${dashboardStyles.statusBadgePending}`}>
      Pending
    </span>
  );
}

function StatusSelect({ appointment, onChange }) {
  const terminal =
    appointment.status === 'complete' || appointment.status === 'cancelled';

  if (appointment.status === 'rescheduled') {
    return (
      <select
        value={appointment.status}
        onChange={(e) => onChange(e.target.value)}
        className={`${dashboardStyles.statusSelect} ${
          terminal
            ? dashboardStyles.statusSelectDisabled
            : dashboardStyles.statusSelectEnabled
        }`}
        title="Change status (only Completed or Cancelled allowed after reschedule)"
      >
        <option value="rescheduled" disabled>
          Rescheduled
        </option>
        <option value="complete">Completed</option>
        <option value="cancelled">Cancelled</option>
      </select>
    );
  }

  const options = [
    { value: 'pending', label: 'Pending' },
    { value: 'confirmed', label: 'Confirmed' },
    { value: 'complete', label: 'Completed' },
    { value: 'cancelled', label: 'Cancelled' },
  ];

  return (
    <select
      value={appointment.status}
      onChange={(e) => onChange(e.target.value)}
      disabled={terminal}
      className={`${dashboardStyles.statusSelect} ${
        terminal
          ? dashboardStyles.statusSelectDisabled
          : dashboardStyles.statusSelectEnabled
      }`}
      title={terminal ? 'Status cannot be changed' : 'Change status'}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value} className="text-sm">
          {opt.label}
        </option>
      ))}
    </select>
  );
}

function RescheduleButton({ appointment, onReschedule }) {
  const terminal =
    appointment.status === 'complete' || appointment.status === 'cancelled';

  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('09:00');

  const minDate = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');

    return `${y}-${m}-${day}`;
  }, []);

  useEffect(() => {
    const apptRaw = appointment.date ? String(appointment.date) : '';

    const apptDate = apptRaw.slice(0, 10);

    setDate(apptDate && apptDate >= minDate ? apptDate : minDate);
    setTime(appointment.time || '09:00');
  }, [appointment.date, appointment.time, minDate]);

  function save() {
    if (!date || !time) return;

    if (date < minDate) {
      setDate(minDate);
      return;
    }

    onReschedule(date, time);
    setEditing(false);
  }

  function cancel() {
    const apptRaw = appointment.date ? String(appointment.date) : '';

    const apptDate = apptRaw.slice(0, 10);

    setDate(apptDate && apptDate >= minDate ? apptDate : minDate);
    setTime(appointment.time || '09:00');
    setEditing(false);
  }

  return (
    <div className="w-full">
      {!editing ? (
        <div className="flex justify-end">
          <button
            onClick={() => setEditing(true)}
            disabled={terminal}
            title={
              terminal ? 'Cannot reschedule completed/cancelled' : 'Reschedule'
            }
            className={`${dashboardStyles.rescheduleButton} ${
              terminal
                ? dashboardStyles.rescheduleButtonDisabled
                : dashboardStyles.rescheduleButtonEnabled
            }`}
          >
            Reschedule
          </button>
        </div>
      ) : (
        <div className={dashboardStyles.rescheduleForm}>
          <input
            type="date"
            value={date}
            min={minDate}
            onChange={(e) => setDate(e.target.value)}
            className={dashboardStyles.rescheduleDateInput}
          />

          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={dashboardStyles.rescheduleTimeInput}
          />

          <div className={dashboardStyles.rescheduleButtons}>
            <button onClick={save} className={dashboardStyles.saveButton}>
              Save
            </button>

            <button onClick={cancel} className={dashboardStyles.cancelButton}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
