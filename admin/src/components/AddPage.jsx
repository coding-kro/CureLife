import { useEffect, useRef, useState } from 'react';
import { doctorDetailStyles as s } from '../assets/dummyStyles';
import {
  Calendar,
  CheckCircle,
  Eye,
  EyeClosed,
  Plus,
  Trash2,
  User,
  XCircle,
} from 'lucide-react';

const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

function timeStringToMinutes(time = '') {
  const match = time.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);

  if (!match) return Infinity;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3].toUpperCase();

  if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) {
    return Infinity;
  }

  hours %= 12;
  if (period === 'PM') hours += 12;

  return hours * 60 + minutes;
}

function formatDateISO(iso = '') {
  if (!iso) return '';

  const [year, month, day] = iso.split('-').map(Number);

  const date = new Date(year, month - 1, day);

  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getLocalDateISO() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function createInitialForm() {
  return {
    name: '',
    specialization: '',
    imageFile: null,
    imagePreview: '',
    experience: '',
    qualifications: '',
    location: '',
    about: '',
    fee: '',
    success: '',
    patients: '',
    rating: '',
    schedule: {},
    availability: 'Available',
    email: '',
    password: '',
  };
}

function getErrorMessage(data, status) {
  if (data?.message) return data.message;

  if (status === 400) {
    return 'Invalid form data. Please check your entries.';
  }

  if (status === 401 || status === 403) {
    return 'You are not authorized to add a doctor.';
  }

  if (status === 409) {
    return 'A doctor with this email already exists.';
  }

  if (status === 413) {
    return 'The uploaded image or request is too large.';
  }

  if (status === 502) {
    return 'Image upload failed. Check your Cloudinary configuration.';
  }

  return `Request failed with status ${status}. Please try again.`;
}

const AddPage = () => {
  const [doctorList, setDoctorList] = useState([]);
  const fileInputRef = useRef(null);
  const previewRef = useRef('');

  const [form, setForm] = useState(createInitialForm);

  const [slotDate, setSlotDate] = useState('');
  const [slotHour, setSlotHour] = useState('');
  const [slotMinute, setSlotMinute] = useState('00');
  const [slotAmpm, setSlotAmpm] = useState('AM');

  const [toast, setToast] = useState({
    show: false,
    type: 'success',
    message: '',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [today, setToday] = useState(getLocalDateISO);

  useEffect(() => {
    const updateToday = () => setToday(getLocalDateISO());

    const timer = setInterval(updateToday, 60000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast.show) return undefined;

    const timer = setTimeout(() => {
      setToast((previous) => ({ ...previous, show: false }));
    }, 3000);

    return () => clearTimeout(timer);
  }, [toast.show]);

  useEffect(() => {
    return () => {
      if (previewRef.current) {
        URL.revokeObjectURL(previewRef.current);
      }
    };
  }, []);

  const showToast = (type, message) => {
    setToast({ show: true, type, message });
  };

  function handleImage(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      showToast('error', 'Only PNG, JPG, JPEG and WebP images are allowed.');

      event.target.value = '';
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      showToast('error', 'Image size must not exceed 5 MB.');

      event.target.value = '';
      return;
    }

    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
    }

    const preview = URL.createObjectURL(file);
    previewRef.current = preview;

    setForm((previous) => ({
      ...previous,
      imageFile: file,
      imagePreview: preview,
    }));
  }

  function removeImage() {
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
      previewRef.current = '';
    }

    setForm((previous) => ({
      ...previous,
      imageFile: null,
      imagePreview: '',
    }));

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function addSlotToForm() {
    if (!slotDate || !slotHour) {
      showToast('error', 'Select a date and hour first.');
      return;
    }

    if (slotDate < today) {
      showToast('error', 'Cannot add a schedule slot in the past.');
      return;
    }

    const time = `${slotHour}:${slotMinute} ${slotAmpm}`;
    const slotMinutes = timeStringToMinutes(time);

    if (!Number.isFinite(slotMinutes)) {
      showToast('error', 'Please select a valid time.');
      return;
    }

    if (slotDate === today) {
      const now = new Date();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();

      if (slotMinutes <= nowMinutes) {
        showToast('error', 'Choose a future time for today.');
        return;
      }
    }

    let duplicate = false;

    setForm((previous) => {
      const schedule = { ...previous.schedule };
      const slots = [...(schedule[slotDate] || [])];

      if (slots.includes(time)) {
        duplicate = true;
        return previous;
      }

      slots.push(time);
      slots.sort(
        (first, second) =>
          timeStringToMinutes(first) - timeStringToMinutes(second),
      );

      schedule[slotDate] = slots;

      return { ...previous, schedule };
    });

    if (duplicate) {
      showToast('error', 'This schedule slot already exists.');
      return;
    }

    setSlotHour('');
    setSlotMinute('00');
  }

  function removeSlot(date, time) {
    setForm((previous) => {
      const schedule = { ...previous.schedule };
      const remainingSlots = (schedule[date] || []).filter(
        (slot) => slot !== time,
      );

      if (remainingSlots.length) {
        schedule[date] = remainingSlots;
      } else {
        delete schedule[date];
      }

      return { ...previous, schedule };
    });
  }

  function getFlatSlots(schedule = {}) {
    const slots = [];

    Object.keys(schedule)
      .sort()
      .forEach((date) => {
        (schedule[date] || []).forEach((time) => {
          slots.push({ date, time });
        });
      });

    return slots;
  }

  function validate(values) {
    const requiredFields = [
      ['name', 'Doctor name is required.'],
      ['specialization', 'Specialization is required.'],
      ['experience', 'Experience is required.'],
      ['qualifications', 'Qualifications are required.'],
      ['location', 'Location is required.'],
      ['about', 'Doctor description is required.'],
      ['fee', 'Consultation fee is required.'],
      ['success', 'Success rate is required.'],
      ['patients', 'Patient count is required.'],
      ['rating', 'Rating is required.'],
      ['email', 'Doctor email is required.'],
      ['password', 'Doctor password is required.'],
    ];

    for (const [field, message] of requiredFields) {
      if (typeof values[field] !== 'string' || !values[field].trim()) {
        return message;
      }
    }

    if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) {
      return 'Please enter a valid email address.';
    }

    if (values.password.length < 8) {
      return 'Password must contain at least 8 characters.';
    }

    if (!values.imageFile) {
      return 'Please upload a doctor profile image.';
    }

    if (!Object.keys(values.schedule).length) {
      return 'Please add at least one schedule slot.';
    }

    const fee = Number(values.fee);
    if (!Number.isFinite(fee) || fee < 0) {
      return 'Consultation fee must be a non-negative number.';
    }

    const rating = Number(values.rating);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return 'Rating must be between 1 and 5.';
    }

    if (!['Available', 'Unavailable'].includes(values.availability)) {
      return 'Please select a valid availability status.';
    }

    return null;
  }

  async function handleAdd(event) {
    event.preventDefault();

    if (loading) return;

    const validationError = validate(form);

    if (validationError) {
      showToast('error', validationError);
      return;
    }

    setLoading(true);

    try {
      const formData = new FormData();

      formData.append('name', form.name.trim());
      formData.append('specialization', form.specialization.trim());
      formData.append('experience', form.experience.trim());
      formData.append('qualifications', form.qualifications.trim());
      formData.append('location', form.location.trim());
      formData.append('about', form.about.trim());
      formData.append('fee', String(Number(form.fee)));
      formData.append('success', form.success.trim());
      formData.append('patients', form.patients.trim());
      formData.append('rating', String(Number(form.rating)));
      formData.append('availability', form.availability);
      formData.append('email', form.email.trim().toLowerCase());
      formData.append('password', form.password);
      formData.append('schedule', JSON.stringify(form.schedule));
      formData.append('image', form.imageFile);

      // Do not set Content-Type manually for FormData.
      // The browser supplies the multipart boundary automatically.
      const response = await fetch(`${API_BASE}/api/doctors`, {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        showToast('error', getErrorMessage(data, response.status));
        return;
      }

      if (data?.success === false) {
        showToast('error', data.message || 'Unable to add doctor.');
        return;
      }

      const doctor = data?.data;

      if (data?.token) {
        // Retained for compatibility with your current doctor-login flow.
        // Do not store an admin session token here.
        localStorage.setItem('token', data.token);
      }

      const doctorCard = {
        ...doctor,
        id: doctor?.id || doctor?._id || `doctor-${Date.now()}`,
        name: doctor?.name || form.name.trim(),
        specialization: doctor?.specialization || form.specialization.trim(),
        imageUrl: doctor?.imageUrl || doctor?.image || form.imagePreview,
      };

      setDoctorList((previous) => [doctorCard, ...previous]);

      if (previewRef.current) {
        URL.revokeObjectURL(previewRef.current);
        previewRef.current = '';
      }

      setForm(createInitialForm());

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      setSlotDate('');
      setSlotHour('');
      setSlotMinute('00');
      setSlotAmpm('AM');
      setShowPassword(false);

      showToast('success', data?.message || 'Doctor added successfully!');
    } catch (error) {
      console.error('Add doctor request failed:', error);

      showToast(
        'error',
        'Network error. Check that the backend is running and the API URL is correct.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={s.pageContainer}>
      <div className={`${s.maxWidthContainerLg} ${s.headerContainer}`}>
        <div className={s.headerFlexContainer}>
          <div className={s.headerIconContainer}>
            <User className="text-white" size={32} />
          </div>

          <h1 className={s.headerTitle}>Add New Doctor</h1>
        </div>
      </div>

      <div className={`${s.maxWidthContainer} ${s.formContainer}`}>
        <form onSubmit={handleAdd} className={s.formGrid}>
          <div className="md:col-span-2">
            <label className={s.label}>Upload Profile Image</label>

            <div className="flex flex-wrap items-center gap-4">
              <input
                type="file"
                ref={fileInputRef}
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImage}
                className={s.fileInput}
              />

              {form.imagePreview && (
                <div className="relative group">
                  <img
                    src={form.imagePreview}
                    alt="Doctor profile preview"
                    className={s.imagePreview}
                  />

                  <button
                    type="button"
                    onClick={removeImage}
                    className={`${s.removeImageButton} ${s.cursorPointer}`}
                    aria-label="Remove profile image"
                  >
                    <XCircle size={14} />
                  </button>
                </div>
              )}
            </div>

            <p className="mt-2 text-xs text-gray-500">
              PNG, JPG, JPEG or WebP. Maximum size: 5 MB.
            </p>
          </div>

          <input
            className={s.inputBase}
            placeholder="Full Name"
            value={form.name}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                name: event.target.value,
              }))
            }
          />

          <input
            className={s.inputBase}
            placeholder="Specialization"
            value={form.specialization}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                specialization: event.target.value,
              }))
            }
          />

          <input
            className={s.inputBase}
            placeholder="Location"
            value={form.location}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                location: event.target.value,
              }))
            }
          />

          <input
            className={s.inputBase}
            placeholder="Experience"
            value={form.experience}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                experience: event.target.value,
              }))
            }
          />

          <input
            className={s.inputBase}
            placeholder="Qualifications"
            value={form.qualifications}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                qualifications: event.target.value,
              }))
            }
          />

          <input
            className={s.inputBase}
            type="number"
            min="0"
            step="0.01"
            placeholder="Consultation Fee"
            value={form.fee}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                fee: event.target.value,
              }))
            }
          />

          <input
            className={s.inputBase}
            type="number"
            min="1"
            max="5"
            step="0.1"
            placeholder="Rating (1.0 - 5.0)"
            value={form.rating}
            onChange={(event) => {
              const value = event.target.value;

              if (value === '') {
                setForm((previous) => ({
                  ...previous,
                  rating: '',
                }));
                return;
              }

              const number = Number(value);

              if (!Number.isFinite(number)) return;

              const clamped = Math.max(1, Math.min(5, number));

              setForm((previous) => ({
                ...previous,
                rating: String(Math.round(clamped * 10) / 10),
              }));
            }}
          />

          <input
            className={s.inputBase}
            placeholder="Patients"
            value={form.patients}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                patients: event.target.value,
              }))
            }
          />

          <input
            className={s.inputBase}
            placeholder="Success Rate"
            value={form.success}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                success: event.target.value,
              }))
            }
          />

          <input
            className={s.inputBase}
            type="email"
            placeholder="Doctor Email"
            value={form.email}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                email: event.target.value,
              }))
            }
          />

          <div className="relative">
            <input
              className={`${s.inputBase} ${s.inputWithIcon}`}
              placeholder="Doctor Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={form.password}
              onChange={(event) =>
                setForm((previous) => ({
                  ...previous,
                  password: event.target.value,
                }))
              }
            />

            <button
              type="button"
              onClick={() => setShowPassword((previous) => !previous)}
              className={`${s.passwordToggleButton} ${s.cursorPointer}`}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <Eye size={18} /> : <EyeClosed size={18} />}
            </button>
          </div>

          <select
            className={s.inputBase}
            value={form.availability}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                availability: event.target.value,
              }))
            }
          >
            <option value="Available">Available</option>
            <option value="Unavailable">Unavailable</option>
          </select>

          <textarea
            className={`${s.textareaBase} md:col-span-2`}
            rows={3}
            placeholder="About Doctor"
            value={form.about}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                about: event.target.value,
              }))
            }
          />

          <div className={`${s.scheduleContainer} md:col-span-2`}>
            <div className={s.scheduleHeader}>
              <Calendar className="text-emerald-600" />
              <p className={s.scheduleTitle}>Add Schedule Slots</p>
            </div>

            <div className={s.scheduleInputsContainer}>
              <input
                type="date"
                value={slotDate}
                min={today}
                onChange={(event) => setSlotDate(event.target.value)}
                className={s.scheduleDateInput}
              />

              <select
                value={slotHour}
                onChange={(event) => setSlotHour(event.target.value)}
                className={s.scheduleTimeSelect}
              >
                <option value="">Hour</option>
                {Array.from({ length: 12 }, (_, index) => (
                  <option key={index} value={String(index + 1)}>
                    {index + 1}
                  </option>
                ))}
              </select>

              <select
                value={slotMinute}
                onChange={(event) => setSlotMinute(event.target.value)}
                className={s.scheduleTimeSelect}
              >
                {Array.from({ length: 60 }, (_, index) => (
                  <option key={index} value={String(index).padStart(2, '0')}>
                    {String(index).padStart(2, '0')}
                  </option>
                ))}
              </select>

              <select
                value={slotAmpm}
                onChange={(event) => setSlotAmpm(event.target.value)}
                className={s.scheduleTimeSelect}
              >
                <option value="AM">AM</option>
                <option value="PM">PM</option>
              </select>

              <button
                type="button"
                onClick={addSlotToForm}
                className={`${s.addSlotButton} ${s.cursorPointer}`}
              >
                <Plus size={18} />
                Add Slot
              </button>
            </div>

            <div className={s.slotsGrid}>
              {getFlatSlots(form.schedule).map(({ date, time }) => (
                <div
                  key={`${date}-${time}`}
                  className={`${s.slotItem} ${s.cursorPointer}`}
                >
                  <span>
                    {formatDateISO(date)} — {time}
                  </span>

                  <button
                    type="button"
                    onClick={() => removeSlot(date, time)}
                    className="text-rose-500"
                    aria-label={`Remove slot ${date} ${time}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className={s.submitButtonContainer}>
            <button
              type="submit"
              disabled={loading}
              className={[
                s.submitButton,
                s.cursorPointer,
                loading ? s.submitButtonDisabled : s.submitButtonEnabled,
              ].join(' ')}
            >
              {loading ? 'Adding Doctor...' : 'Add Doctor to Team'}
            </button>
          </div>
        </form>
      </div>

      {toast.show && (
        <div
          role="status"
          className={[
            s.toastContainer,
            toast.type === 'success' ? s.toastSuccess : s.toastError,
          ].join(' ')}
        >
          {toast.type === 'success' ? (
            <CheckCircle size={22} />
          ) : (
            <XCircle size={22} />
          )}

          <span>{toast.message}</span>
        </div>
      )}

      <div className={s.doctorListContainer}>
        {doctorList.length ? (
          <div className={s.doctorListGrid}>
            {doctorList.map((doctor) => (
              <div key={doctor.id || doctor._id} className={s.doctorCard}>
                <div className={s.doctorCardContent}>
                  {doctor.imageUrl && (
                    <img
                      src={doctor.imageUrl}
                      alt={doctor.name || 'Doctor'}
                      className={s.doctorImage}
                    />
                  )}

                  <div>
                    <div className={s.doctorName}>{doctor.name}</div>

                    <div className={s.doctorSpecialization}>
                      {doctor.specialization}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className={s.emptyState}>No Doctor Yet</p>
        )}
      </div>
    </div>
  );
};

export default AddPage;
