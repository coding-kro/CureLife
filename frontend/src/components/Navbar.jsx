import { useEffect, useRef, useState } from 'react';
import { navbarStyles } from '../assets/dummyStyles.js';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Show, useClerk, UserButton } from '@clerk/react';
import logo from '../assets/public/logo.png';
import { Key, Menu, User, X, LogOut } from 'lucide-react';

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

  const location = useLocation();
  const navigate = useNavigate();
  const clerk = useClerk();

  const navRef = useRef(null);
  const lastScrollY = useRef(0);

  const doctorDashboardUrl = doctorInfo.doctorId
    ? `/doctor-admin/${doctorInfo.doctorId}`
    : '/doctor-admin/login';

  const doctorAppointmentsUrl = doctorInfo.doctorId
    ? `/doctor-admin/${doctorInfo.doctorId}/appointments`
    : '/doctor-admin/login';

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
  // Patient login
  // -----------------------------------------

  const handlePatientLogin = () => {
    setIsOpen(false);
    clerk.openSignIn();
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

              <Show when="signed-out">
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
                >
                  <Key className={navbarStyles.loginIcon} />
                  Login
                </button>
              </Show>

              {/* Patient signed in */}

              <Show when="signed-in">
                <UserButton />
              </Show>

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
                <Show when="signed-out">
                  <button
                    onClick={handlePatientLogin}
                    className={navbarStyles.mobileLoginButton}
                    type="button"
                  >
                    Patient Login
                  </button>
                </Show>

                <Show when="signed-in">
                  <div className="flex items-center justify-center gap-3">
                    <span className="text-sm font-medium">Patient Account</span>

                    <UserButton />
                  </div>
                </Show>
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
