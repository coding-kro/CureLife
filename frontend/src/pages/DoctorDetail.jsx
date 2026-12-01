import { useMemo, useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarCheck,
  MapPin,
  BadgeInfo,
  GraduationCap,
  Award,
  Clock,
  Star,
  Heart,
  Zap,
  Shield,
  Users,
  Phone,
} from 'lucide-react';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

import { useAuth, useUser } from '@clerk/react';
import { doctorDetailStyles } from '../assets/dummyStyles';

const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

/* DATE HELPERS */

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function parseScheduleDate(dateKey) {
  if (!dateKey) return null;

  // Handles YYYY-MM-DD and ISO date strings without UTC shifting.
  const match = String(dateKey).match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (!match) return null;

  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));

  if (Number.isNaN(date.getTime())) return null;

  return date;
}

function getScheduleDates(schedule) {
  if (!schedule || typeof schedule !== 'object' || Array.isArray(schedule)) {
    return [];
  }

  const todayKey = getLocalDateKey();

  return Object.keys(schedule)
    .filter((key) => key >= todayKey)
    .sort()
    .map(parseScheduleDate)
    .filter(Boolean);
}

function normalizePhoneTo10(phone) {
  if (!phone) return '';

  const digits = String(phone).replace(/\D/g, '');

  return digits.length <= 10 ? digits : digits.slice(-10);
}

/* RAZORPAY HELPERS */

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const existingScript = document.querySelector(
      `script[src="${RAZORPAY_SCRIPT_URL}"]`,
    );

    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(true), {
        once: true,
      });

      existingScript.addEventListener('error', () => resolve(false), {
        once: true,
      });

      return;
    }

    const script = document.createElement('script');

    script.src = RAZORPAY_SCRIPT_URL;
    script.async = true;

    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);

    document.body.appendChild(script);
  });
}

function openRazorpayCheckout(options) {
  return new Promise((resolve, reject) => {
    try {
      if (!window.Razorpay) {
        reject(new Error('Razorpay Checkout is not available.'));
        return;
      }

      const razorpay = new window.Razorpay({
        ...options,

        handler: (response) => {
          resolve({
            type: 'success',
            response,
          });
        },

        modal: {
          ondismiss: () => {
            resolve({
              type: 'dismissed',
            });
          },
        },
      });

      razorpay.on('payment.failed', (response) => {
        reject(
          new Error(
            response?.error?.description || 'Payment failed. Please try again.',
          ),
        );
      });

      razorpay.open();
    } catch (error) {
      reject(error);
    }
  });
}

/* MAIN COMPONENT */

