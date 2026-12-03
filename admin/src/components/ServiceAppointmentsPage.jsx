import { useCallback, useEffect, useMemo, useState } from 'react';

import { serviceAppointmentsStyles } from '../assets/dummyStyles';

import {
  CheckCircle,
  Loader,
  Loader2,
  SearchIcon,
  XCircle,
  XIcon,
  User,
  Phone,
  BadgeIndianRupee,
  Calendar,
  Clock,
} from 'lucide-react';

const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

/*  HELPERS  */

function formatTwo(value) {
  return String(value).padStart(2, '0');
}

function getTodayISO() {
  const date = new Date();

  return [
    date.getFullYear(),
    formatTwo(date.getMonth() + 1),
    formatTwo(date.getDate()),
  ].join('-');
}

function formatDateNice(dateString) {
  if (!dateString) return '';

  const [year, month, day] = String(dateString).slice(0, 10).split('-');

  if (!year || !month || !day) return '';

  const date = new Date(Number(year), Number(month) - 1, Number(day));

  if (Number.isNaN(date.getTime())) return '';

  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function parseTimeToParts(timeString) {
  if (!timeString) {
    return { hour: 12, minute: 0, ampm: 'AM' };
  }

  const value = String(timeString).trim();

  // 12-hour time: 10:30 AM
  const twelveHourMatch = value.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);

  if (twelveHourMatch) {
    const hour = Number(twelveHourMatch[1]);
    const minute = Number(twelveHourMatch[2]);

    if (hour < 1 || hour > 12 || minute < 0 || minute > 59) {
      return { hour: 12, minute: 0, ampm: 'AM' };
    }

    return {
      hour,
      minute,
      ampm: twelveHourMatch[3].toUpperCase(),
    };
  }

  // 24-hour time: 14:30
  const twentyFourHourMatch = value.match(/^(\d{1,2}):(\d{2})$/);

  if (twentyFourHourMatch) {
    const hour24 = Number(twentyFourHourMatch[1]);
    const minute = Number(twentyFourHourMatch[2]);

    if (hour24 < 0 || hour24 > 23 || minute < 0 || minute > 59) {
      return { hour: 12, minute: 0, ampm: 'AM' };
    }

    return {
      hour: hour24 % 12 || 12,
      minute,
      ampm: hour24 >= 12 ? 'PM' : 'AM',
    };
  }

  return { hour: 12, minute: 0, ampm: 'AM' };
}

function timePartsTo12HourString(hour24, minute) {
  const ampm = hour24 >= 12 ? 'PM' : 'AM';
  const hour = hour24 % 12 || 12;

  return `${formatTwo(hour)}:${formatTwo(minute)} ${ampm}`;
}

function timePartsToInputValue(appointment) {
  const hour = Number(appointment.hour) || 12;
  const minute = Number(appointment.minute) || 0;

  let hour24 = hour % 12;

  if (String(appointment.ampm).toUpperCase() === 'PM') {
    hour24 += 12;
  }

  return `${formatTwo(hour24)}:${formatTwo(minute)}`;
}

function formatTimeDisplay(appointment) {
  return `${formatTwo(appointment.hour)}:${formatTwo(
    appointment.minute,
  )} ${appointment.ampm}`;
}

function getTimestamp(appointment) {
  if (!appointment?.date) return 0;

  const [year, month, day] = appointment.date
    .slice(0, 10)
    .split('-')
    .map(Number);

  let hour = Number(appointment.hour);
  const minute = Number(appointment.minute);

  if (
    !year ||
    !month ||
    !day ||
    !Number.isFinite(hour) ||
    !Number.isFinite(minute)
  ) {
    return 0;
  }

  if (appointment.ampm === 'PM' && hour !== 12) hour += 12;
  if (appointment.ampm === 'AM' && hour === 12) hour = 0;

  const date = new Date(year, month - 1, day, hour, minute);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return 0;
  }

  return date.getTime();
}

function isDateBefore(aDate, bDate) {
  if (!aDate || !bDate) return false;

  return aDate < bDate;
}

