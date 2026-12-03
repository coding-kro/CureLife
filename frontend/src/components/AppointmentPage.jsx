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

  // Format: YYYY-MM-DD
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

  // Format: DD Mon YYYY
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

  // Fallback for valid date strings
  const parsed = new Date(`${date} ${time}`);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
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
        payment: getPaymentMethod(appointment.payment),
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
          {appointmentData.map((item) => (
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

              {!['Completed', 'Canceled', 'Cancelled'].includes(
                item.status,
              ) && (
                <button
                  type="button"
                  onClick={() => handleCancelAppointment(item.id)}
                  disabled={cancelingAppointmentId === item.id}
                  className="mt-4 w-full rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {cancelingAppointmentId === item.id
                    ? 'Canceling...'
                    : 'Cancel Appointment'}
                </button>
              )}

              {item.status === 'Rescheduled' && item.rescheduledTo && (
                <div className={cardStyles.rescheduledText}>
                  Reschedule to{' '}
                  <span className={cardStyles.rescheduledSpan}>
                    {item.rescheduledTo.date} : {item.rescheduledTo.time}
                  </span>
                </div>
              )}
            </div>
          ))}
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
