import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image as ImageIcon,
  Edit2,
  Trash2,
  Check,
  X,
  ChevronDown,
  Search,
  Calendar,
  Plus,
} from 'lucide-react';
import { serviceListStyles as s } from '../assets/dummyStyles';

const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const getTodayISO = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const normalizeAvailability = (service) => {
  if (typeof service?.available === 'boolean') {
    return service.available;
  }

  if (typeof service?.availability === 'string') {
    return service.availability.toLowerCase() === 'available';
  }

  return true;
};

const normalizeInstructions = (instructions) => {
  if (Array.isArray(instructions)) {
    return instructions.map((item) => String(item ?? '')).filter(Boolean);
  }

  if (typeof instructions === 'string') {
    try {
      const parsed = JSON.parse(instructions);

      if (Array.isArray(parsed)) {
        return parsed.map(String).filter(Boolean);
      }
    } catch {
      return instructions
        .split(/\r?\n/)
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }

  return [];
};

const parseTime = (value) => {
  const raw = String(value ?? '').trim();

  if (!raw) {
    return { hour: '10', minute: '00', ampm: 'AM' };
  }

  // 24-hour time, including ISO datetime strings.
  const isoMatch = raw.match(
    /(?:T|\s)(\d{1,2}):(\d{2})(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/i,
  );

  if (isoMatch) {
    const hour24 = Number(isoMatch[1]);
    const minute = String(Number(isoMatch[2])).padStart(2, '0');

    if (hour24 < 0 || hour24 > 23) {
      return { hour: '10', minute: '00', ampm: 'AM' };
    }

    if (hour24 === 0) {
      return { hour: '12', minute, ampm: 'AM' };
    }

    if (hour24 === 12) {
      return { hour: '12', minute, ampm: 'PM' };
    }

    if (hour24 > 12) {
      return {
        hour: String(hour24 - 12),
        minute,
        ampm: 'PM',
      };
    }

    return {
      hour: String(hour24),
      minute,
      ampm: 'AM',
    };
  }

  // 12-hour time, e.g. 10:30 AM.
  const timeMatch = raw.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);

  if (timeMatch) {
    const hour = Number(timeMatch[1]);
    const minute = Number(timeMatch[2]);

    if (hour >= 1 && hour <= 12 && minute >= 0 && minute <= 59) {
      return {
        hour: String(hour),
        minute: String(minute).padStart(2, '0'),
        ampm: (timeMatch[3] || 'AM').toUpperCase(),
      };
    }
  }

  return { hour: '10', minute: '00', ampm: 'AM' };
};

const parseSlotString = (value, index = 0) => {
  const raw = String(value ?? '').trim();

  // Format: 15 Nov 2026 • 10:30 AM
  const humanMatch = raw.match(
    /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s*[•-]\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i,
  );

  if (humanMatch) {
    const monthIndex = MONTHS.findIndex(
      (month) => month.toLowerCase() === humanMatch[2].toLowerCase(),
    );

    if (monthIndex !== -1) {
      return {
        id: `slot-${index}`,
        date: `${humanMatch[3]}-${String(monthIndex + 1).padStart(2, '0')}-${String(Number(humanMatch[1])).padStart(2, '0')}`,
        hour: String(Number(humanMatch[4])),
        minute: humanMatch[5],
        ampm: (humanMatch[6] || 'AM').toUpperCase(),
        raw,
      };
    }
  }

  // ISO datetime or date-only format.
  const isoMatch = raw.match(/^(\d{4}-\d{2}-\d{2})(.*)$/);

  if (isoMatch) {
    const time = parseTime(isoMatch[2]);

    return {
      id: `slot-${index}`,
      date: isoMatch[1],
      ...time,
      raw,
    };
  }

  // A time-only value from a date-keyed slots object.
  const time = parseTime(raw);

  return {
    id: `slot-${index}`,
    date: '',
    ...time,
    raw,
  };
};

const convertSlotsForUI = (slots = []) => {
  if (!Array.isArray(slots)) return [];

  return slots.map((slot, index) => {
    if (typeof slot === 'string') {
      return parseSlotString(slot, index);
    }

    if (!slot || typeof slot !== 'object') {
      return parseSlotString('', index);
    }

    const dateValue = slot.date || slot.slotDate || '';
    const timeValue = slot.time || slot.slotTime || '';

    if (dateValue && timeValue) {
      return {
        id: slot.id || `slot-${index}`,
        date: String(dateValue).slice(0, 10),
        ...parseTime(timeValue),
        raw: `${dateValue} ${timeValue}`,
      };
    }

    if (slot.date && slot.hour) {
      return {
        id: slot.id || `slot-${index}`,
        date: String(slot.date).slice(0, 10),
        hour: String(slot.hour),
        minute: String(slot.minute ?? '00').padStart(2, '0'),
        ampm: String(slot.ampm || 'AM').toUpperCase(),
        raw: slot.raw || '',
      };
    }

    return parseSlotString(slot.value || slot.label || slot.raw || '', index);
  });
};

const convertSlotsMapToArray = (slotsMap) => {
  if (!slotsMap || typeof slotsMap !== 'object') return [];

  const entries =
    slotsMap instanceof Map
      ? Array.from(slotsMap.entries())
      : Object.entries(slotsMap);

  const result = [];

  entries.forEach(([date, values]) => {
    const slotValues = Array.isArray(values) ? values : [values];

    slotValues.forEach((value, index) => {
      if (value == null || value === '') return;

      const parsed = parseSlotString(String(value), result.length);

      result.push({
        ...parsed,
        id: `${date}-${index}`,
        date: String(date).slice(0, 10),
        raw: String(value),
      });
    });
  });

  return result;
};

const normalizeSlots = (slots) => {
  if (Array.isArray(slots)) {
    return convertSlotsForUI(slots);
  }

  if (slots && typeof slots === 'object') {
    return convertSlotsMapToArray(slots);
  }

  return [];
};

const slotDateTimeToMs = (slot) => {
  if (!slot?.date || !/^\d{4}-\d{2}-\d{2}$/.test(slot.date)) {
    return NaN;
  }

  let hour = Number(slot.hour);
  const minute = Number(slot.minute);
  const ampm = String(slot.ampm || '').toUpperCase();

  if (
    !Number.isInteger(hour) ||
    hour < 1 ||
    hour > 12 ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute > 59 ||
    !['AM', 'PM'].includes(ampm)
  ) {
    return NaN;
  }

  if (ampm === 'AM' && hour === 12) hour = 0;
  if (ampm === 'PM' && hour !== 12) hour += 12;

  const [year, month, day] = slot.date.split('-').map(Number);
  const date = new Date(year, month - 1, day, hour, minute, 0, 0);

  // Reject impossible dates such as February 31.
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return NaN;
  }

  return date.getTime();
};

