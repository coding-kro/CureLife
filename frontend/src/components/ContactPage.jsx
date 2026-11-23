import { useState } from 'react';

import { contactPageStyles } from '../assets/dummyStyles';

import {
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  SendHorizontal,
  Stethoscope,
  User,
} from 'lucide-react';

const WHATSAPP_NUMBER = '0000000000'; // Demo number: replace before deployment

const ContactPage = () => {
  const initial = {
    name: '',
    email: '',
    phone: '',
    department: '',
    service: '',
    message: '',
  };

  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});
  const [sent, setSent] = useState(false);

  const departments = [
    'General Physician',
    'Cardiology',
    'Orthopedics',
    'Dermatology',
    'Pediatrics',
    'Gynecology',
  ];

  const servicesMapping = {
    'General Physician': [
      'General Consultation',
      'Adult Checkup',
      'Vaccination',
      'Health Screening',
    ],
    Cardiology: [
      'ECG',
      'Echocardiography',
      'Stress Test',
      'Heart Consultation',
    ],
    Orthopedics: ['Fracture Care', 'Joint Pain Consultation', 'Physiotherapy'],
    Dermatology: ['Skin Consultation', 'Allergy Test', 'Acne Treatment'],
    Pediatrics: ['Child Checkup', 'Vaccination (Child)', 'Growth Monitoring'],
    Gynecology: ['Antenatal Care', 'Pap Smear', 'Ultrasound'],
  };

  const genericServices = [
    'General Consultation',
    'ECG',
    'Blood Test',
    'X-Ray',
    'Ultrasound',
    'Physiotherapy',
    'Vaccination',
  ];

  // Validate form fields.
  const validate = () => {
    const newErrors = {};

    if (!form.name.trim()) {
      newErrors.name = 'Full name is required';
    }

    if (!form.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      newErrors.email = 'Enter a valid email';
    }

    if (!form.phone.trim()) {
      newErrors.phone = 'Phone number is required';
    } else if (!/^[0-9]{10}$/.test(form.phone)) {
      newErrors.phone = 'Phone number must be exactly 10 digits';
    }

    if (!form.department && !form.service) {
      newErrors.department = 'Please choose a department or service';
      newErrors.service = 'Please choose a department or service';
    }

    if (!form.message.trim()) {
      newErrors.message = 'Please write a short message';
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  // Handle form changes.
  const handleChange = (event) => {
    const { name, value } = event.target;

    if (name === 'department') {
      setForm((prev) => ({
        ...prev,
        department: value,
        service: '',
      }));

      setErrors((prev) => {
        const updated = { ...prev };
        delete updated.department;
        delete updated.service;
        return updated;
      });

      return;
    }

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));

    setErrors((prev) => ({
      ...prev,
      [name]: undefined,
    }));

    if (name === 'service' && value) {
      setErrors((prev) => ({
        ...prev,
        department: undefined,
        service: undefined,
      }));
    }
  };

  // Open WhatsApp with the submitted contact details.
  const handleSubmit = (event) => {
    event.preventDefault();

    if (!validate()) return;

    const message = [
      '*CureLife - Contact Request*',
      '',
      `*Name:* ${form.name.trim()}`,
      `*Email:* ${form.email.trim()}`,
      `*Phone:* ${form.phone.trim()}`,
      `*Department:* ${form.department || 'N/A'}`,
      `*Service:* ${form.service || 'N/A'}`,
      '',
      '*Message:*',
      form.message.trim(),
    ].join('\n');

    const whatsappURL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
      message,
    )}`;

    // Open WhatsApp in a new tab.
    window.open(whatsappURL, '_blank', 'noopener,noreferrer');

    setForm(initial);
    setErrors({});
    setSent(true);

    setTimeout(() => {
      setSent(false);
    }, 4000);
  };

  // Show department-specific services.
  const availableServices = form.department
    ? servicesMapping[form.department] || []
    : genericServices;

  return (
    <div className={contactPageStyles.pageContainer}>
      <div className={contactPageStyles.bgAccent1}></div>
      <div className={contactPageStyles.bgAccent2}></div>

      <div className={contactPageStyles.gridContainer}>
        {/* LEFT SIDE - CONTACT FORM */}
        <div className={contactPageStyles.formContainer}>
          <h2 className={contactPageStyles.formTitle}>Contact Our Clinic</h2>

          <p className={contactPageStyles.formSubtitle}>
            Fill the form - we'll open WhatsApp so you can connect with us
            instantly.
          </p>

          <form
            onSubmit={handleSubmit}
            className={contactPageStyles.formSpace}
            noValidate
          >
            <div className={contactPageStyles.formGrid}>
              {/* FULL NAME */}
              <div>
                <label className={contactPageStyles.label}>
                  <User size={16} /> Full Name
                </label>

                <input
                  name="name"
                  type="text"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Full Name"
                  className={contactPageStyles.input}
                />

                {errors.name && (
                  <p className={contactPageStyles.error}>{errors.name}</p>
                )}
              </div>

              {/* EMAIL */}
              <div>
                <label className={contactPageStyles.label}>
                  <Mail size={16} /> Email
                </label>

                <input
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="example@gmail.com"
                  className={contactPageStyles.input}
                />

                {errors.email && (
                  <p className={contactPageStyles.error}>{errors.email}</p>
                )}
              </div>
            </div>

            {/* PHONE + DEPARTMENT */}
            <div className={contactPageStyles.formGrid}>
              {/* PHONE */}
              <div>
                <label className={contactPageStyles.label}>
                  <Phone size={16} /> Phone
                </label>

                <input
                  name="phone"
                  type="tel"
                  value={form.phone}
                  onChange={(event) =>
                    handleChange({
                      target: {
                        name: 'phone',
                        value: event.target.value
                          .replace(/\D/g, '')
                          .slice(0, 10),
                      },
                    })
                  }
                  placeholder="1234567890"
                  className={contactPageStyles.input}
                  maxLength={10}
                  aria-invalid={!!errors.phone}
                />

                {errors.phone && (
                  <p className={contactPageStyles.error}>{errors.phone}</p>
                )}
              </div>

              {/* DEPARTMENT */}
              <div>
                <label className={contactPageStyles.label}>
                  <MapPin size={16} /> Department
                </label>

                <select
                  name="department"
                  value={form.department}
                  onChange={handleChange}
                  className={contactPageStyles.input}
                >
                  <option value="">Select Department</option>

                  {departments.map((department) => (
                    <option key={department} value={department}>
                      {department}
                    </option>
                  ))}
                </select>

                {errors.department && (
                  <p className={contactPageStyles.error}>{errors.department}</p>
                )}
              </div>
            </div>

            {/* SERVICE */}
            <div>
              <label className={contactPageStyles.label}>
                <Stethoscope size={16} /> Service
              </label>

              <select
                name="service"
                value={form.service}
                onChange={handleChange}
                className={contactPageStyles.input}
              >
                <option value="">Select Service</option>

                {availableServices.map((service) => (
                  <option key={service} value={service}>
                    {service}
                  </option>
                ))}
              </select>

              {errors.service && (
                <p className={contactPageStyles.error}>{errors.service}</p>
              )}
            </div>

            {/* MESSAGE */}
            <div>
              <label className={contactPageStyles.label}>
                <MessageSquare size={16} /> Message
              </label>

              <textarea
                name="message"
                value={form.message}
                onChange={handleChange}
                placeholder="Describe your concern briefly..."
                rows={4}
                className={contactPageStyles.textarea}
              />

              {errors.message && (
                <p className={contactPageStyles.error}>{errors.message}</p>
              )}
            </div>

            {/* SUBMIT BUTTON */}
            <div className={contactPageStyles.buttonContainer}>
              <button type="submit" className={contactPageStyles.button}>
                <SendHorizontal size={18} />
                <span>Send via WhatsApp</span>
              </button>

              {sent && (
                <p className={contactPageStyles.sentMessage}>
                  Opening WhatsApp...
                </p>
              )}
            </div>
          </form>
        </div>

        {/* RIGHT SIDE - CLINIC INFORMATION */}
        <div className={contactPageStyles.infoContainer}>
          <div className={contactPageStyles.infoCard}>
            <h3 className={contactPageStyles.infoTitle}>Visit Our Clinic</h3>

            <p className={contactPageStyles.infoText}>Patna, Bihar</p>

            <p className={contactPageStyles.infoItem}>
              <Phone size={16} /> 112
            </p>

            <p className={contactPageStyles.infoItem}>
              <Mail size={16} /> info@curelife.com
            </p>
          </div>

          <iframe
            src="https://maps.google.com/maps?q=Patna,Bihar,India&output=embed"
            className={contactPageStyles.map}
            title="Patna Bihar Map"
            loading="lazy"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
          ></iframe>

          <div className={contactPageStyles.hoursContainer}>
            <h4 className={contactPageStyles.hoursTitle}>Clinic Hours</h4>

            <p className={contactPageStyles.hoursText}>
              Mon - Sat: 9:00 AM - 6:00 PM
            </p>
          </div>
        </div>
      </div>

      <style>{contactPageStyles.animationKeyframes}</style>
    </div>
  );
};

export default ContactPage;
