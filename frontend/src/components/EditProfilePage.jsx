import { useEffect, useState } from 'react';
import {
  Edit2,
  Save,
  X,
  Plus,
  Calendar,
  Clock,
  Image as ImageIcon,
  Check,
  Trash,
  Star,
  User,
  Briefcase,
  GraduationCap,
  MapPin,
  DollarSign,
  CheckCircle,
  AlertCircle,
  BadgeIndianRupee,
} from 'lucide-react';
import { useParams } from 'react-router-dom';

import { editProfilePageStyles } from '../assets/dummyStyles';

const STORAGE_KEY = 'doctorToken_v1';

const API_ROOT = (
  import.meta.env.VITE_API_BASE || 'http://localhost:3000/api'
).replace(/\/+$/, '');

const getDoctorsApiBase = (apiBase) => {
  const base = (apiBase || API_ROOT).replace(/\/+$/, '');

  return base.endsWith('/doctors') ? base : `${base}/doctors`;
};

function parse12HourTimeToMinutes(time) {
  if (!time) return 0;

  const [timePart, ampm] = time.split(' ');
  const [hh, mm] = timePart.split(':');

  let hours = Number(hh) % 12;

  if ((ampm || '').toUpperCase() === 'PM') {
    hours += 12;
  }

  return hours * 60 + Number(mm);
}

function formatTimeFromInput(time24) {
  if (!time24) return time24;

  const [h, m] = time24.split(':');

  let hours = Number(h);

  const ampm = hours >= 12 ? 'PM' : 'AM';

  hours = hours % 12 || 12;

  return `${String(hours).padStart(2, '0')}:${m} ${ampm}`;
}

function dedupeAndSortSchedule(schedule = {}) {
  const output = {};

  Object.entries(schedule || {}).forEach(([date, slots]) => {
    const uniqueSlots = Array.from(new Set(slots || []));

    uniqueSlots.sort(
      (a, b) => parse12HourTimeToMinutes(a) - parse12HourTimeToMinutes(b),
    );

    output[date] = uniqueSlots;
  });

  return output;
}

function normalizeDoctor(data) {
  const doctor = data?.data || data || {};

  return {
    ...doctor,
    schedule: dedupeAndSortSchedule(doctor.schedule || {}),
    imageUrl: doctor.imageUrl || doctor.image || '',
  };
}

