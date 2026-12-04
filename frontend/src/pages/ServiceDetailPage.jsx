import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  FileText,
  IndianRupee,
  Send,
  Phone,
} from 'lucide-react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import toast, { Toaster } from 'react-hot-toast';
import { serviceDetailStyles, iconSize } from '../assets/dummyStyles';

const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

const SERVICE_APPOINTMENTS_URL = `${API_BASE}/api/service-appointments`;

const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

const PLACEHOLDER_IMAGE = '/placeholder-service.png';

// Load Razorpay Checkout safely.
const loadRazorpayScript = async () => {
  if (window.Razorpay) return true;

  let script = document.querySelector(`script[src="${RAZORPAY_SCRIPT_URL}"]`);

  if (script?.dataset.loaded === 'true' && !window.Razorpay) {
    throw new Error('Razorpay Checkout failed to initialize. Please refresh.');
  }

  return new Promise((resolve, reject) => {
    let settled = false;

    const finish = (error = null) => {
      if (settled) return;

      settled = true;
      clearTimeout(timeout);

      if (error) {
        reject(error);
        return;
      }

      if (window.Razorpay) {
        resolve(true);
      } else {
        reject(new Error('Razorpay Checkout could not be initialized.'));
      }
    };

    const timeout = setTimeout(() => {
      finish(new Error('Razorpay Checkout loading timed out.'));
    }, 15000);

    if (!script) {
      script = document.createElement('script');
      script.src = RAZORPAY_SCRIPT_URL;
      script.async = true;
    }

    script.addEventListener(
      'load',
      () => {
        script.dataset.loaded = 'true';
        finish();
      },
      { once: true },
    );

    script.addEventListener(
      'error',
      () => {
        finish(new Error('Unable to load Razorpay Checkout.'));
      },
      { once: true },
    );

    if (!document.querySelector(`script[src="${RAZORPAY_SCRIPT_URL}"]`)) {
      document.body.appendChild(script);
    }
  });
};