function isValidFutureDateTime(date, time) {
  if (!date || !time) return false;

  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);

  if (
    !year ||
    !month ||
    !day ||
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return false;
  }

  const selectedDate = new Date(year, month - 1, day, hour, minute);

  if (
    selectedDate.getFullYear() !== year ||
    selectedDate.getMonth() !== month - 1 ||
    selectedDate.getDate() !== day
  ) {
    return false;
  }

  return selectedDate.getTime() > Date.now();
}

function normalizeAppointment(appointment) {
  const raw = appointment || {};

  const rescheduledTo = raw.rescheduledTo || {};
  const slot = raw.slot || {};

  // Prefer the actual rescheduled time when it exists.
  const timeString =
    rescheduledTo.time ||
    raw.time ||
    slot.time ||
    (raw.hour !== undefined
      ? `${formatTwo(raw.hour)}:${formatTwo(raw.minute ?? 0)} ${raw.ampm || 'AM'}`
      : '');

  const parsedTime = parseTimeToParts(timeString);

  return {
    id: raw._id || raw.id,
    patientName:
      raw.patientName || raw.name || raw.raw?.patientName || 'Unknown',
    gender: raw.gender || raw.raw?.gender || '',
    mobile: raw.mobile || raw.phone || raw.raw?.mobile || '',
    age: raw.age ?? raw.raw?.age ?? '',
    serviceName:
      raw.serviceName ||
      raw.service?.name ||
      raw.service ||
      raw.raw?.serviceName ||
      (typeof raw.notes === 'string' ? raw.notes.slice(0, 40) : ''),
    fees: raw.fees ?? raw.fee ?? raw.payment?.amount ?? 0,
    paymentMethod: raw.payment?.method || 'Unknown',
    paymentStatus: raw.payment?.status || 'Pending',
    date: rescheduledTo.date || raw.date || slot.date || '',
    hour: parsedTime.hour,
    minute: parsedTime.minute,
    ampm: parsedTime.ampm,
    status: raw.status || 'Pending',
    raw,
  };
}

function getErrorMessage(body, fallback) {
  return body?.message || body?.error || fallback;
}

/*  STATUS BADGE  */

function StatusBadge({ status }) {
  const classes = serviceAppointmentsStyles.statusBadge(status);

  return (
    <span className={classes}>
      {status === 'Confirmed' && <CheckCircle className="h-4 w-4" />}

      {status === 'Canceled' && <XCircle className="h-4 w-4" />}

      {status}
    </span>
  );
}

