import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  appointmentPageStyles,
  cardStyles,
  badgeStyles,
  iconSize,
} from '../assets/dummyStyles';

import axios from 'axios';

import {
  Bell,
  CalendarDays,
  CheckCircle,
  Clock,
  CreditCard,
  Wallet,
  XCircle,
} from 'lucide-react';

import { useAuth } from '@clerk/react';
import toast, { Toaster } from 'react-hot-toast';

// API CONFIGURATION

const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

const API = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// HELPER FUNCTIONS

function pad(value) {
  return String(value ?? 0).padStart(2, '0');
}

function parseDateTime(dateStr, timeStr) {
  if (!dateStr || !timeStr) return null;

  const date = String(dateStr).trim();
  const time = String(timeStr).trim();

  const isoMatch = date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);

  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    const timeMatch = time.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);

    if (!timeMatch) return null;

    let hour = Number(timeMatch[1]);
    const minute = Number(timeMatch[2]);
    const ampm = timeMatch[3]?.toUpperCase();

    if (ampm === 'PM' && hour !== 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;

    if (
      Number(month) < 1 ||
      Number(month) > 12 ||
      Number(day) < 1 ||
      Number(day) > 31 ||
      hour > 23 ||
      minute > 59
    ) {
      return null;
    }

    const parsed = new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      hour,
      minute,
    );

    if (
      parsed.getFullYear() !== Number(year) ||
      parsed.getMonth() !== Number(month) - 1 ||
      parsed.getDate() !== Number(day)
    ) {
      return null;
    }

    return parsed;
  }

  const parts = date.split(/\s+/);

  if (parts.length === 3) {
    const [day, monthName, year] = parts;

    const months = {
      Jan: 0,
      Feb: 1,
      Mar: 2,
      Apr: 3,
      May: 4,
      Jun: 5,
      Jul: 6,
      Aug: 7,
      Sep: 8,
      Oct: 9,
      Nov: 10,
      Dec: 11,
    };

    const month =
      months[
        monthName.charAt(0).toUpperCase() + monthName.slice(1, 3).toLowerCase()
      ];

    if (month === undefined) return null;

    const timeMatch = time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);

    if (!timeMatch) return null;

    let hour = Number(timeMatch[1]);
    const minute = Number(timeMatch[2]);
    const ampm = timeMatch[3]?.toUpperCase();

    if (ampm === 'PM' && hour !== 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;

    const parsed = new Date(Number(year), month, Number(day), hour, minute);

    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const parsed = new Date(`${date} ${time}`);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toDateInputValue(date, time) {
  const parsed = parseDateTime(date, time);

  if (!parsed) return '';

  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(
    parsed.getDate(),
  )}`;
}

function toTimeInputValue(date, time) {
  const parsed = parseDateTime(date, time);

  if (!parsed) return '';

  return `${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
}

function getTodayDate() {
  const today = new Date();

  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(
    today.getDate(),
  )}`;
}

function getResponseArray(response) {
  const data = response?.data;

  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.appointments)) return data.appointments;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.results)) return data.results;

  return [];
}

function getPaymentMethod(payment) {
  const method = typeof payment === 'object' ? payment?.method : payment;

  return method === 'Online' ? 'Online' : 'Cash';
}

function getPaymentStatus(appointment) {
  return (
    appointment?.payment?.status || appointment?.paymentStatus || 'Pending'
  );
}

function getAppointmentFee(appointment) {
  return (
    appointment?.fees ??
    appointment?.payment?.amount ??
    appointment?.amount ??
    appointment?.price ??
    0
  );
}

function getAppointmentStatus(item) {
  if (item?.status) {
    return String(item.status);
  }

  if (item?.payment?.status === 'Paid' || item?.paymentStatus === 'Paid') {
    return 'Confirmed';
  }

  return 'Pending';
}

function normalizeRescheduled(rt) {
  if (!rt) return null;

  if (rt.date && rt.time) {
    return {
      date: rt.date,
      time: rt.time,
    };
  }

  if (
    rt.date &&
    (rt.hour !== undefined || rt.minute !== undefined || rt.ampm)
  ) {
    return {
      date: rt.date,
      time: `${rt.hour ?? 0}:${pad(rt.minute)} ${rt.ampm ?? ''}`.trim(),
    };
  }

  return {
    date: rt.date || rt.dateString || '',
    time:
      rt.time ||
      rt.timeString ||
      (rt.hour !== undefined
        ? `${rt.hour}:${pad(rt.minute)} ${rt.ampm || ''}`.trim()
        : ''),
  };
}

// PAYMENT BADGE

const PaymentBadge = ({ payment }) => {
  return payment === 'Online' ? (
    <span className={badgeStyles.paymentBadge.online}>
      <CreditCard className={iconSize.small} />
      Online
    </span>
  ) : (
    <span className={badgeStyles.paymentBadge.cash}>
      <Wallet className={iconSize.small} />
      Cash
    </span>
  );
};

// STATUS BADGE

const StatusBadge = ({ itemStatus }) => {
  if (itemStatus === 'Completed') {
    return (
      <span className={badgeStyles.statusBadge.completed}>
        <CheckCircle className={iconSize.small} />
        Completed
      </span>
    );
  }

  if (itemStatus === 'Confirmed') {
    return (
      <span className={badgeStyles.statusBadge.confirmed}>
        <Bell className={iconSize.small} />
        Confirmed
      </span>
    );
  }

  if (itemStatus === 'Pending') {
    return (
      <span className={badgeStyles.statusBadge.pending}>
        <Clock className={iconSize.small} />
        Pending
      </span>
    );
  }

  if (itemStatus === 'Canceled' || itemStatus === 'Cancelled') {
    return (
      <span className={badgeStyles.statusBadge.canceled}>
        <XCircle className={iconSize.small} />
        Canceled
      </span>
    );
  }

  return (
    <span className={badgeStyles.statusBadge.default}>
      <CalendarDays className={iconSize.small} />
      Rescheduled
    </span>
  );
};

// APPOINTMENT PAGE

const AppointmentPage = () => {
  const { isLoaded, isSignedIn, getToken } = useAuth();

  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [loadingServices, setLoadingServices] = useState(true);

  const [doctorAppts, setDoctorAppts] = useState([]);
  const [serviceAppts, setServiceAppts] = useState([]);

  const [doctorError, setDoctorError] = useState('');
  const [serviceError, setServiceError] = useState('');

  const [cancelingAppointmentId, setCancelingAppointmentId] = useState(null);

  // RESCHEDULE STATES

  const [editingAppointmentId, setEditingAppointmentId] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [reschedulingAppointmentId, setReschedulingAppointmentId] =
    useState(null);

  // AUTHENTICATED API REQUEST

  const getAuthHeaders = useCallback(async () => {
    const token = await getToken();

    if (!token) {
      throw new Error(
        'Authentication token unavailable. Please sign in again.',
      );
    }

    return {
      Authorization: `Bearer ${token}`,
    };
  }, [getToken]);

  // CANCEL DOCTOR APPOINTMENT

  const handleCancelAppointment = useCallback(
    async (appointmentId) => {
      if (!appointmentId) {
        toast.error('Invalid appointment ID.');
        return;
      }

      const confirmed = window.confirm(
        'Are you sure you want to cancel this appointment?',
      );

      if (!confirmed) return;

      try {
        setCancelingAppointmentId(appointmentId);

        const headers = await getAuthHeaders();

        const response = await API.post(
          `/api/appointments/${appointmentId}/cancel`,
          {},
          { headers },
        );

        const updatedAppointment = response?.data?.appointment;

        setDoctorAppts((currentAppointments) =>
          currentAppointments.map((appointment) => {
            const currentId = appointment._id || appointment.id;

            if (String(currentId) !== String(appointmentId)) {
              return appointment;
            }

            return {
              ...appointment,
              ...(updatedAppointment || {}),
              status: updatedAppointment?.status || 'Canceled',
            };
          }),
        );

        toast.success(
          response?.data?.message || 'Appointment canceled successfully.',
        );
      } catch (error) {
        console.error(
          'Failed to cancel appointment:',
          error?.response?.data || error.message,
        );

        toast.error(
          error?.response?.data?.message ||
            error.message ||
            'Unable to cancel appointment.',
        );
      } finally {
        setCancelingAppointmentId(null);
      }
    },
    [getAuthHeaders],
  );

  // OPEN RESCHEDULE FORM

  const handleOpenReschedule = useCallback((appointment) => {
    setEditingAppointmentId(appointment.id);

    setRescheduleDate(toDateInputValue(appointment.date, appointment.time));

    setRescheduleTime(toTimeInputValue(appointment.date, appointment.time));
  }, []);

  // CLOSE RESCHEDULE FORM

  const handleCloseReschedule = useCallback(() => {
    setEditingAppointmentId(null);
    setRescheduleDate('');
    setRescheduleTime('');
  }, []);

  // RESCHEDULE DOCTOR APPOINTMENT

  const handleRescheduleAppointment = useCallback(
    async (event, appointmentId) => {
      event.preventDefault();

      if (!appointmentId) {
        toast.error('Invalid appointment ID.');
        return;
      }

      if (!rescheduleDate || !rescheduleTime) {
        toast.error('Please select both date and time.');
        return;
      }

      if (rescheduleDate < getTodayDate()) {
        toast.error('Please select today or a future date.');
        return;
      }

      try {
        setReschedulingAppointmentId(appointmentId);

        const headers = await getAuthHeaders();

        const response = await API.put(
          `/api/appointments/${appointmentId}/reschedule`,
          {
            date: rescheduleDate,
            time: rescheduleTime,
          },
          { headers },
        );

        const updatedAppointment = response?.data?.appointment;

        setDoctorAppts((currentAppointments) =>
          currentAppointments.map((appointment) => {
            const currentId = appointment._id || appointment.id;

            if (String(currentId) !== String(appointmentId)) {
              return appointment;
            }

            return {
              ...appointment,
              ...(updatedAppointment || {}),
              date: updatedAppointment?.date || rescheduleDate,
              time: updatedAppointment?.time || rescheduleTime,
              status: updatedAppointment?.status || 'Rescheduled',
              rescheduledTo: updatedAppointment?.rescheduledTo || {
                date: rescheduleDate,
                time: rescheduleTime,
              },
            };
          }),
        );

        toast.success(
          response?.data?.message || 'Appointment rescheduled successfully.',
        );

        handleCloseReschedule();
      } catch (error) {
        console.error(
          'Failed to reschedule appointment:',
          error?.response?.data || error.message,
        );

        toast.error(
          error?.response?.data?.message ||
            error.message ||
            'Unable to reschedule appointment.',
        );
      } finally {
        setReschedulingAppointmentId(null);
      }
    },
    [getAuthHeaders, rescheduleDate, rescheduleTime, handleCloseReschedule],
  );

  // LOAD DOCTOR APPOINTMENTS

  const loadDoctorAppointments = useCallback(async () => {
    if (!isLoaded) return;

    if (!isSignedIn) {
      setDoctorAppts([]);
      setDoctorError('Please sign in to view your appointments.');
      setLoadingDoctors(false);
      return;
    }

    setLoadingDoctors(true);
    setDoctorError('');

    try {
      const headers = await getAuthHeaders();

      const response = await API.get('/api/appointments/me', {
        headers,
      });

      const appointments = getResponseArray(response);

      const doctors = appointments.filter((appointment) => {
        return (
          appointment.doctorId != null ||
          Boolean(appointment.doctorName) ||
          Boolean(appointment.speciality)
        );
      });

      setDoctorAppts(doctors);
    } catch (error) {
      console.error(
        'Failed to load doctor appointments:',
        error?.response?.data || error.message,
      );

      setDoctorAppts([]);

      setDoctorError(
        error?.response?.data?.message ||
          error.message ||
          'Failed to load doctor appointments.',
      );
    } finally {
      setLoadingDoctors(false);
    }
  }, [isLoaded, isSignedIn, getAuthHeaders]);

  // LOAD SERVICE APPOINTMENTS

  const loadServiceAppointments = useCallback(async () => {
    if (!isLoaded) return;

    if (!isSignedIn) {
      setServiceAppts([]);
      setServiceError('Please sign in to view your service bookings.');
      setLoadingServices(false);
      return;
    }

    setLoadingServices(true);
    setServiceError('');

    try {
      const headers = await getAuthHeaders();

      const response = await API.get('/api/service-appointments/me', {
        headers,
      });

      const appointments = getResponseArray(response);

      setServiceAppts(appointments);
    } catch (error) {
      console.error(
        'Failed to load service appointments:',
        error?.response?.data || error.message,
      );

      setServiceAppts([]);

      setServiceError(
        error?.response?.data?.message ||
          error.message ||
          'Failed to load service bookings.',
      );
    } finally {
      setLoadingServices(false);
    }
  }, [isLoaded, isSignedIn, getAuthHeaders]);

  // LOAD DATA WHEN AUTHENTICATION IS READY

  useEffect(() => {
    if (!isLoaded) return;

    if (!isSignedIn) {
      setDoctorAppts([]);
      setServiceAppts([]);
      setDoctorError('Please sign in to view your appointments.');
      setServiceError('Please sign in to view your service bookings.');
      setLoadingDoctors(false);
      setLoadingServices(false);
      return;
    }

    loadDoctorAppointments();
    loadServiceAppointments();
  }, [isLoaded, isSignedIn, loadDoctorAppointments, loadServiceAppointments]);

  // DOCTOR APPOINTMENT DATA

  const appointmentData = useMemo(() => {
    return doctorAppts.map((appointment) => {
      const doctorObj =
        typeof appointment.doctorId === 'object' && appointment.doctorId
          ? appointment.doctorId
          : {};

      const image =
        doctorObj.imageUrl ||
        doctorObj.image ||
        doctorObj.avatar ||
        appointment.doctorImage?.url ||
        (typeof appointment.doctorImage === 'string'
          ? appointment.doctorImage
          : '') ||
        '';

      const doctorName =
        doctorObj.name?.trim() ||
        appointment.doctorName?.trim() ||
        appointment.doctor?.trim() ||
        'Doctor';

      const patientName =
        appointment.patientName || appointment.patient || 'Patient';

      const specialization =
        doctorObj.specialization ||
        appointment.specialization ||
        appointment.speciality ||
        '';

      const experience = doctorObj.experience || appointment.experience || '';

      const date = appointment.date || '';

      let time = appointment.time || '';

      if (!time && appointment.hour !== undefined) {
        time = `${appointment.hour}:${pad(
          appointment.minute,
        )} ${appointment.ampm || ''}`.trim();
      }

      return {
        id: appointment._id || appointment.id,
        image,
        doctor: doctorName,
        patientName,
        specialization,
        experience,
        date,
        time,
        fees: getAppointmentFee(appointment),
        payment: getPaymentMethod(appointment.payment),
        paymentStatus: getPaymentStatus(appointment),
        status: getAppointmentStatus(appointment),
        rescheduledTo: normalizeRescheduled(
          appointment.rescheduledTo || {
            date: appointment.rescheduledDate,
            time: appointment.rescheduledTime,
          },
        ),
      };
    });
  }, [doctorAppts]);

  // SERVICE APPOINTMENT DATA

  const serviceData = useMemo(() => {
    return serviceAppts.map((appointment) => {
      const service =
        typeof appointment.serviceId === 'object' && appointment.serviceId
          ? appointment.serviceId
          : {};

      const image =
        service.imageUrl ||
        service.image ||
        service.imageSmall ||
        appointment.serviceImage?.url ||
        (typeof appointment.serviceImage === 'string'
          ? appointment.serviceImage
          : '') ||
        '';

      const name =
        appointment.serviceName || service.name || service.title || 'Service';

      const patientName =
        appointment.patientName || appointment.patient || 'Patient';

      const price =
        appointment.fees ??
        appointment.amount ??
        appointment.price ??
        service.price ??
        0;

      const date = appointment.date || '';

      let time = appointment.time || '';

      if (!time && appointment.hour !== undefined) {
        time = `${appointment.hour}:${pad(
          appointment.minute,
        )} ${appointment.ampm || ''}`.trim();
      }

      return {
        id: appointment._id || appointment.id,
        image,
        name,
        patientName,
        price,
        date,
        time,
        payment: getPaymentMethod(appointment.payment),
        paymentStatus: getPaymentStatus(appointment),
        status: getAppointmentStatus(appointment),
        rescheduledTo: normalizeRescheduled(appointment.rescheduledTo),
      };
    });
  }, [serviceAppts]);

  // AUTH LOADING STATE

  if (!isLoaded) {
    return (
      <div className={appointmentPageStyles.pageContainer}>
        <div className={appointmentPageStyles.maxWidthContainer}>
          <div className={appointmentPageStyles.loadingText}>
            Loading your account...
          </div>
        </div>
      </div>
    );
  }

  // UI

  return (
    <div className={appointmentPageStyles.pageContainer}>
      <Toaster position="top-right" />

      <div className={appointmentPageStyles.maxWidthContainer}>
        {/* DOCTOR APPOINTMENTS */}

        <h1 className={appointmentPageStyles.doctorTitle}>
          Your Doctor Appointments
        </h1>

        {loadingDoctors && (
          <div className={appointmentPageStyles.loadingText}>
            Loading Doctors...
          </div>
        )}

        {!loadingDoctors && doctorError && (
          <div className={appointmentPageStyles.emptyStateText}>
            {doctorError}
          </div>
        )}

        {!loadingDoctors && !doctorError && appointmentData.length === 0 && (
          <div className={appointmentPageStyles.emptyStateText}>
            No doctor appointments found.
          </div>
        )}

        <div className={appointmentPageStyles.doctorGrid}>
          {appointmentData.map((item) => {
            const isTerminalStatus = [
              'Completed',
              'Canceled',
              'Cancelled',
            ].includes(item.status);

            const isEditing = editingAppointmentId === item.id;
            const isRescheduling = reschedulingAppointmentId === item.id;

            return (
              <div key={item.id} className={cardStyles.doctorCard}>
                <div className={cardStyles.doctorImageContainer}>
                  <img
                    src={item.image || '/placeholder-doctor.png'}
                    alt={item.doctor}
                    className={cardStyles.image}
                    loading="lazy"
                  />
                </div>

                <h2 className={cardStyles.doctorCard}>{item.doctor}</h2>

                <div className={cardStyles.specialization}>
                  {item.specialization}{' '}
                  {item.experience ? `• ${item.experience}` : ''}
                </div>

                <p className={cardStyles.dateContainer}>
                  <CalendarDays className={iconSize.medium} />
                  {item.date}
                </p>

                <p className={cardStyles.timeContainer}>
                  <Clock className={iconSize.medium} />
                  {item.time}
                </p>

                <div className={cardStyles.badgesContainer}>
                  <PaymentBadge payment={item.payment} />
                  <StatusBadge itemStatus={item.status} />
                </div>

                <div className="mt-4 space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Appointment Fee</span>
                    <span className="font-semibold text-gray-900">
                      ₹{item.fees}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Payment Status</span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        item.paymentStatus === 'Paid'
                          ? 'bg-green-100 text-green-700'
                          : item.paymentStatus === 'Failed'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-yellow-100 text-yellow-700'
                      }`}
                    >
                      {item.paymentStatus}
                    </span>
                  </div>
                </div>

                {!isTerminalStatus && (
                  <div className="mt-4 space-y-2">
                    {!isEditing ? (
                      <button
                        type="button"
                        onClick={() => handleOpenReschedule(item)}
                        className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
                      >
                        Reschedule Appointment
                      </button>
                    ) : (
                      <form
                        onSubmit={(event) =>
                          handleRescheduleAppointment(event, item.id)
                        }
                        className="space-y-3 rounded-xl border border-gray-200 p-4"
                      >
                        <h3 className="text-sm font-semibold text-gray-800">
                          Choose New Appointment Time
                        </h3>

                        <div>
                          <label
                            htmlFor={`reschedule-date-${item.id}`}
                            className="mb-1 block text-sm font-medium text-gray-700"
                          >
                            New Date
                          </label>

                          <input
                            id={`reschedule-date-${item.id}`}
                            type="date"
                            value={rescheduleDate}
                            min={getTodayDate()}
                            onChange={(event) =>
                              setRescheduleDate(event.target.value)
                            }
                            required
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`reschedule-time-${item.id}`}
                            className="mb-1 block text-sm font-medium text-gray-700"
                          >
                            New Time
                          </label>

                          <input
                            id={`reschedule-time-${item.id}`}
                            type="time"
                            value={rescheduleTime}
                            onChange={(event) =>
                              setRescheduleTime(event.target.value)
                            }
                            required
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                          />
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={isRescheduling}
                            className="flex-1 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {isRescheduling ? 'Saving...' : 'Confirm'}
                          </button>

                          <button
                            type="button"
                            onClick={handleCloseReschedule}
                            disabled={isRescheduling}
                            className="flex-1 rounded-lg bg-gray-200 px-3 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-300 disabled:opacity-60"
                          >
                            Close
                          </button>
                        </div>
                      </form>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCancelAppointment(item.id)}
                      disabled={
                        cancelingAppointmentId === item.id || isRescheduling
                      }
                      className="w-full rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {cancelingAppointmentId === item.id
                        ? 'Canceling...'
                        : 'Cancel Appointment'}
                    </button>
                  </div>
                )}

                {item.status === 'Rescheduled' && item.rescheduledTo && (
                  <div className={cardStyles.rescheduledText}>
                    Rescheduled to{' '}
                    <span className={cardStyles.rescheduledSpan}>
                      {item.rescheduledTo.date} : {item.rescheduledTo.time}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* SERVICE BOOKINGS */}

        <h2 className={appointmentPageStyles.serviceTitle}>
          Your Booked Service
        </h2>

        {loadingServices && (
          <div className={appointmentPageStyles.serviceLoadingText}>
            Loading Service Bookings...
          </div>
        )}

        {!loadingServices && serviceError && (
          <div className={appointmentPageStyles.serviceEmptyStateText}>
            {serviceError}
          </div>
        )}

        {!loadingServices && !serviceError && serviceData.length === 0 && (
          <div className={appointmentPageStyles.serviceEmptyStateText}>
            No service bookings found.
          </div>
        )}

        <div className={appointmentPageStyles.serviceGrid}>
          {serviceData.map((service) => (
            <div key={service.id} className={cardStyles.serviceCard}>
              <div className={cardStyles.serviceImageContainer}>
                <img
                  src={service.image || '/placeholder-service.png'}
                  alt={service.name}
                  className={cardStyles.image}
                  loading="lazy"
                />
              </div>

              <h3 className={cardStyles.serviceName}>{service.name}</h3>

              <p className={cardStyles.price}>₹{service.price}</p>

              <p className={cardStyles.serviceDateContainer}>
                <CalendarDays className={iconSize.medium} />
                {service.date}
              </p>

              <p className={cardStyles.serviceTimeContainer}>
                <Clock className={iconSize.medium} />
                {service.time}
              </p>

              <div className={cardStyles.badgesContainer}>
                <PaymentBadge payment={service.payment} />
                <StatusBadge itemStatus={service.status} />
              </div>

              <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Payment Status</span>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      service.paymentStatus === 'Paid'
                        ? 'bg-green-100 text-green-700'
                        : service.paymentStatus === 'Failed'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-yellow-100 text-yellow-700'
                    }`}
                  >
                    {service.paymentStatus}
                  </span>
                </div>
              </div>

              {service.status === 'Rescheduled' && service.rescheduledTo && (
                <div className={cardStyles.serviceRescheduledText}>
                  Rescheduled to{' '}
                  <span className={cardStyles.rescheduledSpan}>
                    {service.rescheduledTo.date} : {service.rescheduledTo.time}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default AppointmentPage;