const sortSlotsForDisplay = (slots = []) => {
  const today = getTodayISO();

  return [...slots].sort((a, b) => {
    const aDate = a.date || '';
    const bDate = b.date || '';

    const aPast = aDate < today;
    const bPast = bDate < today;

    // Past dates first, newest past date first.
    if (aPast !== bPast) return aPast ? -1 : 1;

    if (aDate !== bDate) {
      return aPast ? bDate.localeCompare(aDate) : aDate.localeCompare(bDate);
    }

    const aTime = slotDateTimeToMs(a);
    const bTime = slotDateTimeToMs(b);

    return (
      (Number.isNaN(aTime) ? Infinity : aTime) -
      (Number.isNaN(bTime) ? Infinity : bTime)
    );
  });
};

const formatDateHuman = (dateString) => {
  if (!dateString) return '';

  const parts = dateString.split('-');

  if (parts.length !== 3) return dateString;

  const [year, month, day] = parts;
  const monthName = MONTHS[Number(month) - 1] || month;

  return `${Number(day)} ${monthName} ${year}`;
};

const slotsToFormattedStrings = (slots = []) => {
  return slots.map((slot) => {
    const dateParts = String(slot.date || '').split('-');

    if (dateParts.length !== 3) {
      return `${slot.hour}:${String(slot.minute).padStart(2, '0')} ${slot.ampm}`;
    }

    const [year, month, day] = dateParts;
    const monthName = MONTHS[Number(month) - 1] || MONTHS[0];

    return `${String(Number(day)).padStart(2, '0')} ${monthName} ${year} • ${String(slot.hour).padStart(2, '0')}:${String(slot.minute).padStart(2, '0')} ${slot.ampm}`;
  });
};

