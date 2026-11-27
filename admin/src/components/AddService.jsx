import { useEffect, useRef, useState } from 'react';

import { addServiceStyles } from '../assets/dummyStyles';

import {
  AlertTriangle,
  Calendar,
  CheckCheck,
  CheckCircle,
  Clock,
  Image,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';

const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

const months = [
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

const hours = Array.from({ length: 12 }, (_, i) =>
  String(i + 1).padStart(2, '0'),
);

const minutes = Array.from({ length: 12 }, (_, i) =>
  String(i * 5).padStart(2, '0'),
);

const ampm = ['AM', 'PM'];

const AddService = ({ serviceId }) => {
  const fileRef = useRef(null);
  const toastTimerRef = useRef(null);

  const [imagePreview, setImagePreview] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [hasExistingImage, setHasExistingImage] = useState(false);
  const [existingImageUrl, setExistingImageUrl] = useState('');
  const [removeImage, setRemoveImage] = useState(false);

  const [serviceName, setServiceName] = useState('');
  const [about, setAbout] = useState('');
  const [price, setPrice] = useState('');
  const [availability, setAvailability] = useState('available');

  const [instructions, setInstructions] = useState(['']);
  const [slots, setSlots] = useState([]);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentDate = now.getDate();

  const years = Array.from({ length: 5 }, (_, i) => currentYear + i);

  const [slotDay, setSlotDay] = useState(String(currentDate));
  const [slotMonth, setSlotMonth] = useState(String(currentMonth));
  const [slotYear, setSlotYear] = useState(String(currentYear));

  const [slotHour, setSlotHour] = useState('11');
  const [slotMinute, setSlotMinute] = useState('00');
  const [slotAmPm, setSlotAmPm] = useState('AM');

  const [submitting, setSubmitting] = useState(false);
  const [loadingService, setLoadingService] = useState(Boolean(serviceId));
  const [toast, setToast] = useState(null);
  const [errors, setErrors] = useState({});

  const selectedYearNum = Number(slotYear);
  const selectedMonthNum = Number(slotMonth);

  const daysInSelectedMonth = new Date(
    selectedYearNum,
    selectedMonthNum + 1,
    0,
  ).getDate();

  const days = Array.from({ length: daysInSelectedMonth }, (_, i) =>
    String(i + 1),
  );

  // API headers. Do not manually set Content-Type for FormData.
  function getRequestOptions() {
    const headers = {};
    const token = localStorage.getItem('authToken');

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    return {
      credentials: 'include',
      headers,
    };
  }

  function showToast(type, title, message) {
    setToast({ type, title, message });

    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }

    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3500);
  }

  function revokePreview(url) {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  }

  // Clean up toast timer and temporary image preview on unmount.
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Keep the selected date valid when month or year changes.
  useEffect(() => {
    if (Number(slotDay) > daysInSelectedMonth) {
      setSlotDay(String(daysInSelectedMonth));
    }

    if (selectedYearNum === currentYear && selectedMonthNum < currentMonth) {
      setSlotMonth(String(currentMonth));
      setSlotDay(String(currentDate));
    } else if (
      selectedYearNum === currentYear &&
      selectedMonthNum === currentMonth &&
      Number(slotDay) < currentDate
    ) {
      setSlotDay(String(currentDate));
    }
  }, [
    slotMonth,
    slotYear,
    daysInSelectedMonth,
    selectedYearNum,
    selectedMonthNum,
    currentYear,
    currentMonth,
    currentDate,
    slotDay,
  ]);

  // Load existing service when editing.
  useEffect(() => {
    let mounted = true;

    async function loadService() {
      if (!serviceId) {
        setLoadingService(false);
        return;
      }

      setLoadingService(true);

      try {
        const response = await fetch(
          `${API_BASE}/api/services/${encodeURIComponent(serviceId)}`,
          getRequestOptions(),
        );

        const payload = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(
            payload?.message || `Could not load service (${response.status})`,
          );
        }

        const data =
          payload?.data?.service ||
          payload?.data ||
          payload?.service ||
          payload;

        if (!data || !mounted) return;

        setServiceName(data.name || '');
        setAbout(data.about || data.description || '');
        setPrice(data.price != null ? String(data.price) : '');

        const isAvailable =
          data.available ??
          String(data.availability || '').toLowerCase() === 'available';

        setAvailability(isAvailable ? 'available' : 'unavailable');

        setInstructions(
          Array.isArray(data.instructions) && data.instructions.length
            ? data.instructions
            : [''],
        );

        // Supports an array of slots or a Map-like object from the API.
        const serviceSlots = Array.isArray(data.slots)
          ? data.slots
          : data.slots && typeof data.slots === 'object'
            ? Object.values(data.slots)
            : [];

        setSlots(
          serviceSlots
            .map((slot) =>
              typeof slot === 'string' ? slot : slot?.label || slot?.time || '',
            )
            .filter(Boolean),
        );

        if (data.imageUrl) {
          setImagePreview(data.imageUrl);
          setExistingImageUrl(data.imageUrl);
          setHasExistingImage(true);
          setRemoveImage(false);
        } else {
          setImagePreview(null);
          setExistingImageUrl('');
          setHasExistingImage(false);
          setRemoveImage(false);
        }
      } catch (err) {
        console.error('Load service error:', err);

        if (mounted) {
          showToast(
            'error',
            'Load failed',
            err.message || 'Could not load service for editing.',
          );
        }
      } finally {
        if (mounted) setLoadingService(false);
      }
    }

    loadService();

    return () => {
      mounted = false;
    };
  }, [serviceId]);

  // Image selection
  function handleImageChange(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('error', 'Invalid file', 'Please select an image file.');
      event.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast(
        'error',
        'Image too large',
        'Please select an image under 5 MB.',
      );
      event.target.value = '';
      return;
    }

    revokePreview(imagePreview);

    const previewUrl = URL.createObjectURL(file);

    setImageFile(file);
    setImagePreview(previewUrl);
    setRemoveImage(false);
    setErrors((previous) => ({ ...previous, image: false }));
  }

  function handleRemoveImage() {
    revokePreview(imagePreview);

    setImagePreview(null);
    setImageFile(null);
    setRemoveImage(true);

    if (fileRef.current) {
      fileRef.current.value = '';
    }
  }

  function handleRestoreImage() {
    setRemoveImage(false);

    if (existingImageUrl) {
      setImagePreview(existingImageUrl);
    }
  }

  // Instruction helpers
  function addInstruction() {
    setInstructions((previous) => [...previous, '']);
  }

  function updateInstruction(index, value) {
    setInstructions((previous) =>
      previous.map((item, i) => (i === index ? value : item)),
    );
  }

  function removeInstruction(index) {
    setInstructions((previous) => previous.filter((_, i) => i !== index));
  }

  // Reset form
  function resetForm() {
    revokePreview(imagePreview);

    setImagePreview(null);
    setImageFile(null);
    setHasExistingImage(false);
    setExistingImageUrl('');
    setRemoveImage(false);

    setServiceName('');
    setAbout('');
    setPrice('');
    setAvailability('available');

    setInstructions(['']);
    setSlots([]);
    setErrors({});

    setSlotDay(String(currentDate));
    setSlotMonth(String(currentMonth));
    setSlotYear(String(currentYear));

    setSlotHour('11');
    setSlotMinute('00');
    setSlotAmPm('AM');

    if (fileRef.current) {
      fileRef.current.value = '';
    }
  }

  // Convert selected 12-hour time into a Date object.
  function selectedDateTime() {
    let hour = Number(slotHour);

    if (slotAmPm === 'AM' && hour === 12) {
      hour = 0;
    } else if (slotAmPm === 'PM' && hour !== 12) {
      hour += 12;
    }

    return new Date(
      Number(slotYear),
      Number(slotMonth),
      Number(slotDay),
      hour,
      Number(slotMinute),
      0,
      0,
    );
  }

  function isSelectedDateTimeInPast() {
    return selectedDateTime().getTime() <= Date.now();
  }

  // Add a new service slot.
  function addSlot() {
    const day = String(slotDay).padStart(2, '0');
    const month = months[Number(slotMonth)];
    const formatted = `${day} ${month} ${slotYear} • ${slotHour}:${slotMinute} ${slotAmPm}`;

    if (isSelectedDateTimeInPast()) {
      showToast(
        'error',
        'Past time',
        'You cannot add a time slot in the past. Select a future date and time.',
      );

      setErrors((previous) => ({ ...previous, slots: true }));
      return;
    }

    if (slots.includes(formatted)) {
      showToast(
        'error',
        'Duplicate slot',
        'This time slot has already been added.',
      );
      return;
    }

    setSlots((previous) => [...previous, formatted]);
    setErrors((previous) => ({ ...previous, slots: false }));

    showToast('success', 'Slot added', `Time slot added: ${formatted}`);
  }

  function removeSlot(index) {
    const removedSlot = slots[index];

    setSlots((previous) => previous.filter((_, i) => i !== index));

    showToast('info', 'Slot removed', `Removed: ${removedSlot}`);
  }

  // Validate all required fields.
  function validate() {
    const newErrors = {};

    if (!imageFile && (!hasExistingImage || removeImage)) {
      newErrors.image = true;
    }

    if (!serviceName.trim()) {
      newErrors.serviceName = true;
    }

    if (!about.trim()) {
      newErrors.about = true;
    }

    const numericPrice = Number(String(price).replace(/[^\d.-]/g, ''));

    if (
      !String(price).trim() ||
      !Number.isFinite(numericPrice) ||
      numericPrice < 0
    ) {
      newErrors.price = true;
    }

    if (!instructions.some((instruction) => instruction.trim())) {
      newErrors.instructions = true;
    }

    if (!slots.length) {
      newErrors.slots = true;
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  }

  // Create or update service.
  async function handleSubmit(event) {
    event.preventDefault();

    if (submitting) return;

    if (!validate()) {
      showToast(
        'error',
        'Missing or invalid fields',
        'Please check all required fields before submitting.',
      );
      return;
    }

    setSubmitting(true);

    try {
      const formData = new FormData();

      formData.append('name', serviceName.trim());
      formData.append('about', about.trim());

      const numericPrice = Number(String(price).replace(/[^\d.-]/g, ''));

      formData.append('price', String(numericPrice));
      formData.append('availability', availability);
      formData.append('available', String(availability === 'available'));

      formData.append(
        'instructions',
        JSON.stringify(instructions.map((item) => item.trim()).filter(Boolean)),
      );

      formData.append('slots', JSON.stringify(slots));

      if (imageFile) {
        formData.append('image', imageFile);
      }

      if (removeImage) {
        formData.append('removeImage', 'true');
      }

      const isEditing = Boolean(serviceId);

      const url = isEditing
        ? `${API_BASE}/api/services/${encodeURIComponent(serviceId)}`
        : `${API_BASE}/api/services`;

      const response = await fetch(url, {
        method: isEditing ? 'PUT' : 'POST',
        body: formData,
        ...getRequestOptions(),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || data?.success === false) {
        throw new Error(
          data?.message || `Unable to save service (${response.status})`,
        );
      }

      showToast(
        'success',
        isEditing ? 'Service updated' : 'Service added',
        `${serviceName} saved successfully with ${slots.length} slot(s).`,
      );

      window.dispatchEvent(new Event('services:updated'));

      if (!isEditing) {
        resetForm();
      } else {
        const saved =
          data?.data?.service || data?.data || data?.service || null;

        if (saved) {
          setHasExistingImage(Boolean(saved.imageUrl));
          setExistingImageUrl(saved.imageUrl || '');
          setImagePreview(saved.imageUrl || null);
        } else if (imageFile) {
          setHasExistingImage(false);
          setExistingImageUrl('');
        }

        setImageFile(null);
        setRemoveImage(false);

        if (fileRef.current) {
          fileRef.current.value = '';
        }
      }
    } catch (err) {
      console.error('Service submit error:', err);

      showToast(
        'error',
        'Save failed',
        err.message || 'Could not reach the server.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingService) {
    return (
      <div className={addServiceStyles.container.main}>
        <div className={addServiceStyles.states?.loading || 'p-8 text-center'}>
          Loading service details...
        </div>
      </div>
    );
  }

  return (
    <div className={addServiceStyles.container.main}>
      {/* Toast */}
      <div className={addServiceStyles.toast.container}>
        {toast && (
          <div
            className={`${addServiceStyles.toast.toastBase} ${
              toast.type === 'error'
                ? addServiceStyles.toast.toastError
                : toast.type === 'info'
                  ? addServiceStyles.toast.toastInfo
                  : addServiceStyles.toast.toastSuccess
            } animate-slideIn`}
          >
            <div className={addServiceStyles.toast.iconContainer(toast.type)}>
              {toast.type === 'error' ? (
                <AlertTriangle className="w-5 h-5" />
              ) : toast.type === 'info' ? (
                <Clock className="w-5 h-5" />
              ) : (
                <CheckCheck className="w-5 h-5" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className={addServiceStyles.toast.title}>{toast.title}</div>

              <div className={addServiceStyles.toast.message}>
                {toast.message}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setToast(null)}
              className={addServiceStyles.buttons.toastClose}
            >
              <XCircle className="w-4 h-4 text-gray-400 hover:text-gray-600" />
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className={addServiceStyles.container.form}>
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 sm:mb-8 gap-4">
          <div>
            <h1 className={addServiceStyles.header.title}>
              {serviceId ? 'Edit Service' : 'Add Service'}
            </h1>

            <p className={addServiceStyles.header.subtitle}>
              Create a beautiful service card with unique time slots
            </p>
          </div>

          <div className={addServiceStyles.headerActions}>
            <button
              type="button"
              onClick={resetForm}
              className={addServiceStyles.buttons.reset}
              disabled={submitting}
            >
              Reset
            </button>

            <button
              type="submit"
              disabled={submitting}
              className={addServiceStyles.buttons.submit}
            >
              {submitting ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Saving...
                </div>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  {serviceId ? 'Update service' : 'Save Service'}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Main Form */}
        <div className={addServiceStyles.grids.main}>
          {/* Image Upload */}
          <div className="lg:col-span-1 md:col-span-1 col-span-1 flex flex-col items-center">
            <div
              className={addServiceStyles.imageUpload.container(errors.image)}
            >
              <div className={addServiceStyles.imageUpload.preview}>
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt="Service preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className={addServiceStyles.imageUpload.placeholder}>
                    <Image className="w-10 h-10" />
                    <div className="mt-2 text-sm">Service image (required)</div>
                  </div>
                )}
              </div>

              <div className="w-full flex gap-2 items-center">
                <input
                  type="file"
                  accept="image/*"
                  ref={fileRef}
                  onChange={handleImageChange}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className={addServiceStyles.buttons.uploadImage}
                >
                  <Plus className="w-4 h-4" />
                  {imagePreview ? 'Replace Image' : 'Upload Image'}
                </button>

                {imagePreview && (
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className={addServiceStyles.buttons.removeImage}
                    title="Remove image"
                  >
                    <Trash2 className="w-4 h-4 text-red-500" />
                  </button>
                )}
              </div>

              {hasExistingImage && (
                <div className="w-full text-xs text-gray-600 mt-2 flex items-center gap-2">
                  <input
                    id="remove-img"
                    type="checkbox"
                    checked={removeImage}
                    onChange={(event) => {
                      if (event.target.checked) {
                        handleRemoveImage();
                      } else {
                        handleRestoreImage();
                      }
                    }}
                    className="rounded"
                  />

                  <label htmlFor="remove-img">Remove existing image</label>
                </div>
              )}
            </div>
          </div>

          {/* Right Column */}
          <div className="lg:col-span-2 md:col-span-1 col-span-1 space-y-6">
            <div className={addServiceStyles.grids.formFields}>
              <div>
                <label className={addServiceStyles.labels.standard}>
                  Service name
                </label>

                <input
                  value={serviceName}
                  onChange={(event) => setServiceName(event.target.value)}
                  placeholder="e.g. General Consultation"
                  className={addServiceStyles.formFields.input(
                    errors.serviceName,
                  )}
                />
              </div>

              <div>
                <label className={addServiceStyles.labels.standard}>
                  Price
                </label>

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  placeholder="₹ 499"
                  className={addServiceStyles.formFields.input(errors.price)}
                  inputMode="decimal"
                />

                <div className="mt-3">
                  <label className={addServiceStyles.labels.standard}>
                    Availability
                  </label>

                  <select
                    value={availability}
                    onChange={(event) => setAvailability(event.target.value)}
                    className={addServiceStyles.formFields.select}
                  >
                    <option value="available">Available</option>
                    <option value="unavailable">Unavailable</option>
                  </select>
                </div>
              </div>
            </div>

            {/* About */}
            <div>
              <label className={addServiceStyles.labels.standard}>
                About this service
              </label>

              <textarea
                value={about}
                onChange={(event) => setAbout(event.target.value)}
                placeholder="Short description"
                rows={4}
                className={addServiceStyles.formFields.textarea(errors.about)}
              />
            </div>

            {/* Instructions */}
            <div>
              <div className="flex items-center justify-between">
                <label className={addServiceStyles.labels.standard}>
                  Instructions (point wise)
                </label>

                <button
                  type="button"
                  onClick={addInstruction}
                  className={addServiceStyles.buttons.addInstruction}
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>

              <div
                className={addServiceStyles.instructions.container(
                  errors.instructions,
                )}
              >
                {instructions.map((instruction, index) => (
                  <div
                    key={index}
                    className={addServiceStyles.instructions.item}
                  >
                    <div className={addServiceStyles.icon.number}>
                      {index + 1}.
                    </div>

                    <input
                      value={instruction}
                      onChange={(event) =>
                        updateInstruction(index, event.target.value)
                      }
                      placeholder={`Instruction ${index + 1}`}
                      className={addServiceStyles.instructions.input}
                    />

                    {instructions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeInstruction(index)}
                        className={addServiceStyles.instructions.removeButton}
                      >
                        <Trash2
                          className={addServiceStyles.icon.removeInstruction}
                        />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Slots */}
            <div className={addServiceStyles.slots.container(errors.slots)}>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2 text-emerald-700 font-medium">
                  <Calendar className="w-5 h-5" />
                  Slots & Schedule
                </div>

                <div className="text-sm text-gray-500">
                  {slots.length} slot{slots.length !== 1 ? 's' : ''} added
                </div>
              </div>

              <div className={addServiceStyles.grids.timeGrid}>
                {/* Day */}
                <div className="min-w-0">
                  <label className={addServiceStyles.labels.small}>Day</label>

                  <select
                    value={slotDay}
                    onChange={(event) => setSlotDay(event.target.value)}
                    className={addServiceStyles.formFields.smallSelect}
                  >
                    {days.map((day) => {
                      const disabled =
                        selectedYearNum === currentYear &&
                        selectedMonthNum === currentMonth &&
                        Number(day) < currentDate;

                      return (
                        <option key={day} value={day} disabled={disabled}>
                          {day}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Month */}
                <div className="min-w-0">
                  <label className={addServiceStyles.labels.small}>Month</label>

                  <select
                    value={slotMonth}
                    onChange={(event) => setSlotMonth(event.target.value)}
                    className={addServiceStyles.formFields.smallSelect}
                  >
                    {months.map((month, index) => {
                      const disabled =
                        selectedYearNum === currentYear && index < currentMonth;

                      return (
                        <option
                          key={month}
                          value={String(index)}
                          disabled={disabled}
                        >
                          {month}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Year */}
                <div className="min-w-0">
                  <label className={addServiceStyles.labels.small}>Year</label>

                  <select
                    value={slotYear}
                    onChange={(event) => setSlotYear(event.target.value)}
                    className={addServiceStyles.formFields.smallSelect}
                  >
                    {years.map((year) => (
                      <option key={year} value={String(year)}>
                        {year}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Time */}
                <div className={addServiceStyles.grids.timeSubGrid}>
                  <div className="min-w-0">
                    <label className={addServiceStyles.labels.small}>
                      Hour
                    </label>

                    <select
                      value={slotHour}
                      onChange={(event) => setSlotHour(event.target.value)}
                      className={addServiceStyles.formFields.timeSelect}
                    >
                      {hours.map((hour) => (
                        <option key={hour} value={hour}>
                          {hour}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="min-w-0">
                    <label className={addServiceStyles.labels.small}>
                      Minute
                    </label>

                    <select
                      value={slotMinute}
                      onChange={(event) => setSlotMinute(event.target.value)}
                      className={addServiceStyles.formFields.timeSelect}
                    >
                      {minutes.map((minute) => (
                        <option key={minute} value={minute}>
                          {minute}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="min-w-0">
                    <label className={addServiceStyles.labels.small}>
                      AM/PM
                    </label>

                    <select
                      value={slotAmPm}
                      onChange={(event) => setSlotAmPm(event.target.value)}
                      className={addServiceStyles.formFields.ampmSelect}
                    >
                      {ampm.map((period) => (
                        <option key={period} value={period}>
                          {period}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="mb-4">
                <button
                  type="button"
                  onClick={addSlot}
                  className={addServiceStyles.buttons.addSlot}
                >
                  <Plus className="w-4 h-4" />
                  Add This Time Slot
                </button>
              </div>

              {/* Added Slots */}
              <div>
                <div className="text-xs text-gray-500 mb-2">
                  Added Slots ({slots.length})
                </div>

                <div className={addServiceStyles.grids.slotsGrid}>
                  {slots.length === 0 ? (
                    <div className="text-sm text-gray-400 italic px-4 py-2">
                      No slots added yet. Select a time and click "Add This Time
                      Slot".
                    </div>
                  ) : (
                    slots.map((slot, index) => (
                      <div
                        key={`${slot}-${index}`}
                        className={addServiceStyles.slots.slotItem}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Clock className={addServiceStyles.icon.clock} />

                          <div className={addServiceStyles.slots.slotText}>
                            {slot}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeSlot(index)}
                          className={addServiceStyles.buttons.slotRemove}
                          title="Remove slot"
                        >
                          <Trash2 className={addServiceStyles.icon.trash} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>

      <style>{addServiceStyles.customCSS}</style>
    </div>
  );
};

export default AddService;