export default function DoctorDetail() {
  const { id } = useParams();

  const [doctor, setDoctor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [isVisible, setIsVisible] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    age: '',
    mobile: '',
    gender: '',
    email: '',
  });

  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Clerk authentication
  const { getToken, isLoaded: authLoaded } = useAuth();
  const { isSignedIn, user, isLoaded: userLoaded } = useUser();

  /* INITIAL ANIMATION */

  useEffect(() => {
    setIsVisible(true);
  }, []);

  /* PREFILL PATIENT DETAILS FROM CLERK */

  useEffect(() => {
    if (!userLoaded || !user) return;

    const fullName =
      user.fullName || `${user.firstName || ''} ${user.lastName || ''}`.trim();

    const primaryPhone = user.primaryPhoneNumber?.phoneNumber;

    const secondaryPhone = user.phoneNumbers?.[0]?.phoneNumber || '';

    const phone = normalizePhoneTo10(primaryPhone || secondaryPhone);

    const email =
      user.primaryEmailAddress?.emailAddress ||
      user.emailAddresses?.[0]?.emailAddress ||
      '';

    setFormData((prev) => ({
      ...prev,
      name: prev.name || fullName || '',
      mobile: prev.mobile || phone,
      email: prev.email || email,
    }));
  }, [userLoaded, user]);

  /* FETCH DOCTOR */

  useEffect(() => {
    const controller = new AbortController();

    async function fetchDoctor() {
      setLoading(true);
      setError(null);
      setDoctor(null);

      try {
        const response = await fetch(`${API_BASE}/api/doctors/${id}`, {
          signal: controller.signal,
        });

        const body = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            body?.message ||
              body?.error ||
              `Failed to fetch doctor (${response.status})`,
          );
        }

        const doctorData = body?.data || body?.doctor || null;

        if (!doctorData) {
          throw new Error('Doctor details were not found.');
        }

        setDoctor(doctorData);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Failed to fetch doctor.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    if (id) {
      fetchDoctor();
    } else {
      setError('Invalid doctor ID.');
      setLoading(false);
    }

    return () => controller.abort();
  }, [id]);

  /* DERIVED DATA */

  const next7 = useMemo(
    () => getScheduleDates(doctor?.schedule),
    [doctor?.schedule],
  );

  const fee = Number(doctor?.fee ?? doctor?.fees ?? 0);

  const doctorAvailable = doctor
    ? doctor.availability
      ? String(doctor.availability).toLowerCase() === 'available'
      : doctor.available !== false
    : false;

  const doctorImage =
    doctor?.imageUrl ||
    (typeof doctor?.image === 'string' ? doctor.image : doctor?.image?.url) ||
    '/placeholder-doctor.jpg';

  const speciality =
    doctor?.specialization ||
    doctor?.speciality ||
    doctor?.specialityName ||
    'General';

  const doctorId = doctor?._id || doctor?.id;

  const slots = useMemo(() => {
    if (!selectedDate || !doctor?.schedule) return [];

    const key = getLocalDateKey(selectedDate);
    const dateSlots = doctor.schedule[key];

    return Array.isArray(dateSlots) ? dateSlots : [];
  }, [selectedDate, doctor?.schedule]);

  /* INPUT HANDLERS */

  const handleMobileChange = (value) => {
    const digits = value.replace(/\D/g, '').slice(0, 10);

    setFormData((prev) => ({
      ...prev,
      mobile: digits,
    }));
  };

  const handleMobilePaste = (event) => {
    event.preventDefault();

    const pasted = event.clipboardData.getData('text');
    const digits = pasted.replace(/\D/g, '').slice(0, 10);

    setFormData((prev) => ({
      ...prev,
      mobile: digits,
    }));
  };

  const handleDateSelection = (date) => {
    setSelectedDate(date);

    // A previously selected slot may not exist on the new date.
    setSelectedSlot('');
  };

  /* BOOKING HANDLER */

  const handleBooking = async () => {
    if (isSubmitting) return;

    // Doctor availability
    if (!doctorAvailable) {
      toast.error('This doctor is currently unavailable.', {
        position: 'top-center',
      });
      return;
    }

    // Patient details
    const patientName = formData.name.trim();
    const age = Number(formData.age);
    const mobileDigits = formData.mobile.replace(/\D/g, '');

    if (!patientName || !formData.age || !mobileDigits || !formData.gender) {
      toast.error('Please fill all required patient details.', {
        position: 'top-center',
      });
      return;
    }

    if (!Number.isInteger(age) || age < 0 || age > 120) {
      toast.error('Please enter a valid age between 0 and 120.', {
        position: 'top-center',
      });
      return;
    }

    if (mobileDigits.length !== 10) {
      toast.error('Mobile number must be exactly 10 digits.', {
        position: 'top-center',
      });
      return;
    }

    if (!selectedDate || !selectedSlot || !doctorId) {
      toast.error('Please select a date and time slot.', {
        position: 'top-center',
      });
      return;
    }

    if (!authLoaded || !userLoaded) {
      toast.error('Authentication is still loading. Please try again.', {
        position: 'top-center',
      });
      return;
    }

    if (!isSignedIn) {
      toast.error('Please sign in before booking an appointment.', {
        position: 'top-center',
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const token = await getToken();

      if (!token) {
        throw new Error('Unable to obtain your authentication token.');
      }

      const dateISO = getLocalDateKey(selectedDate);

      /*
       * IMPORTANT:
       * The backend gets the actual consultation fee from the
       * doctor database. The frontend fee is only for display.
       */
      const payload = {
        doctorId,
        patientName,
        mobile: mobileDigits,
        age,
        gender: formData.gender,
        date: dateISO,
        time: selectedSlot,
        paymentMethod,
      };

      /* STEP 1: CREATE APPOINTMENT  */

      const response = await fetch(`${API_BASE}/api/appointments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          body?.message ||
            body?.error ||
            `Appointment booking failed (${response.status}).`,
        );
      }

      const appointment = body?.appointment;

      if (!appointment) {
        throw new Error('The server did not return appointment details.');
      }

      /* STEP 2: FREE APPOINTMENT */

      if (
        Number(appointment.fees ?? appointment.amount ?? fee) === 0 ||
        appointment.paymentStatus === 'Paid'
      ) {
        toast.success('Your appointment has been confirmed!', {
          position: 'top-center',
          autoClose: 1800,
        });

        window.location.assign('/appointments?payment_status=Paid');

        return;
      }

      /* STEP 3: CASH PAYMENT */

      if (paymentMethod === 'Cash') {
        toast.success('Appointment request submitted! Payment is pending.', {
          position: 'top-center',
          autoClose: 2000,
        });

        window.location.assign('/appointments?payment_status=Pending');

        return;
      }

      /* STEP 4: ONLINE PAYMENT - CHECK RAZORPAY DATA  */

      if (!body?.keyId || !body?.order?.id) {
        throw new Error(
          body?.message ||
            'Razorpay order details were not returned by the server.',
        );
      }

      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded || !window.Razorpay) {
        throw new Error(
          'Unable to load Razorpay Checkout. Please check your internet connection.',
        );
      }

      /* STEP 5: OPEN RAZORPAY CHECKOUT */

      const checkoutResult = await openRazorpayCheckout({
        key: body.keyId,
        amount: body.order.amount,
        currency: body.order.currency || 'INR',
        name: 'CureLife',
        description: `Appointment with ${doctor.name}`,
        order_id: body.order.id,

        prefill: {
          name: patientName,
          email: formData.email.trim(),
          contact: mobileDigits,
        },

        notes: {
          appointmentId: appointment._id || appointment.id || '',
          doctorName: doctor.name || '',
        },

        theme: {
          color: '#0d9488',
        },
      });

      if (checkoutResult.type === 'dismissed') {
        toast.info(
          'Payment window closed. Your appointment is still pending payment.',
          {
            position: 'top-center',
            autoClose: 3000,
          },
        );

        return;
      }

      /* STEP 6: VERIFY PAYMENT ON BACKEND */

      // Get a fresh Clerk session token after Razorpay checkout.
      const freshToken = await getToken({ skipCache: true });

      if (!freshToken) {
        throw new Error(
          'Your login session could not be refreshed. Please sign in again.',
        );
      }

      const paymentResponse = checkoutResult.response;

      const verificationResponse = await fetch(
        `${API_BASE}/api/appointments/confirm`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${freshToken}`,
          },
          body: JSON.stringify({
            razorpay_order_id: paymentResponse.razorpay_order_id,
            razorpay_payment_id: paymentResponse.razorpay_payment_id,
            razorpay_signature: paymentResponse.razorpay_signature,
          }),
        },
      );

      const verificationBody = await verificationResponse
        .json()
        .catch(() => ({}));

      if (!verificationResponse.ok || !verificationBody.success) {
        throw new Error(
          verificationBody?.message ||
            verificationBody?.error ||
            'Payment verification failed. Please contact support if money was deducted.',
        );
      }

      /* STEP 7: PAYMENT VERIFIED */

      toast.success('Payment successful! Appointment confirmed.', {
        position: 'top-center',
        autoClose: 1800,
      });

      window.location.assign('/appointments?payment_status=Paid');
    } catch (err) {
      console.error('Appointment booking error:', err);

      toast.error(err?.message || 'Something went wrong while booking.', {
        position: 'top-center',
        autoClose: 3500,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  /* LOADING STATE  */

  if (loading) {
    return (
      <div className={doctorDetailStyles.loadingContainer}>
        <ToastContainer />
        <div>Loading doctor...</div>
      </div>
    );
  }

  /* ERROR STATE */

  if (error) {
    return (
      <div className={doctorDetailStyles.errorContainer}>
        <ToastContainer />

        <div className={doctorDetailStyles.errorContent}>
          <div className={doctorDetailStyles.errorText}>Error</div>

          <div className={doctorDetailStyles.errorMessage}>{error}</div>

          <Link to="/doctors" className={doctorDetailStyles.backButton}>
            <ArrowLeft size={20} />
            Back to Doctors
          </Link>
        </div>
      </div>
    );
  }

  /* NOT FOUND STATE */

  if (!doctor) {
    return (
      <div className={doctorDetailStyles.notFoundContainer}>
        <ToastContainer />

        <div className={doctorDetailStyles.notFoundContent}>
          <div className={doctorDetailStyles.notFoundEmoji}>😷</div>

          <h1 className={doctorDetailStyles.notFoundTitle}>Doctor Not Found</h1>

          <Link to="/doctors" className={doctorDetailStyles.backButton}>
            <ArrowLeft size={20} />
            Back to Doctors
          </Link>
        </div>
      </div>
    );
  }

  /*  MAIN UI */

  return (
    <div className={doctorDetailStyles.pageContainer}>
      <ToastContainer />

      {/* HEADER */}

      <div className={doctorDetailStyles.headerContainer}>
        <div className={doctorDetailStyles.headerContent}>
          <div className={doctorDetailStyles.headerFlex}>
            <Link to="/doctors" className={doctorDetailStyles.headerBackButton}>
              <ArrowLeft size={18} />

              <span className={doctorDetailStyles.headerBackButtonText}>
                Back
              </span>
            </Link>

            <div className="flex items-center gap-3">
              <h1 className={doctorDetailStyles.headerTitle}>Doctor Profile</h1>
            </div>

            <div className={doctorDetailStyles.headerRatingContainer}>
              <Star className={doctorDetailStyles.headerRatingIcon} size={18} />

              <span className={doctorDetailStyles.headerRatingText}>
                {doctor.rating ?? 'New'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div
        className={`${doctorDetailStyles.mainContent} ${
          isVisible
            ? doctorDetailStyles.visibleState
            : doctorDetailStyles.hiddenState
        }`}
      >
        {/* DOCTOR PROFILE */}

        <div className={doctorDetailStyles.profileCard}>
          <div className={doctorDetailStyles.profileGrid}>
            {/* LEFT COLUMN */}

            <div className={doctorDetailStyles.leftColumn}>
              <div className={doctorDetailStyles.avatarContainer}>
                <div className={doctorDetailStyles.avatarGlow}></div>

                <img
                  src={doctorImage}
                  alt={doctor.name || 'Doctor'}
                  className={doctorDetailStyles.avatarImage}
                  style={{ objectPosition: 'center' }}
                  onError={(event) => {
                    event.currentTarget.src = '/placeholder-doctor.jpg';
                  }}
                />
              </div>

              <div className={doctorDetailStyles.statsGrid}>
                <div className={doctorDetailStyles.statBox}>
                  <Heart
                    className={`${doctorDetailStyles.statIcon} ${doctorDetailStyles.heartIcon}`}
                  />

                  <div className={doctorDetailStyles.statValue}>
                    {doctor.success ?? 0}%
                  </div>

                  <div className={doctorDetailStyles.statLabel}>Success</div>
                </div>

                <div className={doctorDetailStyles.statBox}>
                  <Award
                    className={`${doctorDetailStyles.statIcon} ${doctorDetailStyles.awardIcon}`}
                  />

                  <div className={doctorDetailStyles.statValue}>
                    {doctor.experience ?? 0} Years
                  </div>

                  <div className={doctorDetailStyles.statLabel}>Experience</div>
                </div>

                <div className={doctorDetailStyles.statBox}>
                  <Users
                    className={`${doctorDetailStyles.statIcon} ${doctorDetailStyles.usersIcon}`}
                  />

                  <div className={doctorDetailStyles.statValue}>
                    {doctor.patients ?? 0}
                  </div>

                  <div className={doctorDetailStyles.statLabel}>Patients</div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN */}

            <div className={doctorDetailStyles.rightColumn}>
              <div className="space-y-3">
                <h1 className={doctorDetailStyles.doctorName}>{doctor.name}</h1>

                <div className={doctorDetailStyles.specializationBadge}>
                  <Zap className={doctorDetailStyles.badgeIcon} />

                  {speciality}
                </div>
              </div>

              <div className={doctorDetailStyles.infoGrid}>
                <div className={doctorDetailStyles.infoItem}>
                  <GraduationCap className={doctorDetailStyles.infoIcon} />

                  <div>
                    <div className={doctorDetailStyles.infoLabel}>
                      Qualifications
                    </div>

                    <div className={doctorDetailStyles.infoValue}>
                      {doctor.qualifications || 'Not specified'}
                    </div>
                  </div>
                </div>

                <div className={doctorDetailStyles.infoItem}>
                  <MapPin className={doctorDetailStyles.infoIcon} />

                  <div>
                    <div className={doctorDetailStyles.infoLabel}>Location</div>

                    <div className={doctorDetailStyles.infoValue}>
                      {doctor.location || 'Not specified'}
                    </div>
                  </div>
                </div>

                <div className={doctorDetailStyles.infoItem}>
                  <Clock className={doctorDetailStyles.infoIcon} />

                  <div>
                    <div className={doctorDetailStyles.infoLabel}>
                      Consultation Fee
                    </div>

                    <div className={doctorDetailStyles.feeValue}>₹{fee}</div>
                  </div>
                </div>

                <div className={doctorDetailStyles.infoItem}>
                  <Shield className={doctorDetailStyles.infoIcon} />

                  <div>
                    <div className={doctorDetailStyles.infoLabel}>
                      Availability
                    </div>

                    <div className={doctorDetailStyles.infoValue}>
                      {doctorAvailable ? 'Available' : 'Unavailable'}
                    </div>
                  </div>
                </div>
              </div>

              <div className={doctorDetailStyles.aboutContainer}>
                <div className={doctorDetailStyles.aboutHeader}>
                  <BadgeInfo className={doctorDetailStyles.aboutIcon} />

                  <h3 className={doctorDetailStyles.aboutTitle}>
                    About Doctor
                  </h3>
                </div>

                <p className={doctorDetailStyles.aboutText}>
                  {doctor.about || doctor.bio || 'No information available.'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* APPOINTMENT SECTION */}

        <div className={doctorDetailStyles.appointmentContainer}>
          <div className={doctorDetailStyles.appointmentContent}>
            <div className={doctorDetailStyles.appointmentHeader}>
              <CalendarCheck className={doctorDetailStyles.appointmentIcon} />

              <h2 className={doctorDetailStyles.appointmentTitle}>
                Book Your Appointment
              </h2>
            </div>

            {!doctorAvailable && (
              <p className="mb-5 rounded-xl bg-red-50 p-4 text-sm font-medium text-red-700">
                This doctor is currently unavailable for appointments.
              </p>
            )}

            <div className={doctorDetailStyles.appointmentGrid}>
              {/* LEFT COLUMN */}

              <div className={doctorDetailStyles.dateSection}>
                <h3 className={doctorDetailStyles.dateTitle}>
                  <CalendarCheck className={doctorDetailStyles.dateTitleIcon} />
                  Select Date
                </h3>

                <div className={doctorDetailStyles.dateScrollContainer}>
                  <div className={doctorDetailStyles.dateButtonsContainer}>
                    {next7.length === 0 && (
                      <p className="text-sm text-gray-500">
                        No upcoming dates are available.
                      </p>
                    )}

                    {next7.map((date) => {
                      const isSelected =
                        selectedDate &&
                        getLocalDateKey(selectedDate) === getLocalDateKey(date);

                      return (
                        <button
                          key={getLocalDateKey(date)}
                          type="button"
                          disabled={!doctorAvailable}
                          onClick={() => handleDateSelection(date)}
                          className={`${doctorDetailStyles.dateButton} ${
                            isSelected
                              ? doctorDetailStyles.dateButtonSelected
                              : doctorDetailStyles.dateButtonUnselected
                          }`}
                        >
                          <div className={doctorDetailStyles.dateContent}>
                            <div className={doctorDetailStyles.dateWeekday}>
                              {date.toLocaleDateString('en-US', {
                                weekday: 'short',
                              })}
                            </div>

                            <div className={doctorDetailStyles.dateDay}>
                              {date.getDate()}
                            </div>

                            <div className={doctorDetailStyles.dateMonth}>
                              {date.toLocaleDateString('en-US', {
                                month: 'short',
                              })}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* PATIENT FORM */}

                <div className={doctorDetailStyles.patientForm}>
                  <h3 className={doctorDetailStyles.patientFormTitle}>
                    Patient Details
                  </h3>

                  <div className={doctorDetailStyles.patientFormGrid}>
                    <input
                      type="text"
                      placeholder="Full Name"
                      autoComplete="name"
                      className={doctorDetailStyles.formInput}
                      value={formData.name}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          name: event.target.value,
                        }))
                      }
                    />

                    <input
                      type="number"
                      min="0"
                      max="120"
                      placeholder="Age"
                      className={doctorDetailStyles.formInput}
                      value={formData.age}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          age: event.target.value,
                        }))
                      }
                    />

                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      autoComplete="tel"
                      placeholder="Mobile Number (10 digits)"
                      className={doctorDetailStyles.formInput}
                      value={formData.mobile}
                      onChange={(event) =>
                        handleMobileChange(event.target.value)
                      }
                      onPaste={handleMobilePaste}
                    />

                    <select
                      className={doctorDetailStyles.formSelect}
                      value={formData.gender}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          gender: event.target.value,
                        }))
                      }
                    >
                      <option value="">Gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>

                    <input
                      type="email"
                      placeholder="Email (optional - for receipts)"
                      autoComplete="email"
                      className={doctorDetailStyles.emailInput}
                      value={formData.email}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          email: event.target.value,
                        }))
                      }
                    />
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN */}

              <div className={doctorDetailStyles.timeSlotsSection}>
                <h3 className={doctorDetailStyles.timeSlotsTitle}>
                  <Clock className={doctorDetailStyles.timeSlotsIcon} />
                  Available Time Slots
                </h3>

                <div className={doctorDetailStyles.timeSlotsContainer}>
                  {slots.length === 0 && (
                    <p className={doctorDetailStyles.noSlotsMessage}>
                      No time slots for this date.
                    </p>
                  )}

                  {slots.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      disabled={!doctorAvailable}
                      onClick={() => setSelectedSlot(slot)}
                      className={`${doctorDetailStyles.timeSlotButton} ${
                        selectedSlot === slot
                          ? doctorDetailStyles.timeSlotButtonSelected
                          : doctorDetailStyles.timeSlotButtonUnselected
                      }`}
                    >
                      <div className={doctorDetailStyles.timeSlotContent}>
                        <Clock className={doctorDetailStyles.timeSlotIcon} />

                        <span>{slot}</span>
                      </div>
                    </button>
                  ))}
                </div>

                {/* BOOKING SUMMARY */}

                <div className={doctorDetailStyles.summaryContainer}>
                  <div className={doctorDetailStyles.summaryItem}>
                    <div className={doctorDetailStyles.summaryRow}>
                      <span className={doctorDetailStyles.summaryLabel}>
                        Selected Doctor:
                      </span>

                      <span className={doctorDetailStyles.summaryValue}>
                        {doctor.name || '—'}
                      </span>
                    </div>

                    <div className={doctorDetailStyles.summaryRow}>
                      <span className={doctorDetailStyles.summaryLabel}>
                        Doctor Speciality:
                      </span>

                      <span className={doctorDetailStyles.summaryValue}>
                        {speciality}
                      </span>
                    </div>

                    <div className={doctorDetailStyles.summaryRow}>
                      <span className={doctorDetailStyles.summaryLabel}>
                        Selected Date:
                      </span>

                      <span className={doctorDetailStyles.summaryValue}>
                        {selectedDate
                          ? selectedDate.toLocaleDateString('en-US', {
                              weekday: 'long',
                              year: 'numeric',
                              month: 'long',
                              day: 'numeric',
                            })
                          : 'Not selected'}
                      </span>
                    </div>

                    <div className={doctorDetailStyles.summaryRow}>
                      <span className={doctorDetailStyles.summaryLabel}>
                        Selected Time:
                      </span>

                      <span className={doctorDetailStyles.summaryValue}>
                        {selectedSlot || 'Not selected'}
                      </span>
                    </div>

                    <div className={doctorDetailStyles.summaryRow}>
                      <span className={doctorDetailStyles.summaryLabel}>
                        Consultation Fee:
                      </span>

                      <span className={doctorDetailStyles.feeDisplay}>
                        ₹{fee}
                      </span>
                    </div>
                  </div>

                  {/* PAYMENT METHOD */}

                  <div className={doctorDetailStyles.paymentContainer}>
                    <label className={doctorDetailStyles.paymentLabel}>
                      Payment:
                    </label>

                    <div className={doctorDetailStyles.paymentOptions}>
                      <label
                        className={`${doctorDetailStyles.paymentOption} ${
                          paymentMethod === 'Cash'
                            ? doctorDetailStyles.paymentOptionSelected
                            : doctorDetailStyles.paymentOptionUnselected
                        }`}
                      >
                        <input
                          type="radio"
                          name="payment"
                          value="Cash"
                          checked={paymentMethod === 'Cash'}
                          onChange={() => setPaymentMethod('Cash')}
                          className={doctorDetailStyles.paymentRadio}
                        />
                        Cash
                      </label>

                      <label
                        className={`${doctorDetailStyles.paymentOption} ${
                          paymentMethod === 'Online'
                            ? doctorDetailStyles.paymentOptionSelected
                            : doctorDetailStyles.paymentOptionUnselected
                        }`}
                      >
                        <input
                          type="radio"
                          name="payment"
                          value="Online"
                          checked={paymentMethod === 'Online'}
                          onChange={() => setPaymentMethod('Online')}
                          className={doctorDetailStyles.paymentRadio}
                        />
                        Online
                      </label>
                    </div>
                  </div>

                  {/* BOOKING BUTTON */}

                  <button
                    type="button"
                    onClick={handleBooking}
                    disabled={
                      !doctorAvailable ||
                      !selectedDate ||
                      !selectedSlot ||
                      isSubmitting
                    }
                    className={`${doctorDetailStyles.bookingButton} ${
                      !doctorAvailable ||
                      !selectedDate ||
                      !selectedSlot ||
                      isSubmitting
                        ? doctorDetailStyles.bookingButtonDisabled
                        : doctorDetailStyles.bookingButtonEnabled
                    }`}
                  >
                    <div className={doctorDetailStyles.bookingButtonContent}>
                      <Phone className={doctorDetailStyles.bookingIcon} />

                      <span>
                        {isSubmitting
                          ? paymentMethod === 'Online'
                            ? 'Processing Payment...'
                            : 'Booking...'
                          : 'Confirm Booking'}
                      </span>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