function PaymentBadge({ method, status }) {
  const isPaid = status === 'Paid';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
        {method}
      </span>

      <span
        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
          isPaid
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
            : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300'
        }`}
      >
        Payment: {status}
      </span>
    </div>
  );
}

/*  TOAST  */

function Toast({ toasts, removeToast }) {
  return (
    <div className={serviceAppointmentsStyles.toastContainer}>
      {toasts.map((toast) => (
        <div key={toast.id} className={serviceAppointmentsStyles.toast}>
          <div className={serviceAppointmentsStyles.toastContent}>
            <div className="mt-0.5">
              <Loader2 className={serviceAppointmentsStyles.toastSpinner} />
            </div>

            <div className={serviceAppointmentsStyles.toastText}>
              <div className={serviceAppointmentsStyles.toastTitle}>
                {toast.title}
              </div>

              <div className={serviceAppointmentsStyles.toastMessage}>
                {toast.message}
              </div>
            </div>

            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              className={serviceAppointmentsStyles.toastCloseButton}
              aria-label="Close notification"
            >
              ✕
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

/*  STATUS SELECT  */

function StatusSelect({ appointment, onChange, disabled }) {
  const terminal =
    appointment.status === 'Canceled' || appointment.status === 'Completed';

  const options = [
    'Pending',
    'Confirmed',
    'Rescheduled',
    'Completed',
    'Canceled',
  ];

  return (
    <select
      value={appointment.status}
      onChange={(event) => onChange(event.target.value)}
      disabled={terminal || disabled}
      className={serviceAppointmentsStyles.statusSelect(terminal)}
      title={
        terminal
          ? `${appointment.status} appointments cannot be reopened`
          : 'Change status'
      }
    >
      {options.map((status) => (
        <option key={status} value={status}>
          {status}
        </option>
      ))}
    </select>
  );
}

function PaymentStatusSelect({ appointment, onChange, disabled }) {
  const isCash = appointment.paymentMethod === 'Cash';
  const isOnline = appointment.paymentMethod === 'Online';

  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold text-gray-500 dark:text-gray-400">
        Payment status
      </label>

      {isCash ? (
        <select
          value={appointment.paymentStatus}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 outline-none focus:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
        >
          <option value="Pending">Pending</option>
          <option value="Paid">Paid</option>
        </select>
      ) : (
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
          {isOnline
            ? `${appointment.paymentStatus} (Razorpay)`
            : appointment.paymentStatus}
        </div>
      )}

      {isOnline && (
        <span className="text-xs text-gray-500 dark:text-gray-400">
          Managed automatically after Razorpay verification
        </span>
      )}
    </div>
  );
}

/*  RESCHEDULE BUTTON  */

function RescheduleButton({ appointment, onReschedule, disabled }) {
  const terminal =
    appointment.status === 'Completed' || appointment.status === 'Canceled';

  const [editing, setEditing] = useState(false);
  const todayISO = getTodayISO();

  const [date, setDate] = useState(appointment.date || todayISO);

  const [time, setTime] = useState(timePartsToInputValue(appointment));

  useEffect(() => {
    const baseDate = appointment.date || '';

    setDate(
      baseDate && !isDateBefore(baseDate, todayISO) ? baseDate : todayISO,
    );

    setTime(timePartsToInputValue(appointment));
  }, [
    appointment.date,
    appointment.hour,
    appointment.minute,
    appointment.ampm,
    todayISO,
  ]);

  function save() {
    if (!isValidFutureDateTime(date, time)) {
      alert('Please choose a future date and time.');
      return;
    }

    onReschedule(date, time);
    setEditing(false);
  }

  function cancel() {
    const baseDate = appointment.date || '';

    setDate(
      baseDate && !isDateBefore(baseDate, getTodayISO())
        ? baseDate
        : getTodayISO(),
    );

    setTime(timePartsToInputValue(appointment));
    setEditing(false);
  }

  return (
    <div className="w-full">
      {!editing ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setEditing(true)}
            disabled={terminal || disabled}
            title={
              terminal
                ? 'Cannot reschedule completed/canceled appointment'
                : 'Reschedule appointment'
            }
            className={serviceAppointmentsStyles.rescheduleButton(terminal)}
          >
            Reschedule
          </button>
        </div>
      ) : (
        <div className={serviceAppointmentsStyles.rescheduleEditContainer}>
          <input
            type="date"
            value={date}
            min={todayISO}
            onChange={(event) => setDate(event.target.value)}
            className={serviceAppointmentsStyles.rescheduleDateInput}
          />

          <input
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            className={serviceAppointmentsStyles.rescheduleTimeInput}
          />

          <div className={serviceAppointmentsStyles.rescheduleActions}>
            <button
              type="button"
              onClick={save}
              disabled={disabled}
              className={serviceAppointmentsStyles.rescheduleSaveButton}
            >
              Save
            </button>

            <button
              type="button"
              onClick={cancel}
              className={serviceAppointmentsStyles.rescheduleCancelButton}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/*  MAIN COMPONENT  */

const ServiceAppointmentsPage = () => {
  const [appointments, setAppointments] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [busyIds, setBusyIds] = useState([]);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const getRequestOptions = useCallback((options = {}) => {
    return {
      credentials: 'include',
      ...options,
    };
  }, []);

  function pushToast(title, message) {
    const toastId = `${Date.now()}-${Math.random()}`;

    setToasts((previous) => [...previous, { id: toastId, title, message }]);

    setTimeout(() => {
      setToasts((previous) => previous.filter((toast) => toast.id !== toastId));
    }, 3000);
  }

  function removeToast(id) {
    setToasts((previous) => previous.filter((toast) => toast.id !== id));
  }

  function setAppointmentBusy(id, busy) {
    setBusyIds((previous) =>
      busy
        ? [...new Set([...previous, id])]
        : previous.filter((item) => item !== id),
    );
  }

  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_BASE}/api/service-appointments?limit=500`,
        getRequestOptions(),
      );

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          getErrorMessage(
            body,
            `Failed to fetch appointments (${response.status})`,
          ),
        );
      }

      const list = Array.isArray(body)
        ? body
        : (body.appointments ?? body.items ?? body.data ?? []);

      if (!Array.isArray(list)) {
        throw new Error('Invalid appointments response from server.');
      }

      const normalized = list
        .map(normalizeAppointment)
        .filter((appointment) => appointment.id);

      setAppointments(normalized);
    } catch (err) {
      console.error('fetchAppointments:', err);
      setError(err.message || 'Failed to load appointments');
      setAppointments([]);
    } finally {
      setLoading(false);
    }
  }, [getRequestOptions]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);

    return () => clearTimeout(timer);
  }, [search]);

  function extractUpdated(body) {
    return body?.data || body?.appointment || body || {};
  }

  /*  UPDATE STATUS  */

  async function changeStatusRemote(id, newStatus) {
    const appointment = appointments.find((item) => item.id === id);

    if (!appointment) return;

    if (
      appointment.status === 'Canceled' ||
      appointment.status === 'Completed'
    ) {
      pushToast(
        'Cannot change status',
        `${appointment.status} appointments cannot be reopened.`,
      );
      return;
    }

    if (busyIds.includes(id)) return;

    const oldStatus = appointment.status;

    setAppointmentBusy(id, true);

    setAppointments((previous) =>
      previous.map((item) =>
        item.id === id ? { ...item, status: newStatus } : item,
      ),
    );

    try {
      const response = await fetch(
        `${API_BASE}/api/service-appointments/${id}`,
        getRequestOptions({
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status: newStatus }),
        }),
      );

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          getErrorMessage(body, `Status update failed (${response.status})`),
        );
      }

      const updated = extractUpdated(body);

      setAppointments((previous) =>
        previous.map((item) => {
          if (item.id !== id) return item;

          const normalized = normalizeAppointment({
            ...item.raw,
            ...updated,
            _id: id,
          });

          return {
            ...item,
            ...normalized,
            status: updated.status || newStatus,
          };
        }),
      );

      pushToast('Status updated', `Appointment #${id} is now ${newStatus}.`);
    } catch (err) {
      console.error('changeStatusRemote:', err);

      setAppointments((previous) =>
        previous.map((item) =>
          item.id === id ? { ...item, status: oldStatus } : item,
        ),
      );

      pushToast('Update failed', err.message || 'Failed to update status');
    } finally {
      setAppointmentBusy(id, false);
    }
  }

  /* ADMIN PAYMENT STATUS UPDATE */

  async function changePaymentStatusRemote(id, newPaymentStatus) {
    const appointment = appointments.find((item) => item.id === id);

    if (!appointment || busyIds.includes(id)) return;

    if (appointment.paymentMethod !== 'Cash') {
      pushToast(
        'Not allowed',
        'Online payment can only be updated through Razorpay verification.',
      );
      return;
    }

    const oldPaymentStatus = appointment.paymentStatus;

    setAppointmentBusy(id, true);

    setAppointments((previous) =>
      previous.map((item) =>
        item.id === id ? { ...item, paymentStatus: newPaymentStatus } : item,
      ),
    );

    try {
      const response = await fetch(
        `${API_BASE}/api/service-appointments/${id}`,
        getRequestOptions({
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            paymentStatus: newPaymentStatus,
          }),
        }),
      );

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          getErrorMessage(body, `Payment update failed (${response.status})`),
        );
      }

      const updated = extractUpdated(body);

      setAppointments((previous) =>
        previous.map((item) =>
          item.id === id
            ? {
                ...item,
                paymentStatus:
                  updated.payment?.status ||
                  updated.paymentStatus ||
                  newPaymentStatus,
                raw: {
                  ...item.raw,
                  ...updated,
                },
              }
            : item,
        ),
      );

      pushToast(
        'Payment updated',
        `Payment status changed to ${newPaymentStatus}.`,
      );
    } catch (err) {
      console.error('changePaymentStatusRemote:', err);

      setAppointments((previous) =>
        previous.map((item) =>
          item.id === id ? { ...item, paymentStatus: oldPaymentStatus } : item,
        ),
      );

      pushToast(
        'Payment update failed',
        err.message || 'Failed to update payment status.',
      );
    } finally {
      setAppointmentBusy(id, false);
    }
  }

  /*  RESCHEDULE  */

  async function rescheduleRemote(id, dateString, time24) {
    const appointment = appointments.find((item) => item.id === id);

    if (!appointment) return;
    if (busyIds.includes(id)) return;

    if (!isValidFutureDateTime(dateString, time24)) {
      pushToast(
        'Invalid appointment time',
        'Please select a future date and time.',
      );
      return;
    }

    const [hour24, minute] = time24.split(':').map(Number);
    const timeString = timePartsTo12HourString(hour24, minute);

    setAppointmentBusy(id, true);

    try {
      const response = await fetch(
        `${API_BASE}/api/service-appointments/${id}`,
        getRequestOptions({
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            rescheduledTo: {
              date: dateString,
              time: timeString,
            },
            status: 'Rescheduled',
          }),
        }),
      );

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          getErrorMessage(body, `Reschedule failed (${response.status})`),
        );
      }

      const updated = extractUpdated(body);

      const finalDate =
        updated.rescheduledTo?.date || updated.date || dateString;

      const finalTime =
        updated.rescheduledTo?.time || updated.time || timeString;

      const parsed = parseTimeToParts(finalTime);

      setAppointments((previous) =>
        previous.map((item) =>
          item.id === id
            ? {
                ...item,
                date: finalDate,
                hour: parsed.hour,
                minute: parsed.minute,
                ampm: parsed.ampm,
                status: updated.status || 'Rescheduled',
                raw: {
                  ...item.raw,
                  ...updated,
                  date: finalDate,
                  time: finalTime,
                },
              }
            : item,
        ),
      );

      pushToast(
        'Rescheduled',
        `Appointment #${id} moved to ${formatDateNice(
          finalDate,
        )} ${finalTime}.`,
      );
    } catch (err) {
      console.error('rescheduleRemote:', err);

      pushToast(
        'Reschedule failed',
        err.message || 'Failed to reschedule appointment',
      );

      await fetchAppointments();
    } finally {
      setAppointmentBusy(id, false);
    }
  }

  /* ADMIN CANCEL APPOINTMENT */

  async function cancelRemote(id) {
    const appointment = appointments.find((item) => item.id === id);

    if (!appointment || busyIds.includes(id)) return;

    if (
      appointment.status === 'Completed' ||
      appointment.status === 'Canceled'
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Mark the appointment for ${appointment.patientName} on ${formatDateNice(
        appointment.date,
      )} as CANCELED?`,
    );

    if (!confirmed) return;

    setAppointmentBusy(id, true);

    try {
      const response = await fetch(
        `${API_BASE}/api/service-appointments/${id}`,
        getRequestOptions({
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            status: 'Canceled',
          }),
        }),
      );

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          getErrorMessage(body, `Cancel failed (${response.status})`),
        );
      }

      const updated = extractUpdated(body);

      setAppointments((previous) =>
        previous.map((item) =>
          item.id === id
            ? {
                ...item,
                status: updated.status || 'Canceled',
                raw: {
                  ...item.raw,
                  ...updated,
                },
              }
            : item,
        ),
      );

      pushToast('Canceled', `Appointment #${id} has been canceled.`);
    } catch (err) {
      console.error('cancelRemote:', err);

      pushToast('Cancel failed', err.message || 'Failed to cancel appointment');

      await fetchAppointments();
    } finally {
      setAppointmentBusy(id, false);
    }
  }

  /*  FILTERING AND SORTING  */

  const filtered = useMemo(() => {
    const query = debouncedSearch.toLowerCase();

    return appointments
      .filter((appointment) => {
        if (!query) return true;

        return (
          (appointment.patientName || '').toLowerCase().includes(query) ||
          (appointment.serviceName || '').toLowerCase().includes(query) ||
          (appointment.mobile || '').includes(query)
        );
      })
      .filter((appointment) =>
        statusFilter ? appointment.status === statusFilter : true,
      );
  }, [appointments, debouncedSearch, statusFilter]);

  // Upcoming appointments first.
  const displayList = useMemo(() => {
    return [...filtered].sort((a, b) => getTimestamp(a) - getTimestamp(b));
  }, [filtered]);

  /*  JSX  */

  return (
    <div className={serviceAppointmentsStyles.container}>
      <header className={serviceAppointmentsStyles.headerContainer}>
        <div className={serviceAppointmentsStyles.headerTitleContainer}>
          <h1 className={serviceAppointmentsStyles.headerTitle}>
            Appointments
          </h1>

          <p className={serviceAppointmentsStyles.headerSubtitle}>
            Manage patient bookings - quick search & status controls
          </p>
        </div>

        <div className={serviceAppointmentsStyles.searchContainer}>
          <div className={serviceAppointmentsStyles.searchInputWrapper}>
            <label className={serviceAppointmentsStyles.searchLabel}>
              <span className="sr-only">Search Appointments</span>

              <div className="flex items-center gap-2 relative w-full">
                <div className={serviceAppointmentsStyles.searchIconContainer}>
                  <SearchIcon
                    className={serviceAppointmentsStyles.searchIcon}
                  />
                </div>

                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by patients or service..."
                  className={serviceAppointmentsStyles.searchInput}
                />

                {search && (
                  <button
                    type="button"
                    className={serviceAppointmentsStyles.clearSearchButton}
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                  >
                    <XIcon
                      className={serviceAppointmentsStyles.clearSearchIcon}
                    />
                  </button>
                )}
              </div>
            </label>

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className={serviceAppointmentsStyles.statusFilterSelect}
              title="Filter by status"
            >
              <option value="">All</option>
              <option value="Pending">Pending</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Rescheduled">Rescheduled</option>
              <option value="Completed">Completed</option>
              <option value="Canceled">Canceled</option>
            </select>
          </div>

          <div className={serviceAppointmentsStyles.searchInfo}>
            <div>
              {displayList.length} result
              {displayList.length !== 1 ? 's' : ''}
            </div>

            <div>
              <button
                type="button"
                onClick={fetchAppointments}
                disabled={loading}
                className={serviceAppointmentsStyles.refreshButton}
              >
                {loading ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>
          </div>
        </div>
      </header>

      {loading ? (
        <div className={serviceAppointmentsStyles.loadingContainer}>
          <Loader className="animate-spin" />
          Loading appointments...
        </div>
      ) : error ? (
        <div className={serviceAppointmentsStyles.errorContainer}>
          {error}

          <button
            type="button"
            onClick={fetchAppointments}
            className="ml-3 underline"
          >
            Try again
          </button>
        </div>
      ) : (
        <div className={serviceAppointmentsStyles.gridContainer}>
          {displayList.length === 0 ? (
            <div className={serviceAppointmentsStyles.noResultsContainer}>
              <div className={serviceAppointmentsStyles.noResultsIcon}>
                <SearchIcon />
              </div>

              <div className={serviceAppointmentsStyles.noResultsText}>
                No appointments match your search
              </div>

              <div className={serviceAppointmentsStyles.noResultsSubtext}>
                Try a different patient name or service
              </div>
            </div>
          ) : (
            displayList.map((appointment) => {
              const isLocked =
                appointment.status === 'Canceled' ||
                appointment.status === 'Completed';

              const isBusy = busyIds.includes(appointment.id);

              return (
                <article
                  key={appointment.id}
                  className={serviceAppointmentsStyles.article}
                >
                  <div className={serviceAppointmentsStyles.cardInner}>
                    <div>
                      <div className={serviceAppointmentsStyles.cardHeader}>
                        <div
                          className={
                            serviceAppointmentsStyles.patientInfoContainer
                          }
                        >
                          <div
                            className={serviceAppointmentsStyles.patientAvatar}
                          >
                            <User
                              className={
                                serviceAppointmentsStyles.patientAvatarIcon
                              }
                            />
                          </div>

                          <div>
                            <div
                              className={serviceAppointmentsStyles.patientName}
                            >
                              {appointment.patientName}
                            </div>

                            <div
                              className={
                                serviceAppointmentsStyles.patientDetails
                              }
                            >
                              {appointment.gender} • {appointment.age} yrs
                            </div>
                          </div>
                        </div>

                        <div
                          className={serviceAppointmentsStyles.statusContainer}
                        >
                          <StatusBadge status={appointment.status} />

                          <div className="mt-1">
                            <StatusSelect
                              appointment={appointment}
                              onChange={(status) =>
                                changeStatusRemote(appointment.id, status)
                              }
                              disabled={isBusy}
                            />
                          </div>
                        </div>
                      </div>

                      <div
                        className={serviceAppointmentsStyles.detailsContainer}
                      >
                        <div className="mb-3">
                          <PaymentBadge
                            method={appointment.paymentMethod}
                            status={appointment.paymentStatus}
                          />
                        </div>

                        <div className="mb-4 rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800/60">
                          <PaymentStatusSelect
                            appointment={appointment}
                            onChange={(status) =>
                              changePaymentStatusRemote(appointment.id, status)
                            }
                            disabled={isBusy}
                          />
                        </div>

                        <div className={serviceAppointmentsStyles.detailItem}>
                          <Phone
                            className={serviceAppointmentsStyles.detailIcon}
                          />

                          <span
                            className={serviceAppointmentsStyles.detailText}
                          >
                            {appointment.mobile || 'Not provided'}
                          </span>
                        </div>

                        <div className={serviceAppointmentsStyles.detailItem}>
                          <BadgeIndianRupee
                            className={serviceAppointmentsStyles.detailIcon}
                          />

                          <span className={serviceAppointmentsStyles.feesText}>
                            Fees: ₹{appointment.fees}
                          </span>
                        </div>

                        <div className={serviceAppointmentsStyles.detailItem}>
                          <Calendar
                            className={serviceAppointmentsStyles.detailIcon}
                          />

                          <span
                            className={serviceAppointmentsStyles.detailText}
                          >
                            Date: {formatDateNice(appointment.date)}
                          </span>
                        </div>

                        <div className={serviceAppointmentsStyles.detailItem}>
                          <Clock
                            className={serviceAppointmentsStyles.detailIcon}
                          />

                          <span
                            className={serviceAppointmentsStyles.detailText}
                          >
                            Time: {formatTimeDisplay(appointment)}
                          </span>
                        </div>

                        <div className={serviceAppointmentsStyles.serviceText}>
                          Service:{' '}
                          <span
                            className={serviceAppointmentsStyles.serviceName}
                          >
                            {appointment.serviceName || 'Not specified'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className={serviceAppointmentsStyles.actionsContainer}>
                      <div
                        className={
                          serviceAppointmentsStyles.actionsInnerContainer
                        }
                      >
                        <div className="flex-1">
                          <RescheduleButton
                            appointment={appointment}
                            onReschedule={(date, time) =>
                              rescheduleRemote(appointment.id, date, time)
                            }
                            disabled={isBusy}
                          />
                        </div>

                        <div className="ml-3">
                          <button
                            type="button"
                            onClick={() => cancelRemote(appointment.id)}
                            disabled={isLocked || isBusy}
                            className={serviceAppointmentsStyles.cancelButton(
                              isLocked || isBusy,
                            )}
                            title={
                              isLocked ? 'Cannot cancel' : 'Cancel appointment'
                            }
                          >
                            {isBusy ? 'Please wait...' : 'Cancel'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      <Toast toasts={toasts} removeToast={removeToast} />

      <div className={serviceAppointmentsStyles.legendContainer}>
        <div className={serviceAppointmentsStyles.legendItem}>
          <div
            className={`${serviceAppointmentsStyles.legendDot} bg-amber-400`}
          />
          <span>Pending</span>
        </div>

        <div className={serviceAppointmentsStyles.legendItem}>
          <div
            className={`${serviceAppointmentsStyles.legendDot} bg-emerald-400`}
          />
          <span>Confirmed</span>
        </div>

        <div className={serviceAppointmentsStyles.legendItem}>
          <div
            className={`${serviceAppointmentsStyles.legendDot} bg-red-400`}
          />
          <span>Canceled</span>
        </div>

        <div className={serviceAppointmentsStyles.legendItem}>
          <div
            className={`${serviceAppointmentsStyles.legendDot} bg-sky-400`}
          />
          <span>Completed</span>
        </div>

        <div className={serviceAppointmentsStyles.legendItem}>
          <div
            className={`${serviceAppointmentsStyles.legendDot} bg-indigo-400`}
          />
          <span>Rescheduled</span>
        </div>
      </div>

      <style>{serviceAppointmentsStyles.animatedBorderStyle}</style>
    </div>
  );
};

export default ServiceAppointmentsPage;
