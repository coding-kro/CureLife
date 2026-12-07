import { useEffect, useRef, useState } from 'react';
import { navbarStyles } from '../assets/dummyStyles.js';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import logo from '../assets/public/logo.png';
import { Key, Menu, User, X, LogOut } from 'lucide-react';

const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000/api'
).replace(/\/$/, '');

const STORAGE_KEY = 'doctorToken_v1';

// Decode the doctor ID from the JWT payload.
// This is only used for frontend navigation.
// The backend must still verify the JWT.
const getDoctorInfo = () => {
  try {
    const token = localStorage.getItem(STORAGE_KEY);

    if (!token) {
      return {
        isLoggedIn: false,
        doctorId: null,
      };
    }

    const parts = token.split('.');

    if (parts.length !== 3) {
      return {
        isLoggedIn: false,
        doctorId: null,
      };
    }

    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const paddedBase64 = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');

    const payload = JSON.parse(atob(paddedBase64));

    return {
      isLoggedIn: payload.role === 'doctor' && Boolean(payload.id),
      doctorId: payload.id || null,
    };
  } catch {
    return {
      isLoggedIn: false,
      doctorId: null,
    };
  }
};

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [showNavbar, setShowNavbar] = useState(true);

  const [doctorInfo, setDoctorInfo] = useState(getDoctorInfo);
  const [patient, setPatient] = useState(null);

  const location = useLocation();
  const navigate = useNavigate();

  const navRef = useRef(null);
  const lastScrollY = useRef(0);

  const doctorDashboardUrl = doctorInfo.doctorId
    ? `/doctor-admin/${doctorInfo.doctorId}`
    : '/doctor-admin/login';

  const doctorAppointmentsUrl = doctorInfo.doctorId
    ? `/doctor-admin/${doctorInfo.doctorId}/appointments`
    : '/doctor-admin/login';

  // -----------------------------------------
  // Patient authentication
  // -----------------------------------------

  const fetchPatientProfile = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/patients/me`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        setPatient(null);
        return;
      }

      const data = await response.json();

      setPatient(data.success ? data.patient : null);
    } catch (error) {
      console.error('Patient authentication check failed:', error);
      setPatient(null);
    }
  };

  useEffect(() => {
    fetchPatientProfile();

    const handlePatientAuthChange = () => {
      fetchPatientProfile();
    };

    window.addEventListener('patient-auth-changed', handlePatientAuthChange);

    return () => {
      window.removeEventListener(
        'patient-auth-changed',
        handlePatientAuthChange,
      );
    };
  }, [location.pathname]);

  // -----------------------------------------
  // Scroll behavior
  // -----------------------------------------

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;

      if (currentScrollY > lastScrollY.current && currentScrollY > 80) {
        setShowNavbar(false);
      } else {
        setShowNavbar(true);
      }

      lastScrollY.current = currentScrollY;
    };

    window.addEventListener('scroll', handleScroll, {
      passive: true,
    });

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  // -----------------------------------------
  // Doctor authentication state
  // -----------------------------------------

  useEffect(() => {
    const updateDoctorAuth = () => {
      setDoctorInfo(getDoctorInfo());
    };

    const handleStorage = (event) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        updateDoctorAuth();
      }
    };

    window.addEventListener('doctor-auth-changed', updateDoctorAuth);
    window.addEventListener('storage', handleStorage);

    updateDoctorAuth();

    return () => {
      window.removeEventListener('doctor-auth-changed', updateDoctorAuth);
      window.removeEventListener('storage', handleStorage);
    };
  }, [location.pathname]);

  // -----------------------------------------
  // Close menu when clicking outside
  // -----------------------------------------

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (isOpen && navRef.current && !navRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // -----------------------------------------
  // Close menu on route change
  // -----------------------------------------

  useEffect(() => {
    setIsOpen(false);
  }, [location.pathname]);

  // -----------------------------------------
  // Navigation items
  // -----------------------------------------

  const navItems = [
    { label: 'Home', href: '/' },
    { label: 'Doctors', href: '/doctors' },
    { label: 'Services', href: '/services' },
    { label: 'Appointments', href: '/appointments' },
    { label: 'Contact', href: '/contact' },
  ];

  // -----------------------------------------
  // Doctor logout
  // -----------------------------------------

  const handleDoctorLogout = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.error('Doctor logout error:', error);
    }

    setDoctorInfo({
      isLoggedIn: false,
      doctorId: null,
    });

    setIsOpen(false);

    window.dispatchEvent(new Event('doctor-auth-changed'));

    navigate('/doctor-admin/login');
  };

  // -----------------------------------------
  // Patient login navigation
  // -----------------------------------------

  const handlePatientLogin = () => {
    setIsOpen(false);
    navigate('/login');
  };

  // -----------------------------------------
  // Patient logout
  // -----------------------------------------

  const handlePatientLogout = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/patients/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
        },
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Patient logout failed.');
      }

      setPatient(null);
      setIsOpen(false);

      window.dispatchEvent(new Event('patient-auth-changed'));

      navigate('/');
    } catch (error) {
      console.error('Patient logout error:', error);
      await fetchPatientProfile();
    }
  };

  return (
    <>
      <div className={navbarStyles.navbarBorder}></div>

      <nav
        ref={navRef}
        className={`${navbarStyles.navbarContainer} ${
          showNavbar ? navbarStyles.navbarVisible : navbarStyles.navbarHidden
        }`}
      >
        <div className={navbarStyles.contentWrapper}>
          <div className={navbarStyles.flexContainer}>
            {/* Logo */}

            <Link to="/" className={navbarStyles.logoLink}>
              <div className={navbarStyles.logoContainer}>
                <div className={navbarStyles.logoImageWrapper}>
                  <img
                    src={logo}
                    alt="CureLife logo"
                    className={navbarStyles.logoImage}
                  />
                </div>
              </div>

              <div className={navbarStyles.logoTextContainer}>
                <h1 className={navbarStyles.logoTitle}>CureLife</h1>

                <p className={navbarStyles.logoSubtitle}>
                  Better Healthcare, Better Life
                </p>
              </div>
            </Link>

            {/* Desktop Navigation */}

            <div className={navbarStyles.desktopNav}>
              <div className={navbarStyles.navItemsContainer}>
                {navItems.map((item) => {
                  const isActive = location.pathname === item.href;

                  return (
                    <Link
                      key={item.href}
                      to={item.href}
                      className={`${navbarStyles.navItem} ${
                        isActive
                          ? navbarStyles.navItemActive
                          : navbarStyles.navItemInactive
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Right Side */}

            <div className={navbarStyles.rightContainer}>
              {/* Patient signed out */}

              {!patient && (
                <>
                  <Link
                    to="/doctor-admin/login"
                    className={navbarStyles.doctorAdminButton}
                  >
                    <User className={navbarStyles.doctorAdminIcon} />

                    <span className={navbarStyles.doctorAdminText}>
                      Doctor Admin
                    </span>
                  </Link>

                  <button
                    onClick={handlePatientLogin}
                    className={navbarStyles.loginButton}
                    type="button"
                  >
                    <Key className={navbarStyles.loginIcon} />
                    Login
                  </button>
                </>
              )}

              {/* Patient signed in */}

              {patient && (
                <div className="flex items-center gap-3">
                  <span className="hidden text-sm font-medium sm:inline">
                    {patient.name || 'Patient'}
                  </span>

                  <button
                    onClick={handlePatientLogout}
                    className={navbarStyles.doctorAdminButton}
                    type="button"
                  >
                    <LogOut className={navbarStyles.doctorAdminIcon} />

                    <span className={navbarStyles.doctorAdminText}>Logout</span>
                  </button>
                </div>
              )}

              {/* Doctor dashboard */}

              {doctorInfo.isLoggedIn && (
                <>
                  <Link
                    to={doctorDashboardUrl}
                    className={navbarStyles.doctorAdminButton}
                  >
                    <User className={navbarStyles.doctorAdminIcon} />

                    <span className={navbarStyles.doctorAdminText}>
                      Dashboard
                    </span>
                  </Link>

                  <button
                    onClick={handleDoctorLogout}
                    className={navbarStyles.doctorAdminButton}
                    type="button"
                  >
                    <LogOut className={navbarStyles.doctorAdminIcon} />

                    <span className={navbarStyles.doctorAdminText}>Logout</span>
                  </button>
                </>
              )}

              {/* Mobile Toggle */}

              <button
                onClick={() => setIsOpen((prev) => !prev)}
                className={navbarStyles.mobileToggle}
                aria-label={isOpen ? 'Close navigation' : 'Open navigation'}
                aria-expanded={isOpen}
                aria-controls="curelife-mobile-menu"
                type="button"
              >
                {isOpen ? (
                  <X className={navbarStyles.toggleIcon} />
                ) : (
                  <Menu className={navbarStyles.toggleIcon} />
                )}
              </button>
            </div>
          </div>

          {/* Mobile Navigation */}

          {isOpen && (
            <div id="curelife-mobile-menu" className={navbarStyles.mobileMenu}>
              {navItems.map((item) => {
                const isActive = location.pathname === item.href;

                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    onClick={() => setIsOpen(false)}
                    className={`${navbarStyles.mobileMenuItem} ${
                      isActive
                        ? navbarStyles.mobileMenuItemActive
                        : navbarStyles.mobileMenuItemInactive
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}

              {/* Doctor Authentication */}

              {doctorInfo.isLoggedIn ? (
                <>
                  <Link
                    to={doctorDashboardUrl}
                    onClick={() => setIsOpen(false)}
                    className={navbarStyles.mobileDoctorAdminButton}
                  >
                    Doctor Dashboard
                  </Link>

                  <Link
                    to={doctorAppointmentsUrl}
                    onClick={() => setIsOpen(false)}
                    className={navbarStyles.mobileDoctorAdminButton}
                  >
                    Doctor Appointments
                  </Link>

                  <button
                    onClick={handleDoctorLogout}
                    className={navbarStyles.mobileDoctorAdminButton}
                    type="button"
                  >
                    Doctor Logout
                  </button>
                </>
              ) : (
                <Link
                  to="/doctor-admin/login"
                  onClick={() => setIsOpen(false)}
                  className={navbarStyles.mobileDoctorAdminButton}
                >
                  Doctor Admin
                </Link>
              )}

              {/* Patient Authentication */}

              <div className={navbarStyles.mobileLoginContainer}>
                {patient ? (
                  <div className="flex flex-col items-center justify-center gap-3">
                    <span className="text-sm font-medium">
                      {patient.name || 'Patient Account'}
                    </span>

                    <button
                      onClick={handlePatientLogout}
                      className={navbarStyles.mobileLoginButton}
                      type="button"
                    >
                      Patient Logout
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={handlePatientLogin}
                    className={navbarStyles.mobileLoginButton}
                    type="button"
                  >
                    Patient Login
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <style>{navbarStyles.animationStyles}</style>
      </nav>
    </>
  );
};

export default Navbar;
