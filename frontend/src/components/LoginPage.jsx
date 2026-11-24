import  { useState } from 'react';
import { loginPageStyles, toastStyles } from '../assets/dummyStyles';
import logo from '../assets/logo.png';
import { Toaster, toast } from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const STORAGE_KEY = 'doctorToken_v1';

const API_BASE = (
  import.meta.env.VITE_API_BASE || 'http://localhost:3000/api'
).replace(/\/+$/, '');

const LoginPage = () => {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });

  const [busy, setBusy] = useState(false);

  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // Doctor login
  const handleLogin = async (e) => {
    e.preventDefault();

    if (!formData.email.trim() || !formData.password) {
      toast.error('All fields are required.', {
        style: toastStyles.errorToast,
      });
      return;
    }

    if (busy) return;

    setBusy(true);

    try {
      const res = await fetch(`${API_BASE}/doctors/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          email: formData.email.trim().toLowerCase(),
          password: formData.password,
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(
          json?.message || json?.error || `Login failed (${res.status})`,
        );
      }

      const token = json?.token || json?.data?.token || json?.doctor?.token;

      if (!token) {
        throw new Error('Authentication token missing from server response.');
      }

      const doctor = json?.doctor || json?.data?.doctor || json?.data || json;

      const doctorId =
        doctor?._id || doctor?.id || json?.doctorId || json?.data?.doctorId;

      if (!doctorId) {
        throw new Error('Doctor ID missing from server response.');
      }

      // Store doctor authentication token.
      localStorage.setItem(STORAGE_KEY, token);

      // Notify components listening for token changes.
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: STORAGE_KEY,
          newValue: token,
        }),
      );

      toast.success('Login successful! Redirecting...', {
        style: toastStyles.successToast,
      });

      setTimeout(() => {
        navigate(`/doctor-admin/${doctorId}`, {
          replace: true,
        });
      }, 700);
    } catch (err) {
      console.error('Doctor login error:', err);

      toast.error(err.message || 'Network error during login.', {
        style: toastStyles.errorToast,
        duration: 4000,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={loginPageStyles.mainContainer}>
      <Toaster position="top-right" reverseOrder={false} />

      <button
        type="button"
        onClick={() => navigate('/')}
        className={loginPageStyles.backButton}
      >
        <ArrowLeft className={loginPageStyles.backButtonIcon} />
        Back to Home
      </button>

      <div className={loginPageStyles.loginCard}>
        <div className={loginPageStyles.logoContainer}>
          <img
            src={logo}
            alt="CureLife logo"
            className={loginPageStyles.logo}
          />
        </div>

        <h2 className={loginPageStyles.title}>Doctor Admin</h2>

        <p className={loginPageStyles.subtitle}>
          Sign in to manage your profile & schedule
        </p>

        <form onSubmit={handleLogin} className={loginPageStyles.form}>
          <input
            type="email"
            name="email"
            placeholder="Email Address"
            value={formData.email}
            onChange={handleChange}
            className={loginPageStyles.input}
            autoComplete="username"
            required
            disabled={busy}
          />

          <input
            type="password"
            name="password"
            placeholder="Password"
            value={formData.password}
            onChange={handleChange}
            className={loginPageStyles.input}
            autoComplete="current-password"
            required
            disabled={busy}
          />

          <button
            type="submit"
            disabled={busy}
            className={loginPageStyles.submitButton}
          >
            {busy ? 'Signing in...' : 'Login'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default LoginPage;