export default function EditProfilePage({ apiBase }) {
  const { id } = useParams();

  const API_BASE = getDoctorsApiBase(apiBase);

  const [doc, setDoc] = useState(null);
  const [editing, setEditing] = useState(false);
  const [imagePreview, setImagePreview] = useState('');
  const [localImageFile, setLocalImageFile] = useState(null);
  const [saveMessage, setSaveMessage] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [loading, setLoading] = useState(true);

  const styles = editProfilePageStyles;

  const addToast = (message, type = 'success') => {
    const toastId = Date.now() + Math.random();

    const toast = {
      id: toastId,
      text: message,
      type,
    };

    setToasts((previous) => [toast, ...previous.slice(0, 2)]);

    setTimeout(() => {
      setToasts((previous) => previous.filter((item) => item.id !== toastId));
    }, 3000);
  };

  // Public GET route: GET /api/doctors/:id
  const fetchDoctor = async () => {
    const response = await fetch(`${API_BASE}/${id}`);

    const json = await response.json();

    if (!response.ok) {
      throw new Error(json?.message || 'Failed to fetch doctor');
    }

    return normalizeDoctor(json);
  };

  // Load doctor profile
  useEffect(() => {
    let cancelled = false;

    const loadDoctor = async () => {
      try {
        setLoading(true);

        const doctor = await fetchDoctor();

        if (!cancelled) {
          setDoc(doctor);
          setImagePreview(doctor.imageUrl || '');
          setLocalImageFile(null);
        }
      } catch (error) {
        console.error('fetchDoctor error:', error);

        if (!cancelled) {
          addToast(error.message || 'Unable to load profile', 'error');
          setDoc(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    if (id) {
      loadDoctor();
    } else {
      setLoading(false);
      setDoc(null);
    }

    return () => {
      cancelled = true;
    };
  }, [id, API_BASE]);

  // Clean up temporary image preview URLs
  useEffect(() => {
    return () => {
      if (imagePreview?.startsWith('blob:')) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  // Add a date to the schedule
  const addDate = (dateStr) => {
    if (!dateStr) return;

    if (doc.schedule?.[dateStr]) {
      addToast('Date already exists', 'error');
      return;
    }

    setDoc((previous) => ({
      ...previous,
      schedule: {
        ...previous.schedule,
        [dateStr]: [],
      },
    }));

    addToast('Date added successfully', 'success');
  };

  // Add a time slot
  const addSlot = (dateStr, time) => {
    if (!dateStr || !time) return;

    const formatted = formatTimeFromInput(time);

    setDoc((previous) => {
      const existing = previous.schedule?.[dateStr] || [];

      if (existing.includes(formatted)) {
        addToast(`${formatted} already exists for ${dateStr}`, 'error');
        return previous;
      }

      const nextSlots = [...existing, formatted];

      nextSlots.sort(
        (a, b) => parse12HourTimeToMinutes(a) - parse12HourTimeToMinutes(b),
      );

      return {
        ...previous,
        schedule: {
          ...previous.schedule,
          [dateStr]: nextSlots,
        },
      };
    });

    addToast(`Time slot ${formatted} added`, 'success');
  };

  // Remove a time slot
  const removeSlot = (dateStr, slot) => {
    setDoc((previous) => {
      const nextSlots = (previous.schedule?.[dateStr] || []).filter(
        (item) => item !== slot,
      );

      return {
        ...previous,
        schedule: {
          ...previous.schedule,
          [dateStr]: nextSlots,
        },
      };
    });

    addToast(`Removed ${slot} from ${dateStr}`, 'info');
  };

  // Remove a date
  const removeDate = (dateStr) => {
    setDoc((previous) => {
      const nextSchedule = { ...previous.schedule };

      delete nextSchedule[dateStr];

      return {
        ...previous,
        schedule: nextSchedule,
      };
    });

    addToast(`Date ${dateStr} removed`, 'info');
  };

  // Select profile image
  const handleImageChange = (event) => {
    if (!editing) return;

    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      addToast('Please select a valid image', 'error');
      event.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      addToast('Image size must be less than 5 MB', 'error');
      event.target.value = '';
      return;
    }

    const previewUrl = URL.createObjectURL(file);

    setImagePreview(previewUrl);
    setLocalImageFile(file);

    setDoc((previous) => ({
      ...previous,
      imageUrl: previewUrl,
    }));

    addToast('Profile image updated locally', 'success');
  };

  // Toggle availability locally; save using Save Profile
  const toggleAvailability = () => {
    setDoc((previous) => {
      const currentlyAvailable =
        previous.availability === 'Available' || previous.available === true;

      const nextValue = currentlyAvailable ? 'Unavailable' : 'Available';

      return {
        ...previous,
        availability: nextValue,
        available: nextValue === 'Available',
      };
    });

    addToast('Availability changed. Save your profile to apply it.', 'info');
  };

  // Reset profile to server data
  const handleReset = async () => {
    try {
      setLoading(true);

      const doctor = await fetchDoctor();

      setDoc(doctor);
      setImagePreview(doctor.imageUrl || '');
      setLocalImageFile(null);
      setEditing(false);
      setSaveMessage(null);

      addToast('Reset to server profile', 'info');
    } catch (error) {
      console.error('Reset error:', error);

      addToast(error.message || 'Reset failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Save profile
  const handleSave = async () => {
    if (!doc || !id) return;

    const token = localStorage.getItem(STORAGE_KEY);

    if (!token) {
      addToast('Please sign in again. Doctor token not found.', 'error');
      return;
    }

    setSaveMessage({
      type: 'saving',
      text: 'Saving profile...',
    });

    try {
      const form = new FormData();

      const updatableFields = [
        'name',
        'specialization',
        'experience',
        'qualifications',
        'location',
        'about',
        'fee',
        'availability',
        'success',
        'patients',
        'rating',
        'email',
      ];

      updatableFields.forEach((key) => {
        if (doc[key] !== undefined && doc[key] !== null) {
          form.append(key, String(doc[key]));
        }
      });

      form.append('schedule', JSON.stringify(doc.schedule || {}));

      if (localImageFile) {
        form.append('image', localImageFile);
      } else if (doc.imageUrl && !doc.imageUrl.startsWith('blob:')) {
        form.append('imageUrl', doc.imageUrl);
      }

      const response = await fetch(`${API_BASE}/${id}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: form,
      });

      const json = await response.json();

      if (!response.ok) {
        throw new Error(json?.message || 'Failed to save profile');
      }

      const updatedDoctor = normalizeDoctor(json);

      setDoc(updatedDoctor);
      setImagePreview(updatedDoctor.imageUrl || '');
      setLocalImageFile(null);
      setEditing(false);

      setSaveMessage({
        type: 'success',
        text: 'Profile saved successfully!',
      });

      addToast('Profile saved successfully!', 'success');

      setTimeout(() => {
        setSaveMessage(null);
      }, 2500);
    } catch (error) {
      console.error('handleSave error:', error);

      setSaveMessage({
        type: 'error',
        text: error.message || 'Save failed',
      });

      addToast(error.message || 'Save failed', 'error');
    }
  };

  // Profile fields
  const fieldConfigs = doc
    ? [
        {
          icon: User,
          label: 'Name',
          value: doc.name || '',
          onChange: (value) =>
            setDoc((previous) => ({
              ...previous,
              name: value,
            })),
        },
        {
          icon: Briefcase,
          label: 'Specialization',
          value: doc.specialization || '',
          onChange: (value) =>
            setDoc((previous) => ({
              ...previous,
              specialization: value,
            })),
        },
        {
          icon: Clock,
          label: 'Experience',
          value: doc.experience ?? '',
          onChange: (value) =>
            setDoc((previous) => ({
              ...previous,
              experience: value,
            })),
        },
        {
          icon: GraduationCap,
          label: 'Qualifications',
          value: doc.qualifications || '',
          onChange: (value) =>
            setDoc((previous) => ({
              ...previous,
              qualifications: value,
            })),
        },
        {
          icon: MapPin,
          label: 'Location',
          value: doc.location || '',
          onChange: (value) =>
            setDoc((previous) => ({
              ...previous,
              location: value,
            })),
        },
        {
          icon: User,
          label: 'Patients',
          value: doc.patients ?? '',
          onChange: (value) =>
            setDoc((previous) => ({
              ...previous,
              patients: value === '' ? '' : Number(value) || 0,
            })),
        },
        {
          icon: CheckCircle,
          label: 'Success',
          value: doc.success ?? '',
          onChange: (value) =>
            setDoc((previous) => ({
              ...previous,
              success: value === '' ? '' : Number(value) || 0,
            })),
        },
        {
          icon: Star,
          label: 'Rating (out of 5)',
          value: doc.rating ?? '',
          onChange: (value) =>
            setDoc((previous) => ({
              ...previous,
              rating: value === '' ? '' : Number(value) || 0,
            })),
        },
        {
          icon: DollarSign,
          label: 'Fee (INR)',
          value: doc.fee ?? '',
          onChange: (value) =>
            setDoc((previous) => ({
              ...previous,
              fee: value === '' ? '' : Number(value) || 0,
            })),
        },
      ]
    : [];

  if (loading) {
    return (
      <div className={styles.loadingContainer}>
        <div className="text-center">
          <div className={styles.loadingSpinner} />
          <div className={styles.loadingText}>Loading profile...</div>
        </div>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className={styles.loadingContainer}>
        <div className={styles.errorText}>Doctor not found.</div>
      </div>
    );
  }

  const isAvailable =
    doc.availability === 'Available' || doc.available === true;

  return (
    <div className={styles.pageContainer}>
      <div className={styles.maxWidthContainer}>
        {/* Toast notifications */}
        <div className={styles.toastContainer}>
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`${styles.toastBase} ${
                toast.type === 'error'
                  ? styles.toastError
                  : toast.type === 'info'
                    ? styles.toastInfo
                    : styles.toastSuccess
              }`}
            >
              {toast.type === 'error' ? (
                <AlertCircle
                  className={`${styles.toastIcon} ${styles.toastErrorIcon}`}
                />
              ) : (
                <Check
                  className={`${styles.toastIcon} ${styles.toastSuccessIcon}`}
                />
              )}

              <span className={styles.toastText}>{toast.text}</span>
            </div>
          ))}
        </div>

        <div className={styles.mainCard}>
          {/* Profile image header */}
          <div className={styles.headerBackground}>
            <div className={styles.imageContainer}>
              <div className={styles.imageWrapper}>
                <img
                  src={imagePreview || ''}
                  alt={doc.name || 'Doctor profile'}
                  className={styles.profileImage}
                />

                <label className={styles.imageEditButton(editing)}>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className={styles.imageInput}
                    disabled={!editing}
                  />

                  <ImageIcon className={styles.imageEditIcon(editing)} />
                </label>
              </div>
            </div>
          </div>

          <div className={styles.profileContent}>
            {/* Profile heading */}
            <div className={styles.profileHeader}>
              <div className={styles.profileInfo}>
                <h1 className={styles.profileName}>{doc.name}</h1>

                <p className={styles.profileSubtitle}>
                  <Briefcase className={styles.subtitleIcon} />

                  <span className="truncate">
                    {doc.specialization} : {doc.location}
                  </span>
                </p>

                {/* Stats */}
                <div className={styles.statsContainer}>
                  {/* Patients */}
                  <div className={styles.statItem}>
                    <User
                      className={`${styles.statIcon} ${styles.statEmeraldIcon}`}
                    />

                    <div className="flex items-center gap-3">
                      <div className="flex flex-col">
                        <div className={styles.statLabel}>Patients</div>

                        {!editing ? (
                          <div className={styles.statValue}>
                            {doc.patients ?? 0}
                          </div>
                        ) : (
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={doc.patients ?? ''}
                            onChange={(event) =>
                              setDoc((previous) => ({
                                ...previous,
                                patients:
                                  event.target.value === ''
                                    ? ''
                                    : Number(event.target.value),
                              }))
                            }
                            className={styles.statPatientsInput}
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Success */}
                  <div className={styles.statItem}>
                    <CheckCircle
                      className={`${styles.statIcon} ${styles.statEmeraldIcon}`}
                    />

                    <div className="flex flex-col">
                      <div className={styles.statLabel}>Success</div>

                      {!editing ? (
                        <div className={styles.statValue}>
                          {doc.success ?? 0}
                        </div>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={doc.success ?? ''}
                          onChange={(event) =>
                            setDoc((previous) => ({
                              ...previous,
                              success:
                                event.target.value === ''
                                  ? ''
                                  : Number(event.target.value),
                            }))
                          }
                          className={styles.statPatientsInput}
                        />
                      )}
                    </div>
                  </div>

                  {/* Rating */}
                  <div className={styles.ratingStatItem}>
                    <Star className={styles.statAmberIcon('star')} />

                    <div className="flex flex-col">
                      <div className={styles.statAmberLabel}>Rating</div>

                      {!editing ? (
                        <div className={styles.statAmberValue}>
                          {typeof doc.rating === 'number'
                            ? `${doc.rating}/5`
                            : (doc.rating ?? 'N/A')}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            max={5}
                            step={0.1}
                            value={doc.rating ?? ''}
                            onChange={(event) =>
                              setDoc((previous) => ({
                                ...previous,
                                rating:
                                  event.target.value === ''
                                    ? ''
                                    : Number(event.target.value),
                              }))
                            }
                            className={styles.statInput}
                          />

                          <div className="text-sm text-amber-700">/5</div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Fee */}
                  <div className={styles.feeStatItem}>
                    <BadgeIndianRupee className={styles.statAmberIcon()} />

                    {!editing ? (
                      <span className={styles.statAmberValue}>
                        {doc.fee ?? 0}
                      </span>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={doc.fee ?? ''}
                        onChange={(event) =>
                          setDoc((previous) => ({
                            ...previous,
                            fee:
                              event.target.value === ''
                                ? ''
                                : Number(event.target.value),
                          }))
                        }
                        className={styles.statInput}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Profile actions */}
              <div className={styles.actionButtons}>
                <button
                  type="button"
                  onClick={toggleAvailability}
                  className={styles.availabilityToggle(isAvailable)}
                >
                  <div className={styles.toggleTrack(isAvailable)}>
                    <div className={styles.toggleThumb(isAvailable)} />
                  </div>

                  <span className={styles.toggleText(isAvailable)}>
                    {isAvailable ? 'Available' : 'Unavailable'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (editing) {
                      handleReset();
                    } else {
                      setEditing(true);
                    }
                  }}
                  className={styles.editButton}
                >
                  <div className={styles.editButtonContent}>
                    <Edit2 className="w-4 h-4" />

                    <span className="font-medium">
                      {editing ? 'Cancel' : 'Edit Profile'}
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Personal information */}
            <div className={styles.formSection}>
              <h2 className={styles.sectionTitle}>
                <div className={styles.sectionIconContainer}>
                  <User className={styles.sectionIcon} />
                </div>
                Personal Information
              </h2>

              <div className={styles.fieldGrid}>
                {fieldConfigs.map((field, index) => {
                  const FieldIcon = field.icon;

                  return (
                    <div key={index} className={styles.fieldGroup}>
                      <div className={styles.fieldHeader}>
                        <div className={styles.fieldIconContainer(editing)}>
                          <FieldIcon className={styles.fieldIcon} />
                        </div>

                        <label className={styles.fieldLabel}>
                          {field.label}
                        </label>
                      </div>

                      <input
                        value={field.value}
                        onChange={(event) =>
                          editing && field.onChange(event.target.value)
                        }
                        disabled={!editing}
                        readOnly={!editing}
                        className={styles.inputBase(editing)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* About */}
            <div className={styles.formSection}>
              <h2 className={styles.sectionTitle}>
                <div className={styles.sectionIconContainer}>
                  <Briefcase className={styles.sectionIcon} />
                </div>
                About
              </h2>

              <div className="relative">
                <textarea
                  rows={3}
                  value={doc.about || ''}
                  onChange={(event) =>
                    editing &&
                    setDoc((previous) => ({
                      ...previous,
                      about: event.target.value,
                    }))
                  }
                  disabled={!editing}
                  readOnly={!editing}
                  className={styles.aboutTextarea(editing)}
                  placeholder="Tell patients about your expertise, approach, and philosophy..."
                />

                <div className={styles.aboutCharCount}>
                  {(doc.about || '').length}/500
                </div>
              </div>
            </div>

            {/* Schedule */}
            <div className={styles.formSection}>
              <div className={styles.scheduleHeader}>
                <h2 className={styles.sectionTitle}>
                  <div className={styles.sectionIconContainer}>
                    <Calendar className={styles.sectionIcon} />
                  </div>
                  Schedule & Availability
                </h2>

                <div className="flex items-center gap-3">
                  {editing && <AddDate onAdd={addDate} />}

                  {saveMessage && (
                    <div className={styles.saveMessage(saveMessage.type)}>
                      {saveMessage.text}
                    </div>
                  )}
                </div>
              </div>

              {Object.keys(doc.schedule || {}).length === 0 ? (
                <div className={styles.emptySchedule}>
                  <Calendar className={styles.emptyScheduleIcon} />

                  <p className={styles.emptyScheduleText}>
                    No schedule added yet
                  </p>

                  <p className={styles.emptyScheduleSubtext}>
                    Add dates to create time slots
                  </p>
                </div>
              ) : (
                <div className={styles.scheduleGrid}>
                  {Object.entries(doc.schedule)
                    .sort(([a], [b]) => (a > b ? 1 : -1))
                    .map(([date, slots]) => (
                      <div key={date} className={styles.dateCard}>
                        <div className={styles.dateHeader}>
                          <div className="flex items-center gap-3">
                            <div className={styles.dateIconContainer}>
                              <Calendar className={styles.dateIcon} />
                            </div>

                            <div>
                              <div className={styles.dateTitle}>
                                {new Date(date).toLocaleDateString('en-US', {
                                  weekday: 'short',
                                  month: 'short',
                                  day: 'numeric',
                                })}
                              </div>

                              <div className={styles.dateSubtitle}>{date}</div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className={styles.dateSlotCount}>
                              {slots.length} slot
                              {slots.length !== 1 ? 's' : ''}
                            </span>

                            <button
                              type="button"
                              onClick={() => editing && removeDate(date)}
                              disabled={!editing}
                              className={styles.dateDeleteButton(editing)}
                            >
                              <Trash className={styles.dateDeleteIcon} />
                            </button>
                          </div>
                        </div>

                        <div className={styles.timeSlotContainer}>
                          {slots.map((slot, index) => (
                            <div
                              key={`${date}-${slot}-${index}`}
                              className={styles.timeSlotItem}
                            >
                              <div className="flex items-center gap-3">
                                <Clock className={styles.timeSlotIcon} />

                                <span className={styles.timeSlotText}>
                                  {slot}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  editing && removeSlot(date, slot)
                                }
                                disabled={!editing}
                                className={styles.timeSlotDeleteButton(editing)}
                              >
                                <X className={styles.timeSlotDeleteIcon} />
                              </button>
                            </div>
                          ))}

                          {editing && (
                            <div className={styles.addSlotContainer}>
                              <div className="flex items-center gap-2">
                                <input
                                  type="time"
                                  className={styles.addSlotInput}
                                  onKeyDown={(event) => {
                                    if (
                                      event.key === 'Enter' &&
                                      event.currentTarget.value
                                    ) {
                                      addSlot(date, event.currentTarget.value);
                                      event.currentTarget.value = '';
                                    }
                                  }}
                                  onBlur={(event) => {
                                    if (event.currentTarget.value) {
                                      addSlot(date, event.currentTarget.value);
                                      event.currentTarget.value = '';
                                    }
                                  }}
                                />

                                <button
                                  type="button"
                                  onClick={(event) => {
                                    const input =
                                      event.currentTarget
                                        .previousElementSibling;

                                    if (input?.value) {
                                      addSlot(date, input.value);
                                      input.value = '';
                                    }
                                  }}
                                  className={styles.addSlotButton}
                                >
                                  <Plus className={styles.addSlotIcon} />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Bottom actions */}
            <div className={styles.actionsSection}>
              <div className={styles.actionsText}>
                {editing
                  ? 'Make changes and save your profile'
                  : 'View and edit your profile'}
              </div>

              <div className={styles.actionsButtons}>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={loading}
                  className={styles.resetButton}
                >
                  Reset to Server
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!editing || saveMessage?.type === 'saving'}
                  className={styles.saveButton}
                >
                  {saveMessage?.type === 'saving' ? (
                    <div className={styles.saveButtonContent}>
                      <div className={styles.saveSpinner} />
                      <span>Saving...</span>
                    </div>
                  ) : (
                    <>
                      <div className="absolute inset-0 bg-white opacity-0 group-hover:opacity-10 transition-opacity" />

                      <div className={styles.saveButtonContent}>
                        <Save className="w-4 h-4" />
                        <span className="font-medium">Save Profile</span>
                      </div>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <style>{styles.customCSS}</style>
    </div>
  );
}

// Add date component
function AddDate({ onAdd }) {
  const styles = editProfilePageStyles;

  const [value, setValue] = useState('');

  const handleAdd = () => {
    if (!value) return;

    onAdd(value);
    setValue('');
  };

  return (
    <div className={styles.addDateContainer}>
      <input
        type="date"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        min={new Date().toISOString().split('T')[0]}
        className={styles.addDateInput}
        onKeyDown={(event) => event.key === 'Enter' && handleAdd()}
      />

      <button
        type="button"
        onClick={handleAdd}
        className={styles.addDateButton}
      >
        <Plus className={styles.addDateIcon} />
        <span className="font-medium">Add Date</span>
      </button>
    </div>
  );
}