// Convert date values to YYYY-MM-DD without changing local date strings.
const normalizeDate = (value) => {
  if (!value) return null;

  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);

    if (match) {
      const date = new Date(`${match[1]}T00:00:00`);

      if (!Number.isNaN(date.getTime())) {
        return match[1];
      }
    }
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const getToday = () => {
  const today = new Date();

  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

// Convert service API response into a consistent frontend structure.
const transformServiceShape = (doc) => {
  const id =
    doc._id ||
    doc.id ||
    doc.slug ||
    String(doc.name || 'service')
      .replace(/\s+/g, '-')
      .toLowerCase();

  const imageValue =
    doc.imageUrl || doc.image || doc.imageURL || doc.image_path || null;

  const image =
    typeof imageValue === 'string' ? imageValue : imageValue?.url || null;

  const price = Number(doc.price ?? doc.fee ?? 0);

  const rawSlots = doc.slots;

  let slotsMap = {};

  if (rawSlots && typeof rawSlots === 'object' && !Array.isArray(rawSlots)) {
    const entries =
      rawSlots instanceof Map
        ? Array.from(rawSlots.entries())
        : Object.entries(rawSlots);

    entries.forEach(([date, slots]) => {
      const normalizedDate = normalizeDate(date);

      if (normalizedDate) {
        slotsMap[normalizedDate] = Array.isArray(slots) ? slots : [];
      }
    });
  } else if (Array.isArray(rawSlots)) {
    (Array.isArray(doc.dates) ? doc.dates : []).forEach((date) => {
      const normalizedDate = normalizeDate(date);

      if (normalizedDate) {
        slotsMap[normalizedDate] = rawSlots;
      }
    });
  }

  const rawDates = Array.isArray(doc.dates) ? doc.dates : Object.keys(slotsMap);

  const dates = [
    ...new Set(
      rawDates.map(normalizeDate).filter((date) => date && date >= getToday()),
    ),
  ].sort();

  // Include future slot dates even if they are not in doc.dates.
  Object.keys(slotsMap).forEach((date) => {
    if (date >= getToday() && !dates.includes(date)) {
      dates.push(date);
    }
  });

  dates.sort();

  const availability =
    typeof doc.available === 'boolean'
      ? doc.available
      : String(doc.availability || '').toLowerCase() !== 'unavailable';

  return {
    id,
    name: doc.name || doc.title || 'Service',
    image,
    price: Number.isFinite(price) && price >= 0 ? price : 0,
    about: doc.about || doc.description || doc.shortDescription || '',
    instructions: Array.isArray(doc.instructions) ? doc.instructions : [],
    dates,
    slots: slotsMap,
    available: availability,
    imageAlt: doc.imageAlt || doc.alt || doc.name || 'Service',
    raw: doc,
  };
};

const getApiError = (json, status) => {
  return (
    json?.message || json?.error || `Request failed with status ${status}.`
  );
};

// Open Razorpay and return the payment response.
const openRazorpayCheckout = (options) => {
  return new Promise((resolve, reject) => {
    let settled = false;

    const finish = (callback, value) => {
      if (settled) return;

      settled = true;
      callback(value);
    };

    try {
      const razorpay = new window.Razorpay({
        ...options,

        handler: (response) => {
          finish(resolve, response);
        },

        modal: {
          ondismiss: () => {
            finish(resolve, null);
          },
        },
      });

      razorpay.on('payment.failed', (response) => {
        finish(
          reject,
          new Error(
            response?.error?.description || 'Payment failed. Please try again.',
          ),
        );
      });

      razorpay.open();
    } catch (error) {
      finish(reject, error);
    }
  });
};

// Check whether the backend has confirmed payment.
const isPaymentConfirmed = (json) => {
  return (
    json?.success === true && json?.appointment?.payment?.status === 'Paid'
  );
};

export default function ServiceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);

  const submittingRef = useRef(false);

  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [email, setEmail] = useState('');

  const [paymentMethod, setPaymentMethod] = useState('Online');

  const [service, setService] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Load authenticated patient profile.
  useEffect(() => {
    let isMounted = true;

    const fetchPatientProfile = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/patients/me`, {
          credentials: 'include',
        });

        const json = await response.json().catch(() => ({}));

        if (!response.ok || !json?.success) {
          if (isMounted) setIsSignedIn(false);
          return;
        }

        if (isMounted) {
          setIsSignedIn(true);

          const patient = json.patient || {};

          setCustomerName((prev) => prev || patient.name || '');
          setMobile(
            (prev) =>
              prev ||
              String(patient.mobile || '')
                .replace(/\D/g, '')
                .slice(-10),
          );
          setEmail((prev) => prev || patient.email || '');
        }
      } catch (error) {
        console.error('Failed to fetch patient profile:', error);

        if (isMounted) setIsSignedIn(false);
      } finally {
        if (isMounted) setIsAuthReady(true);
      }
    };

    fetchPatientProfile();

    return () => {
      isMounted = false;
    };
  }, []);

  // Retain the successful Razorpay response if backend verification fails.
  // This lets the patient retry verification without paying again.
  const [pendingVerification, setPendingVerification] = useState(null);

  const isValidMobile = (value) => /^\d{10}$/.test(value);

  const isValidAge = (value) => {
    if (value === '' || value === null || value === undefined) {
      return false;
    }

    const number = Number(value);

    return Number.isInteger(number) && number > 0 && number <= 120;
  };

  const getClientMissingFields = () => {
    const missing = [];

    if (!customerName.trim()) {
      missing.push('Patient name');
    }

    if (!isValidMobile(mobile)) {
      missing.push('Valid 10-digit mobile number');
    }

    if (!isValidAge(age)) {
      missing.push('Valid age');
    }

    if (!gender) {
      missing.push('Gender');
    }

    if (!selectedDate) {
      missing.push('Appointment date');
    }

    if (!selectedTime) {
      missing.push('Appointment time');
    }

    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      missing.push('Valid email address');
    }

    return missing;
  };

  const isFormValid = () => getClientMissingFields().length === 0;

  // Fetch service details.
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    const loadService = async () => {
      setLoading(true);
      setFetchError('');
      setService(null);

      try {
        const response = await fetch(
          `${API_BASE}/api/services/${encodeURIComponent(id)}`,
          {
            method: 'GET',
            headers: {
              Accept: 'application/json',
            },
            signal: controller.signal,
          },
        );

        const json = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(getApiError(json, response.status));
        }

        const doc = json?.data?.service || json?.data || json?.service || json;

        if (!doc || typeof doc !== 'object') {
          throw new Error('Service details were not found.');
        }

        const transformed = transformServiceShape(doc);

        if (!mounted) return;

        setService(transformed);
        setSelectedDate(transformed.dates[0] || '');
        setSelectedTime('');
      } catch (error) {
        if (error.name === 'AbortError') return;

        console.error('Load service error:', error);

        if (mounted) {
          setFetchError(error.message || 'Unable to fetch service details.');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    if (id) {
      loadService();
    } else {
      setFetchError('Invalid service ID.');
      setLoading(false);
    }

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [id]);

  // Verify payment using the patient JWT cookie.
  const verifyPaymentOnServer = async (paymentResponse) => {
    const response = await fetch(`${SERVICE_APPOINTMENTS_URL}/confirm`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        razorpay_order_id: paymentResponse.razorpay_order_id,
        razorpay_payment_id: paymentResponse.razorpay_payment_id,
        razorpay_signature: paymentResponse.razorpay_signature,
      }),
    });

    const json = await response.json().catch(() => null);

    if (!response.ok || !isPaymentConfirmed(json)) {
      throw new Error(
        json?.message || 'Payment verification could not be completed.',
      );
    }

    return json;
  };

  // Retry server verification without creating another appointment/order.
  const handleRetryVerification = async () => {
    if (!pendingVerification || submittingRef.current) return;

    if (!isAuthReady || !isSignedIn) {
      toast.error('Please sign in again to verify your payment.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError('');

    try {
      await verifyPaymentOnServer(pendingVerification.paymentResponse);

      setPendingVerification(null);

      toast.success('Payment verified! Appointment confirmed.');

      navigate('/appointments?payment_status=Paid', {
        replace: true,
      });
    } catch (error) {
      console.error('Payment verification retry error:', error);

      setSubmitError(
        'We received your payment response, but the server has not confirmed your appointment yet. Please retry verification. Do not make another payment.',
      );

      toast.error('Payment verification is still pending.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // Submit booking.
  const handleSubmit = async (event) => {
    event?.preventDefault();

    if (submittingRef.current) return;

    setSubmitError('');
    setSuccessMessage('');

    const missing = getClientMissingFields();

    if (missing.length > 0) {
      setSubmitError(
        `${missing.join(', ')} ${missing.length > 1 ? 'are' : 'is'} required.`,
      );
      return;
    }

    if (!service) {
      setSubmitError('Service details are not loaded.');
      return;
    }

    if (!service.available) {
      setSubmitError('This service is currently unavailable.');
      return;
    }

    if (!isAuthReady) {
      toast.error('Authentication is still loading. Please try again.');
      return;
    }

    if (!isSignedIn) {
      toast.error('Please sign in to book an appointment.');
      return;
    }

    if (pendingVerification) {
      setSubmitError(
        'A previous payment is awaiting verification. Please retry verification instead of creating another booking.',
      );
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    let appointmentCreated = false;

    try {
      // Backend calculates the actual fee from MongoDB.
      const payload = {
        serviceId: service.id,
        patientName: customerName.trim(),
        mobile: mobile.trim(),
        age: Number(age),
        gender,
        date: selectedDate,
        time: selectedTime,
        paymentMethod,
        email: email.trim() || undefined,
      };

      const headers = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };

      // Step 1: Create appointment / payment order.
      const response = await fetch(SERVICE_APPOINTMENTS_URL, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(payload),
      });

      const json = await response.json().catch(() => null);

      if (!response.ok || !json?.success) {
        throw new Error(getApiError(json, response.status));
      }

      const appointment = json.appointment;

      if (!appointment) {
        throw new Error('Appointment response was missing.');
      }

      appointmentCreated = true;

      // Step 2: Handle free service.
      const appointmentAmount = appointment.fees ?? appointment.payment?.amount;

      const isFreeAppointment =
        appointmentAmount !== undefined &&
        appointmentAmount !== null &&
        Number.isFinite(Number(appointmentAmount)) &&
        Number(appointmentAmount) === 0;

      if (isFreeAppointment) {
        toast.success('Free service appointment booked successfully.');

        navigate('/appointments?payment_status=Paid', {
          replace: true,
          state: {
            bookingMessage:
              'Your free service appointment has been booked successfully.',
            appointment,
          },
        });

        return;
      }

      // Step 3: Handle Cash payment.
      if (paymentMethod === 'Cash') {
        toast.success('Appointment booked successfully! Payment is pending.');

        navigate('/appointments?payment_status=Pending&payment_method=Cash', {
          replace: true,
          state: {
            bookingMessage:
              'Your appointment has been booked successfully. Please pay at the healthcare center. Payment is pending.',
            appointment,
          },
        });

        return;
      }

      // Step 4: Validate Razorpay order response.
      const { order, keyId } = json;

      if (!order?.id || !keyId || !order?.amount) {
        throw new Error(
          'Payment order details are missing from the server. Your appointment may remain pending.',
        );
      }

      // Step 5: Load Razorpay Checkout.
      await loadRazorpayScript();

      if (!window.Razorpay) {
        throw new Error('Razorpay Checkout could not be loaded.');
      }

      // Step 6: Open Razorpay Checkout.
      const paymentResponse = await openRazorpayCheckout({
        key: keyId,
        amount: order.amount,
        currency: order.currency || 'INR',
        name: 'CureLife',
        description: `Appointment for ${service.name}`,
        order_id: order.id,

        prefill: {
          name: customerName.trim(),
          email: email.trim(),
          contact: mobile.trim(),
        },

        notes: {
          serviceId: service.id,
          serviceName: service.name,
        },

        theme: {
          color: '#0D9488',
        },
      });

      // Customer closed the payment window.
      if (!paymentResponse) {
        setSuccessMessage(
          'Your appointment was created, but payment was not completed. Your booking remains pending.',
        );

        toast('Checkout closed. Your booking remains pending.', {
          icon: 'ℹ️',
        });

        return;
      }

      // Validate the response returned by Razorpay.
      if (
        !paymentResponse.razorpay_order_id ||
        !paymentResponse.razorpay_payment_id ||
        !paymentResponse.razorpay_signature
      ) {
        throw new Error(
          'Razorpay returned incomplete payment details. Please contact support before trying another payment.',
        );
      }

      // Step 7: Verify payment on the backend.
      try {
        await verifyPaymentOnServer(paymentResponse);
      } catch (verificationError) {
        console.error('Initial payment verification error:', verificationError);

        // Keep payment details in memory so verification can be retried.
        setPendingVerification({
          paymentResponse,
        });

        setSubmitError(
          'Razorpay returned your payment response, but the server has not confirmed your appointment yet. Use "Retry Payment Verification" below. Do not make another payment.',
        );

        toast.error('Payment verification is pending.');

        return;
      }

      // Only after backend verification do we show payment success.
      toast.success('Payment successful! Appointment confirmed.');

      navigate('/appointments?payment_status=Paid', {
        replace: true,
      });
    } catch (error) {
      console.error('Service appointment booking error:', error);

      const message = appointmentCreated
        ? `${error.message || 'Something went wrong.'} Your appointment may remain pending. Check your appointments before attempting another booking.`
        : error.message || 'Something went wrong while booking.';

      setSubmitError(message);

      toast.error(error.message || 'Unable to complete booking.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className={serviceDetailStyles.loadingContainer}>
        <div className={serviceDetailStyles.loadingCard}>
          <h2 className={serviceDetailStyles.loadingTitle}>
            Loading service...
          </h2>

          <p className={serviceDetailStyles.loadingText}>
            Fetching details from server
          </p>
        </div>
      </div>
    );
  }

  if (!service) {
    return (
      <div className={serviceDetailStyles.loadingContainer}>
        <div className={serviceDetailStyles.loadingCard}>
          <h2 className={serviceDetailStyles.loadingTitle}>
            Service not found
          </h2>

          <p className={serviceDetailStyles.loadingText}>
            {fetchError || 'Please go back and select a valid service.'}
          </p>

          <Link to="/services" className={serviceDetailStyles.backToServices}>
            Back to Services
          </Link>
        </div>
      </div>
    );
  }

  const availableSlots = service.slots[selectedDate] || [];

  return (
    <div className={serviceDetailStyles.pageContainer}>
      <Toaster position="top-right" />

      <div className={serviceDetailStyles.navBar}>
        <div className={serviceDetailStyles.navContainer}>
          <Link to="/services" className={serviceDetailStyles.backButton}>
            <ArrowLeft size={18} />
            Back
          </Link>
        </div>
      </div>

      <div className={serviceDetailStyles.mainGrid}>
        {/* LEFT COLUMN */}
        <div className={serviceDetailStyles.leftColumn}>
          <div className={serviceDetailStyles.imageContainer}>
            <img
              src={service.image || PLACEHOLDER_IMAGE}
              alt={service.imageAlt}
              className={serviceDetailStyles.image}
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = PLACEHOLDER_IMAGE;
              }}
            />
          </div>

          <div className={serviceDetailStyles.detailsContainer}>
            <h3 className={serviceDetailStyles.detailsTitle}>
              <Phone size={20} />
              Your Details
            </h3>

            <div className={serviceDetailStyles.detailsGrid}>
              <input
                required
                type="text"
                placeholder="Full Name *"
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
                className={serviceDetailStyles.input}
              />

              <input
                type="tel"
                required
                placeholder="Mobile (10 digits) *"
                maxLength={10}
                value={mobile}
                onChange={(event) =>
                  setMobile(event.target.value.replace(/\D/g, ''))
                }
                className={
                  mobile && !isValidMobile(mobile)
                    ? serviceDetailStyles.invalidInput
                    : serviceDetailStyles.input
                }
              />

              <input
                type="number"
                required
                min="1"
                max="120"
                placeholder="Age *"
                value={age}
                onChange={(event) => setAge(event.target.value)}
                className={serviceDetailStyles.input}
              />

              <select
                value={gender}
                required
                onChange={(event) => setGender(event.target.value)}
                className={serviceDetailStyles.input}
              >
                <option value="">Select Gender *</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>

              <input
                type="email"
                placeholder="Email (optional)"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={serviceDetailStyles.emailInput}
              />
            </div>

            {/* PAYMENT METHOD */}
            <div className={serviceDetailStyles.dateSection}>
              <label className={serviceDetailStyles.paymentLabel}>
                Payment Method
              </label>

              <div className={serviceDetailStyles.paymentOptions}>
                <label
                  className={serviceDetailStyles.paymentOption(
                    paymentMethod === 'Cash',
                  )}
                >
                  <input
                    type="radio"
                    name="payment"
                    value="Cash"
                    checked={paymentMethod === 'Cash'}
                    onChange={() => setPaymentMethod('Cash')}
                    className={serviceDetailStyles.paymentInput}
                  />
                  Cash
                </label>

                <label
                  className={serviceDetailStyles.paymentOption(
                    paymentMethod === 'Online',
                  )}
                >
                  <input
                    type="radio"
                    name="payment"
                    value="Online"
                    checked={paymentMethod === 'Online'}
                    onChange={() => setPaymentMethod('Online')}
                    className={serviceDetailStyles.paymentInput}
                  />
                  Online
                </label>
              </div>
            </div>
          </div>

          {/* DATE SELECTION */}
          <div>
            <h2 className={serviceDetailStyles.dateTitle}>Select Date *</h2>

            <div className={serviceDetailStyles.dateScrollContainer}>
              <div className={serviceDetailStyles.dateButtonsContainer}>
                {service.dates.length > 0 ? (
                  service.dates.map((date) => (
                    <button
                      type="button"
                      key={date}
                      onClick={() => {
                        setSelectedDate(date);
                        setSelectedTime('');
                      }}
                      className={serviceDetailStyles.dateButton(
                        selectedDate === date,
                      )}
                    >
                      {date}
                    </button>
                  ))
                ) : (
                  <div className={serviceDetailStyles.noSlotsMessage}>
                    No upcoming appointment dates available.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* TIME SELECTION */}
          {selectedDate && (
            <div className={serviceDetailStyles.timeSection}>
              <h2 className={serviceDetailStyles.timeTitle}>Select Time *</h2>

              <div className={serviceDetailStyles.timeScrollContainer}>
                <div className={serviceDetailStyles.timeButtonsContainer}>
                  {availableSlots.map((time, index) => (
                    <button
                      type="button"
                      key={`${time}-${index}`}
                      onClick={() => setSelectedTime(time)}
                      className={serviceDetailStyles.timeButton(
                        selectedTime === time,
                      )}
                    >
                      <Clock className={`${iconSize.small} mr-1`} />
                      {time}
                    </button>
                  ))}

                  {availableSlots.length === 0 && (
                    <div className={serviceDetailStyles.noSlotsMessage}>
                      No slots available for this date.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ERRORS AND BOOKING BUTTON */}
          <div>
            {submitError && (
              <div className={serviceDetailStyles.errorMessage}>
                {submitError}
              </div>
            )}

            {successMessage && (
              <div className={serviceDetailStyles.successMessage}>
                {successMessage}
              </div>
            )}

            {!service.available && (
              <div className={serviceDetailStyles.errorMessage}>
                This service is currently unavailable.
              </div>
            )}

            {pendingVerification ? (
              <button
                type="button"
                disabled={submitting}
                onClick={handleRetryVerification}
                className={serviceDetailStyles.submitButton(
                  !submitting,
                  submitting,
                )}
              >
                <Send />

                {submitting
                  ? 'Verifying Payment...'
                  : 'Retry Payment Verification'}
              </button>
            ) : (
              <button
                type="button"
                disabled={!isFormValid() || submitting || !service.available}
                onClick={handleSubmit}
                className={serviceDetailStyles.submitButton(
                  isFormValid() && !submitting && service.available,
                  submitting,
                )}
              >
                <Send />

                {submitting
                  ? 'Processing...'
                  : `Confirm Booking ${
                      service.price
                        ? `• ₹${service.price.toLocaleString('en-IN')}`
                        : '• Free'
                    }`}
              </button>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className={serviceDetailStyles.rightColumn}>
          <h1 className={serviceDetailStyles.serviceName}>{service.name}</h1>

          <div className={serviceDetailStyles.aboutContainer}>
            <h2 className={serviceDetailStyles.aboutTitle}>
              <FileText />
              About This Service
            </h2>

            <p className={serviceDetailStyles.aboutText}>{service.about}</p>
          </div>

          <div className={serviceDetailStyles.priceContainer}>
            <IndianRupee />

            <span className={serviceDetailStyles.priceText}>
              {service.price.toLocaleString('en-IN')}
            </span>
          </div>

          <div className={serviceDetailStyles.instructionsContainer}>
            <h3 className={serviceDetailStyles.instructionsTitle}>
              Pre-Test Instructions
            </h3>

            <ul className={serviceDetailStyles.instructionsList}>
              {service.instructions.length > 0 ? (
                service.instructions.map((instruction, index) => (
                  <li key={index}>{instruction}</li>
                ))
              ) : (
                <li>No special instructions available.</li>
              )}
            </ul>
          </div>

          {/* BOOKING SUMMARY */}
          <div className={serviceDetailStyles.summaryContainer}>
            <h3 className={serviceDetailStyles.summaryTitle}>
              Booking Summary
            </h3>

            <div className={serviceDetailStyles.summaryContent}>
              <p>
                <b>Name:</b> {customerName || 'Not filled'}
              </p>

              <p>
                <b>Mobile:</b> {mobile || 'Not filled'}
              </p>

              <p>
                <b>Age:</b> {age || 'Not filled'}
              </p>

              <p>
                <b>Gender:</b> {gender || 'Not filled'}
              </p>

              <p>
                <b>Date:</b> {selectedDate || 'Not selected'}
              </p>

              <p>
                <b>Time:</b> {selectedTime || 'Not selected'}
              </p>

              <p>
                <b>Payment:</b> {paymentMethod}
              </p>

              <p>
                <b>Price:</b> ₹{service.price.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
