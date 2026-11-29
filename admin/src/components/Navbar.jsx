import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';

import { navbarStyles as ns } from '../assets/dummyStyles';
import logoImg from '../assets/logo.png';

import {
  Calendar,
  Grid,
  Home,
  List,
  Menu,
  PlusSquare,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

const NAV_ITEMS = [
  { to: '/h', label: 'Dashboard', icon: Home },
  { to: '/add', label: 'Add Doctor', icon: UserPlus },
  { to: '/list', label: 'List Doctors', icon: Users },
  { to: '/appointments', label: 'Appointments', icon: Calendar },
  { to: '/service-dashboard', label: 'Service Dashboard', icon: Grid },
  { to: '/add-service', label: 'Add Service', icon: PlusSquare },
  { to: '/list-service', label: 'List Services', icon: List },
  {
    to: '/service-appointments',
    label: 'Service Appointments',
    icon: Calendar,
  },
];

const INDICATOR_STYLE = {
  position: 'absolute',
  left: 0,
  bottom: 0,
  height: '2px',
  width: '0px',
  opacity: 0,
  transform: 'translateX(0)',
  borderRadius: '9999px',
  backgroundColor: 'currentColor',
  pointerEvents: 'none',
  transition: 'transform 220ms ease, width 220ms ease, opacity 150ms ease',
  zIndex: 5,
};

const Navbar = () => {
  const [open, setOpen] = useState(false);
  const [authAction, setAuthAction] = useState(null);

  const navInnerRef = useRef(null);
  const indicatorRef = useRef(null);

  const location = useLocation();
  const navigate = useNavigate();

  // Move the sliding indicator to the active navigation item.
  const moveIndicator = useCallback(() => {
    const container = navInnerRef.current;
    const indicator = indicatorRef.current;

    if (!container || !indicator) return;

    const activeItem = container.querySelector('.nav-item.active');

    if (!activeItem) {
      indicator.style.opacity = '0';
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const activeRect = activeItem.getBoundingClientRect();

    const left = activeRect.left - containerRect.left + container.scrollLeft;

    indicator.style.transform = `translateX(${left}px)`;
    indicator.style.width = `${activeRect.width}px`;
    indicator.style.opacity = '1';
  }, []);

  // Recalculate the indicator when the route changes.
  useLayoutEffect(() => {
    moveIndicator();

    const timeoutId = window.setTimeout(moveIndicator, 120);

    return () => window.clearTimeout(timeoutId);
  }, [location.pathname, moveIndicator]);

  // Keep the indicator aligned during scrolling and resizing.
  useEffect(() => {
    const container = navInnerRef.current;

    if (!container) return;

    const handleScroll = () => moveIndicator();

    container.addEventListener('scroll', handleScroll, {
      passive: true,
    });

    let resizeObserver;

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(moveIndicator);
      resizeObserver.observe(container);

      if (container.parentElement) {
        resizeObserver.observe(container.parentElement);
      }
    }

    window.addEventListener('resize', moveIndicator);

    moveIndicator();

    return () => {
      container.removeEventListener('scroll', handleScroll);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', moveIndicator);
    };
  }, [moveIndicator]);

  // Close the mobile menu after navigation.
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  // Close the mobile menu when Escape is pressed.
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  // Admin logout using the custom HTTP-only JWT cookie.
  const handleSignOut = async () => {
    if (authAction) return;

    setAuthAction('sign-out');

    try {
      const response = await fetch(`${API_BASE}/api/admin/logout`, {
        method: 'POST',
        credentials: 'include',
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to logout.');
      }

      setOpen(false);
      navigate('/', { replace: true });
    } catch (error) {
      console.error('Admin logout failed:', error);
      alert(error.message || 'Logout failed. Please try again.');
    } finally {
      setAuthAction(null);
    }
  };

  // Render logout button for desktop and mobile.
  const renderAuthButton = (mobile = false) => {
    return (
      <button
        type="button"
        onClick={handleSignOut}
        disabled={Boolean(authAction)}
        aria-label="Sign out of CureLife Admin"
        className={
          mobile
            ? `${ns.mobileSignOutButton} ${ns.cursorPointer}`
            : `${ns.signOutButton} ${ns.cursorPointer}`
        }
      >
        {authAction === 'sign-out' ? 'Signing Out...' : 'Sign Out'}
      </button>
    );
  };

  return (
    <header className={ns.header}>
      <nav className={ns.navContainer} aria-label="Main navigation">
        <div className={ns.flexContainer}>
          {/* Logo */}
          <div className={ns.logoContainer}>
            <Link
              to="/h"
              className="flex items-center"
              aria-label="CureLife dashboard"
            >
              <img src={logoImg} alt="CureLife logo" className={ns.logoImage} />

              <div>
                <div className={ns.logoLink}>CureLife</div>
                <div className={ns.logoSubtext}>HealthCare Solutions</div>
              </div>
            </Link>
          </div>

          {/* Desktop navigation */}
          <div className={ns.centerNavContainer}>
            <div className={ns.glowEffect}>
              <div
                className={ns.centerNavInner}
                style={{ position: 'relative' }}
              >
                <div
                  ref={navInnerRef}
                  tabIndex={0}
                  className={ns.centerNavScrollContainer}
                  style={{
                    WebkitOverflowScrolling: 'touch',
                    position: 'relative',
                  }}
                >
                  {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                    <CenterNavItem
                      key={to}
                      to={to}
                      label={label}
                      icon={<Icon size={16} />}
                    />
                  ))}

                  <div
                    ref={indicatorRef}
                    aria-hidden="true"
                    style={INDICATOR_STYLE}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Desktop logout and mobile menu toggle */}
          <div className={ns.rightContainer}>
            <div className="hidden lg:flex items-center gap-2">
              {renderAuthButton()}
            </div>

            <button
              type="button"
              onClick={() => setOpen((previous) => !previous)}
              className={ns.mobileMenuButton}
              aria-label={
                open ? 'Close navigation menu' : 'Open navigation menu'
              }
              aria-expanded={open}
              aria-controls="mobile-menu"
            >
              {open ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {/* Mobile overlay */}
        {open && (
          <button
            type="button"
            className={ns.mobileOverlay}
            onClick={() => setOpen(false)}
            aria-label="Close navigation menu"
          />
        )}

        {/* Mobile navigation */}
        <div id="mobile-menu" className={ns.mobileMenuContainer} hidden={!open}>
          <div className={ns.mobileMenuInner}>
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <MobileItem
                key={to}
                to={to}
                label={label}
                icon={<Icon size={16} />}
                onClick={() => setOpen(false)}
              />
            ))}

            <div className={ns.mobileAuthContainer}>
              {renderAuthButton(true)}
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
};

export default Navbar;

// Desktop navigation item.
function CenterNavItem({ to, icon, label }) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        `nav-item ${isActive ? 'active' : ''} ${ns.centerNavItemBase} ${
          isActive ? ns.centerNavItemActive : ns.centerNavItemInactive
        }`
      }
    >
      <span>{icon}</span>
      <span className="font-medium">{label}</span>
    </NavLink>
  );
}

// Mobile navigation item.
function MobileItem({ to, icon, label, onClick }) {
  return (
    <NavLink
      to={to}
      end
      onClick={onClick}
      className={({ isActive }) =>
        `${ns.mobileItemBase} ${
          isActive ? ns.mobileItemActive : ns.mobileItemInactive
        }`
      }
    >
      {icon}
      <span className="font-medium text-sm">{label}</span>
    </NavLink>
  );
}