const normalizeService = (service) => {
  const instructions = normalizeInstructions(
    service?.instructions ?? service?.preInstructions,
  );

  return {
    id: service?._id || service?.id,
    name: service?.name || '',
    about: service?.about || '',
    instructions,
    instructionsText: instructions.join('\n'),
    price: service?.price ?? service?.fee ?? 0,
    available: normalizeAvailability(service),
    image:
      service?.imageUrl ||
      service?.image ||
      service?.imageSrc ||
      service?.imageSmall ||
      '',
    slots: sortSlotsForDisplay(normalizeSlots(service?.slots)),
    _raw: service,
  };
};

export default function ListServicePage() {
  const [services, setServices] = useState([]);
  const [openDetails, setOpenDetails] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('all');
  const [editForm, setEditForm] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const fileRef = useRef(null);
  const toastTimers = useRef([]);
  const imagePreviewRef = useRef('');

  const todayISO = getTodayISO();

  const getRequestOptions = useCallback((options = {}) => {
    const token = localStorage.getItem('authToken');

    return {
      credentials: 'include',
      ...options,
      headers: {
        ...(options.headers || {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    };
  }, []);

  const addToast = useCallback(
    (
      message,
      type = 'success',
      ttl = 3000,
      position = 'bottom-right',
      animated = false,
    ) => {
      const id = `${Date.now()}-${Math.random()}`;

      setToasts((previous) => [
        ...previous,
        { id, message, type, position, animated },
      ]);

      const timer = setTimeout(() => {
        setToasts((previous) => previous.filter((toast) => toast.id !== id));
      }, ttl);

      toastTimers.current.push(timer);
    },
    [],
  );

  const fetchServices = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch(
        `${API_BASE}/api/services`,
        getRequestOptions(),
      );

      const body = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(body?.message || 'Failed to load services');
      }

      const items = Array.isArray(body)
        ? body
        : body?.data || body?.services || body?.items || [];

      if (!Array.isArray(items)) {
        throw new Error('Unexpected services response from server');
      }

      setServices(items.map(normalizeService));
    } catch (error) {
      console.error('fetchServices error:', error);
      addToast(error.message || 'Unable to load services', 'error');
      setServices([]);
    } finally {
      setLoading(false);
    }
  }, [getRequestOptions, addToast]);

  useEffect(() => {
    fetchServices();

    return () => {
      toastTimers.current.forEach(clearTimeout);

      if (imagePreviewRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(imagePreviewRef.current);
      }
    };
  }, [fetchServices]);

  const toggleDetails = (id) => {
    setOpenDetails((previous) => ({
      ...previous,
      [id]: !previous[id],
    }));
  };

  const releaseImagePreview = () => {
    if (imagePreviewRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(imagePreviewRef.current);
    }

    imagePreviewRef.current = '';
  };

  const startEdit = async (service) => {
    let latest = service._raw || service;

    try {
      const response = await fetch(
        `${API_BASE}/api/services/${service.id}`,
        getRequestOptions(),
      );

      const body = await response.json().catch(() => null);

      if (response.ok && body) {
        latest = body.data || body.service || body;
      }
    } catch (error) {
      console.warn('Could not fetch latest service details:', error);
    }

    const normalized = normalizeService(latest);

    releaseImagePreview();

    setEditingId(normalized.id);
    setEditForm({
      id: normalized.id,
      name: normalized.name,
      about: normalized.about,
      instructionsText: normalized.instructionsText,
      price: normalized.price,
      available: normalized.available,
      imagePreview: normalized.image,
      imageFile: null,
      slots: sortSlotsForDisplay(normalized.slots),
    });

    setOpenDetails((previous) => ({
      ...previous,
      [normalized.id]: true,
    }));
  };

  const cancelEdit = () => {
    releaseImagePreview();

    setEditingId(null);
    setEditForm(null);

    if (fileRef.current) {
      fileRef.current.value = '';
    }
  };

  const validateSlots = (slots = []) => {
    const now = Date.now();

    for (const slot of slots) {
      if (!slot?.date) {
        return {
          valid: false,
          message: 'Please select a date for every slot.',
        };
      }

      if (!/^\d{4}-\d{2}-\d{2}$/.test(slot.date)) {
        return {
          valid: false,
          message: 'Please provide a valid slot date.',
        };
      }

      const timestamp = slotDateTimeToMs(slot);

      if (Number.isNaN(timestamp)) {
        return {
          valid: false,
          message: 'Please check the date and time of every slot.',
        };
      }

      if (timestamp <= now) {
        return {
          valid: false,
          message: 'One or more slots are in the past. Choose a future time.',
        };
      }
    }

    return { valid: true };
  };

  const findDuplicateInSlots = (slots = []) => {
    const seen = new Set();

    for (const slot of slots) {
      const key = `${slot.date}|${slotDateTimeToMs(slot)}`;

      if (seen.has(key)) return slot;

      seen.add(key);
    }

    return null;
  };

  const saveEdit = async () => {
    if (!editForm || saving) return;

    if (!editForm.name.trim()) {
      addToast('Please enter a service name.', 'error');
      return;
    }

    if (
      Number(editForm.price) < 0 ||
      !Number.isFinite(Number(editForm.price))
    ) {
      addToast('Please enter a valid service price.', 'error');
      return;
    }

    const slots = editForm.slots || [];

    if (slots.length > 0) {
      const validation = validateSlots(slots);

      if (!validation.valid) {
        addToast(validation.message, 'error');
        return;
      }

      const duplicate = findDuplicateInSlots(slots);

      if (duplicate) {
        addToast(
          `Duplicate slot detected: ${formatDateHuman(duplicate.date)} — ${duplicate.hour}:${duplicate.minute} ${duplicate.ampm}`,
          'error',
          4000,
          'top-right',
          true,
        );
        return;
      }
    }

    setSaving(true);

    try {
      const formData = new FormData();

      formData.append('name', editForm.name.trim());
      formData.append('about', editForm.about || '');
      formData.append('price', String(Number(editForm.price) || 0));

      formData.append(
        'availability',
        editForm.available ? 'available' : 'unavailable',
      );

      // Also send the boolean field for controllers that use `available`.
      formData.append('available', String(Boolean(editForm.available)));

      const instructions = (editForm.instructionsText || '')
        .split(/\r?\n/)
        .map((item) => item.trim())
        .filter(Boolean);

      formData.append('instructions', JSON.stringify(instructions));

      formData.append('slots', JSON.stringify(slotsToFormattedStrings(slots)));

      if (editForm.imageFile) {
        formData.append('image', editForm.imageFile);
      }

      const response = await fetch(
        `${API_BASE}/api/services/${editForm.id}`,
        getRequestOptions({
          method: 'PUT',
          body: formData,
        }),
      );

      const body = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(body?.message || 'Failed to update service');
      }

      addToast('Service updated successfully', 'success');
      cancelEdit();

      // Refresh from the backend so the UI reflects the saved document.
      await fetchServices();

      window.dispatchEvent(new Event('services:updated'));
    } catch (error) {
      console.error('saveEdit error:', error);
      addToast(error.message || 'Network error while saving', 'error');
    } finally {
      setSaving(false);
    }
  };

  const removeService = async (id) => {
    if (!id || deletingId) return;

    const confirmed = window.confirm(
      'Are you sure you want to remove this service?',
    );

    if (!confirmed) return;

    setDeletingId(id);

    try {
      const response = await fetch(
        `${API_BASE}/api/services/${id}`,
        getRequestOptions({ method: 'DELETE' }),
      );

      const body = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(body?.message || 'Failed to remove service');
      }

      setServices((previous) =>
        previous.filter((service) => service.id !== id),
      );

      setOpenDetails((previous) => {
        const updated = { ...previous };
        delete updated[id];
        return updated;
      });

      if (editingId === id) {
        cancelEdit();
      }

      addToast('Service removed successfully', 'success');
      window.dispatchEvent(new Event('services:updated'));
    } catch (error) {
      console.error('removeService error:', error);
      addToast(error.message || 'Network error while removing', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const onImageFileChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      addToast('Please select a valid image file.', 'error');
      event.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      addToast('Image size must be 5 MB or less.', 'error');
      event.target.value = '';
      return;
    }

    releaseImagePreview();

    const previewUrl = URL.createObjectURL(file);
    imagePreviewRef.current = previewUrl;

    setEditForm((previous) => ({
      ...previous,
      imagePreview: previewUrl,
      imageFile: file,
    }));
  };

  const addNewSlot = () => {
    setEditForm((previous) => ({
      ...previous,
      slots: [
        ...(previous.slots || []),
        {
          id: `slot-${Date.now()}-${Math.random()}`,
          date: todayISO,
          hour: '10',
          minute: '00',
          ampm: 'AM',
        },
      ],
    }));
  };

  const updateSlot = (slotId, field, value) => {
    setEditForm((previous) => {
      const updatedSlots = (previous.slots || []).map((slot) =>
        slot.id === slotId ? { ...slot, [field]: value } : slot,
      );

      return {
        ...previous,
        slots: updatedSlots,
      };
    });
  };

  const removeSlot = (slotId) => {
    setEditForm((previous) => ({
      ...previous,
      slots: (previous.slots || []).filter((slot) => slot.id !== slotId),
    }));
  };

  const filtered = services
    .filter((service) =>
      String(service.name || '')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    )
    .filter((service) => {
      if (filterMode === 'available') return service.available === true;
      if (filterMode === 'unavailable') return service.available === false;
      return true;
    });

  return (
    <div className={s.pageContainer}>
      {/* Header */}
      <div className={s.headerContainer}>
        <div className="w-full md:w-auto">
          <h1 className={s.headerTitle}>Services</h1>
          <p className={s.headerSubtitle}>
            Manage your services — edit, schedule slots or remove
          </p>
        </div>

        <div className={s.filterContainer}>
          <div className={s.filterButtonsContainer}>
            {['all', 'available', 'unavailable'].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`${s.filterButton} ${
                  filterMode === mode
                    ? s.filterButtonActive
                    : s.filterButtonInactive
                } ${s.cursorPointer}`}
              >
                {mode === 'all'
                  ? 'All'
                  : mode === 'available'
                    ? 'Available'
                    : 'Unavailable'}
              </button>
            ))}
          </div>

          <div className={s.searchContainer}>
            <div className={s.searchIcon}>
              <Search className={s.searchIconSvg} />
            </div>

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search services..."
              className={s.searchInput}
            />
          </div>
        </div>
      </div>

      {/* Services grid */}
      {loading ? (
        <div className={s.emptyState}>Loading services...</div>
      ) : (
        <>
          <div className={s.servicesGrid}>
            {filtered.map((service) => {
              const isOpen = Boolean(openDetails[service.id]);
              const isEditing = editingId === service.id;

              return (
                <div key={service.id} className={s.serviceCard}>
                  <div
                    className={s.serviceCardContent}
                    onClick={() => toggleDetails(service.id)}
                  >
                    <div className={s.serviceImageContainer}>
                      {service.image ? (
                        <img
                          src={service.image}
                          alt={service.name || 'Service'}
                          className={s.serviceImage}
                        />
                      ) : (
                        <div className={s.serviceImagePlaceholder}>
                          <ImageIcon />
                        </div>
                      )}
                    </div>

                    <div className={s.serviceInfoContainer}>
                      <div className={s.serviceHeader}>
                        <div className="min-w-0">
                          <h2 className={s.serviceName}>
                            {service.name || 'Untitled service'}
                          </h2>
                          <p className={s.serviceDescription}>
                            {service.about}
                          </p>
                        </div>

                        <div className={s.servicePriceContainer}>
                          <div className={s.servicePrice}>₹{service.price}</div>

                          <div
                            className={`${s.availabilityBadge} ${
                              service.available
                                ? s.availabilityAvailable
                                : s.availabilityUnavailable
                            }`}
                          >
                            {service.available ? (
                              <>
                                <Check className="w-3 h-3" />
                                Available
                              </>
                            ) : (
                              <>
                                <X className="w-3 h-3" />
                                Unavailable
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className={s.slotsInfo}>
                        <Calendar className="w-4 h-4" />
                        <span>
                          {service.slots.length} slot
                          {service.slots.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                    </div>

                    <div className={s.chevronContainer}>
                      <ChevronDown
                        className={`${s.chevronIcon} ${
                          isOpen ? s.chevronOpen : s.chevronClosed
                        }`}
                      />
                    </div>
                  </div>

                  <div
                    className={`${s.detailsContainer} ${
                      isOpen ? s.block : s.hidden
                    }`}
                  >
                    {isEditing && editForm ? (
                      <div className={s.editForm}>
                        <div className={s.editImageContainer}>
                          <div className={s.editImagePreview}>
                            {editForm.imagePreview ? (
                              <img
                                src={editForm.imagePreview}
                                alt="Service preview"
                                className={s.serviceImage}
                              />
                            ) : (
                              <div className={s.serviceImagePlaceholder}>
                                <ImageIcon />
                              </div>
                            )}
                          </div>

                          <div className={s.editFormFields}>
                            <input
                              className={s.inputBase}
                              value={editForm.name}
                              onChange={(event) =>
                                setEditForm((previous) => ({
                                  ...previous,
                                  name: event.target.value,
                                }))
                              }
                              placeholder="Service name"
                            />

                            <input
                              className={`${s.inputBase} mt-1`}
                              value={editForm.price}
                              onChange={(event) =>
                                setEditForm((previous) => ({
                                  ...previous,
                                  price: event.target.value,
                                }))
                              }
                              type="number"
                              min="0"
                              placeholder="Price"
                            />

                            <div className={s.availabilitySelectContainer}>
                              <label className={s.availabilityLabel}>
                                Availability
                              </label>

                              <select
                                value={editForm.available ? 'true' : 'false'}
                                onChange={(event) =>
                                  setEditForm((previous) => ({
                                    ...previous,
                                    available: event.target.value === 'true',
                                  }))
                                }
                                className={s.availabilitySelect}
                              >
                                <option value="true">Available</option>
                                <option value="false">Unavailable</option>
                              </select>
                            </div>

                            <div className={s.fileInputContainer}>
                              <label className={s.fileInputLabel}>
                                Change image
                              </label>

                              <input
                                ref={fileRef}
                                onChange={onImageFileChange}
                                type="file"
                                accept="image/*"
                                className={s.fileInput}
                              />
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className={s.formLabel}>About</label>
                          <textarea
                            className={`${s.inputBase} ${s.textarea}`}
                            value={editForm.about}
                            onChange={(event) =>
                              setEditForm((previous) => ({
                                ...previous,
                                about: event.target.value,
                              }))
                            }
                          />
                        </div>

                        <div>
                          <label className={s.formLabel}>
                            Instructions (one per line)
                          </label>
                          <textarea
                            className={`${s.inputBase} ${s.textareaInstructions}`}
                            value={editForm.instructionsText}
                            onChange={(event) =>
                              setEditForm((previous) => ({
                                ...previous,
                                instructionsText: event.target.value,
                              }))
                            }
                          />
                        </div>

                        <div>
                          <div className={s.slotsHeader}>
                            <label className={s.formLabelSmall}>Slots</label>

                            <button
                              onClick={addNewSlot}
                              type="button"
                              className={`${s.addSlotButton} ${s.cursorPointer}`}
                            >
                              <Plus className="w-4 h-4" />
                              Add slot
                            </button>
                          </div>

                          <div className={s.slotsContainer}>
                            {(editForm.slots || []).map((slot) => (
                              <div key={slot.id} className={s.slotRow}>
                                <input
                                  type="date"
                                  value={slot.date}
                                  onChange={(event) =>
                                    updateSlot(
                                      slot.id,
                                      'date',
                                      event.target.value,
                                    )
                                  }
                                  required
                                  min={todayISO}
                                  className={s.slotDateInput}
                                />

                                <div className={s.slotTimeContainer}>
                                  <select
                                    value={slot.hour}
                                    onChange={(event) =>
                                      updateSlot(
                                        slot.id,
                                        'hour',
                                        event.target.value,
                                      )
                                    }
                                    required
                                    className={s.slotSelect}
                                  >
                                    {Array.from(
                                      { length: 12 },
                                      (_, index) => index + 1,
                                    ).map((hour) => (
                                      <option key={hour} value={String(hour)}>
                                        {hour}
                                      </option>
                                    ))}
                                  </select>

                                  <select
                                    value={slot.minute}
                                    onChange={(event) =>
                                      updateSlot(
                                        slot.id,
                                        'minute',
                                        event.target.value,
                                      )
                                    }
                                    required
                                    className={s.slotSelect}
                                  >
                                    {Array.from(
                                      { length: 60 },
                                      (_, index) => index,
                                    ).map((minute) => (
                                      <option
                                        key={minute}
                                        value={String(minute).padStart(2, '0')}
                                      >
                                        {String(minute).padStart(2, '0')}
                                      </option>
                                    ))}
                                  </select>

                                  <select
                                    value={slot.ampm}
                                    onChange={(event) =>
                                      updateSlot(
                                        slot.id,
                                        'ampm',
                                        event.target.value,
                                      )
                                    }
                                    required
                                    className={s.slotSelect}
                                  >
                                    <option value="AM">AM</option>
                                    <option value="PM">PM</option>
                                  </select>
                                </div>

                                <div className="shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => removeSlot(slot.id)}
                                    className={s.removeSlotButton}
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className={s.formActions}>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            disabled={saving}
                            className={s.cancelButton}
                          >
                            Cancel
                          </button>

                          <button
                            type="button"
                            onClick={saveEdit}
                            disabled={saving}
                            className={s.saveButton}
                          >
                            {saving ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className={s.viewSection}>
                        <div>
                          <h3 className={s.viewSectionTitle}>About</h3>
                          <p className={s.viewSectionContent}>
                            {service.about || 'No description available.'}
                          </p>
                        </div>

                        <div>
                          <h3 className={s.viewSectionTitle}>Instructions</h3>
                          <ul className={s.instructionsList}>
                            {service.instructions.map((instruction, index) => (
                              <li key={index}>{instruction}</li>
                            ))}
                          </ul>
                        </div>

                        <div>
                          <h3 className={s.viewSectionTitle}>Slots</h3>

                          <div className={s.slotsList}>
                            {service.slots.length === 0 ? (
                              <div className={s.noSlotsMessage}>
                                No slots scheduled
                              </div>
                            ) : (
                              sortSlotsForDisplay(service.slots).map((slot) => (
                                <div key={slot.id} className={s.slotItem}>
                                  <Calendar className={s.slotIcon} />
                                  <div>
                                    {formatDateHuman(slot.date)} — {slot.hour}:
                                    {String(slot.minute).padStart(2, '0')}{' '}
                                    {slot.ampm}
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        <div className={s.viewActions}>
                          <button
                            type="button"
                            onClick={() => startEdit(service)}
                            className={`${s.editButton} ${s.cursorPointer}`}
                          >
                            <Edit2 className="w-4 h-4 text-emerald-600" />
                            <span className={s.textEmerald700}>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => removeService(service.id)}
                            disabled={deletingId === service.id}
                            className={`${s.removeButton} ${s.cursorPointer}`}
                          >
                            <Trash2 className="w-4 h-4" />
                            {deletingId === service.id
                              ? 'Removing...'
                              : 'Remove'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {filtered.length === 0 && (
            <div className={s.emptyState}>No services match your search.</div>
          )}
        </>
      )}

      {/* Top-right toast notifications */}
      <div className={s.toastContainerTop}>
        {toasts
          .filter((toast) => toast.position === 'top-right')
          .map((toast) => (
            <div
              key={toast.id}
              className={`${s.toast} ${toast.animated ? s.toastAnimated : ''}`}
            >
              <div
                className={`${s.toastInner} ${
                  toast.type === 'success' ? s.toastSuccess : s.toastError
                }`}
              >
                <div className={s.toastContent}>
                  <div
                    className={
                      toast.type === 'success'
                        ? s.toastIconSuccess
                        : s.toastIconError
                    }
                  >
                    {toast.type === 'success' ? (
                      <Check className={s.toastIconSvg} />
                    ) : (
                      <X className={s.toastIconSvg} />
                    )}
                  </div>

                  <div className={s.toastMessage}>{toast.message}</div>

                  <button
                    type="button"
                    onClick={() =>
                      setToasts((previous) =>
                        previous.filter((item) => item.id !== toast.id),
                      )
                    }
                    className={s.toastCloseButton}
                  >
                    <X className={s.toastCloseIcon} />
                  </button>
                </div>
              </div>
            </div>
          ))}
      </div>

      {/* Bottom-right toast notifications */}
      <div className={s.toastContainerBottom}>
        {toasts
          .filter((toast) => toast.position === 'bottom-right')
          .map((toast) => (
            <div key={toast.id} className={s.toast}>
              <div
                className={`${s.toastInner} ${
                  toast.type === 'success' ? s.toastSuccess : s.toastError
                }`}
              >
                <div className={s.toastContent}>
                  <div
                    className={
                      toast.type === 'success'
                        ? s.toastIconSuccess
                        : s.toastIconError
                    }
                  >
                    {toast.type === 'success' ? (
                      <Check className={s.toastIconSvg} />
                    ) : (
                      <X className={s.toastIconSvg} />
                    )}
                  </div>

                  <div className={s.toastMessage}>{toast.message}</div>

                  <button
                    type="button"
                    onClick={() =>
                      setToasts((previous) =>
                        previous.filter((item) => item.id !== toast.id),
                      )
                    }
                    className={s.toastCloseButton}
                  >
                    <X className={s.toastCloseIcon} />
                  </button>
                </div>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
