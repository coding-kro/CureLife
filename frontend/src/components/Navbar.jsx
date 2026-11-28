
import { useEffect, useRef, useState } from 'react';
import { navbarStyles } from '../assets/dummyStyles.js';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Show, useClerk, UserButton } from '@clerk/react';
import logo from '../assets/public/logo.png';
import { Key, Menu, User, X } from 'lucide-react';

const STORAGE_KEY = 'doctorToken_v1';

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [showNavbar, setShowNavbar] = useState(true);
  const [lastScrollY, setLastScrollY] = useState(0);

  const [isDoctorLoggedIn, setIsDoctorLoggedIn] = useState(() => {
    try {
      return Boolean(localStorage.getItem(STORAGE_KEY));
    } catch {
      return false;
    }
  });

  const location = useLocation();
  const navRef = useRef(null);
  const clerk = useClerk();
  const navigate = useNavigate();

  // Hide and show navbar on scroll
  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;

      if (currentScrollY > lastScrollY && currentScrollY > 80) {
        setShowNavbar(false);
      } else {
        setShowNavbar(true);
      }

      setLastScrollY(currentScrollY);
    };

    window.addEventListener('scroll', handleScroll, {
      passive: true,
    });

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, [lastScrollY]);

  // Update doctor authentication state
  useEffect(() => {
    const updateDoctorAuth = () => {
      try {
        setIsDoctorLoggedIn(
          Boolean(localStorage.getItem(STORAGE_KEY)),
        );
      } catch {
        setIsDoctorLoggedIn(false);
      }
    };

    // Changes from another browser tab
    const handleStorage = (event) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        updateDoctorAuth();
      }
    };

    // Changes from the current browser tab
    window.addEventListener(
      'doctor-auth-changed',
      updateDoctorAuth,
    );

    window.addEventListener('storage', handleStorage);

    // Check whenever the route changes
    updateDoctorAuth();

    return () => {
      window.removeEventListener(
        'doctor-auth-changed',
        updateDoctorAuth,
      );

      window.removeEventListener('storage', handleStorage);
    };
  }, [location.pathname]);

  // Close mobile menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        isOpen &&
        navRef.current &&
        !navRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      document.removeEventListener(
        'mousedown',
        handleClickOutside,
      );
    };
  }, [isOpen]);

  // Close mobile menu on route change
  useEffect(() => {
    setIsOpen(false);
  }, [location.pathname]);

  const navItems = [
    { label: 'Home', href: '/' },
    { label: 'Doctors', href: '/doctors' },
    { label: 'Services', href: '/services' },
    { label: 'Appointments', href: '/appointments' },
    { label: 'Contact', href: '/contact' },
  ];

  // Doctor logout — custom JWT authentication
  const handleDoctorLogout = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.error('Doctor logout error:', error);
    }

    setIsDoctorLoggedIn(false);
    setIsOpen(false);

    window.dispatchEvent(new Event('doctor-auth-changed'));

    navigate('/doctor-admin/login');
  };

  // Doctor login navigation
  const handleDoctorLoginNavigation = () => {
    setIsOpen(false);
    navigate('/doctor-admin/login');
  };

  // Patient login — Clerk authentication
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
          showNavbar
            ? navbarStyles.navbarVisible
            : navbarStyles.navbarHidden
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
                    alt="CureLife-logo"
                    className={navbarStyles.logoImage}
                  />
                </div>
              </div>

              <div className={navbarStyles.logoTextContainer}>
                <h1 className={navbarStyles.logoTitle}>
                  CureLife
                </h1>

                <p className={navbarStyles.logoSubtitle}>
                  Better Healthcare, Better Life
                </p>
              </div>
            </Link>

            {/* Desktop Navigation */}
            <div className={navbarStyles.desktopNav}>
              <div className={navbarStyles.navItemsContainer}>
                {navItems.map((item) => {
                  const isActive =
                    location.pathname === item.href;

                  return (
                    <Link
                      key={item.href}
                      to={item.href}
                      className={`${
                        navbarStyles.navItem
                      } ${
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
                  <User
                    className={navbarStyles.doctorAdminIcon}
                  />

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

              {/* Doctor dashboard shortcut */}
              {isDoctorLoggedIn && (
                <Link
                  to="/doctor-admin/dashboard"
                  className={navbarStyles.doctorAdminButton}
                >
                  <User
                    className={navbarStyles.doctorAdminIcon}
                  />

                  <span className={navbarStyles.doctorAdminText}>
                    Dashboard
                  </span>
                </Link>
              )}

              {/* Mobile Toggle */}
              <button
                onClick={() => setIsOpen((prev) => !prev)}
                className={navbarStyles.mobileToggle}
                aria-label={
                  isOpen ? 'Close navigation' : 'Open navigation'
                }
                aria-expanded={isOpen}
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
            <div className={navbarStyles.mobileMenu}>
              {navItems.map((item) => {
                const isActive =
                  location.pathname === item.href;

                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    onClick={() => setIsOpen(false)}
                    className={`${
                      navbarStyles.mobileMenuItem
                    } ${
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
              {isDoctorLoggedIn ? (
                <>
                  <Link
                    to="/doctor-admin/dashboard"
                    onClick={() => setIsOpen(false)}
                    className={navbarStyles.mobileDoctorAdminButton}
                  >
                    Doctor Dashboard
                  </Link>

                  <button
                    onClick={handleDoctorLogout}
                    className={navbarStyles.mobileDoctorAdminButton}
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
                <button
                  onClick={handlePatientLogin}
                  className={navbarStyles.mobileLoginButton}
                >
                  Patient Login
                </button>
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
