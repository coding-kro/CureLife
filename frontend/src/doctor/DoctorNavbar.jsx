import { useMemo, useState } from 'react';
import { navbarStylesDr } from '../assets/dummyStyles';
import logo from '../assets/logo.png';
import { NavLink, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Calendar, Edit, Home, LogOut, Menu, X } from 'lucide-react';

const STORAGE_KEY = 'doctorToken_v1';

const DoctorNavbar = () => {
  const [open, setOpen] = useState(false);

  const params = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  // Get doctor ID from route params or pathname.
  const doctorId = useMemo(() => {
    if (params?.id) return params.id;

    const match = location.pathname.match(/\/doctor-admin\/([^/]+)/);
    return match ? match[1] : null;
  }, [params?.id, location.pathname]);

  const basePath = doctorId
    ? `/doctor-admin/${doctorId}`
    : '/doctor-admin/login';

  const navItems = [
    { name: 'Dashboard', to: basePath, Icon: Home },
    { name: 'Appointments', to: `${basePath}/appointments`, Icon: Calendar },
    { name: 'Edit Profile', to: `${basePath}/profile/edit`, Icon: Edit },
  ];

  const handleLogout = () => {
    // Remove the doctor's authentication token.
    localStorage.removeItem(STORAGE_KEY);

    // Close mobile menu.
    setOpen(false);

    // Redirect to doctor login page.
    navigate('/doctor-admin/login', { replace: true });
  };

  return (
    <>
      <nav className={navbarStylesDr.navContainer}>
        {/* Brand */}
        <div className={navbarStylesDr.leftBrand}>
          <div className={navbarStylesDr.logoContainer}>
            <img
              src={logo}
              alt="CureLife logo"
              className={navbarStylesDr.logoImage}
            />
          </div>

          <div className={navbarStylesDr.brandTextContainer}>
            <div className={navbarStylesDr.brandTitle}>CureLife</div>
            <div className={navbarStylesDr.brandSubtitle}>
              Healthcare Solutions
            </div>
          </div>
        </div>

        {/* Desktop Navigation */}
        <div className={navbarStylesDr.desktopMenu}>
          <div className={navbarStylesDr.desktopMenuItems}>
            {navItems.map(({ name, to, Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === basePath}
                className={({ isActive }) =>
                  `${navbarStylesDr.baseLink} ${
                    isActive
                      ? navbarStylesDr.activeLink
                      : navbarStylesDr.inactiveLink
                  }`
                }
                onClick={() => setOpen(false)}
              >
                <span className={navbarStylesDr.linkContent}>
                  <Icon size={16} className={navbarStylesDr.linkIcon} />
                  <span className={navbarStylesDr.linkText}>{name}</span>
                </span>
              </NavLink>
            ))}
          </div>
        </div>

        {/* Right Actions */}
        <div className={navbarStylesDr.rightActions}>
          <button
            type="button"
            onClick={handleLogout}
            className={navbarStylesDr.logoutButtonDesktop}
          >
            <LogOut size={16} />
            <span>Logout</span>
          </button>

          {/* Medium Screen Menu Toggle */}
          <button
            type="button"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => setOpen((previous) => !previous)}
            className={navbarStylesDr.hamburgerButtonMd}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>

          {/* Large Screen Menu Toggle */}
          <button
            type="button"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => setOpen((previous) => !previous)}
            className={navbarStylesDr.hamburgerButtonLg}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </nav>

      {/* Mobile Navigation */}
      <div className={navbarStylesDr.mobileMenuContainer(open)}>
        <div className={navbarStylesDr.mobileMenuContent}>
          {navItems.map(({ name, to, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === basePath}
              className={({ isActive }) =>
                `${navbarStylesDr.mobileBaseLink} ${
                  isActive
                    ? navbarStylesDr.mobileActiveLink
                    : navbarStylesDr.mobileInactiveLink
                }`
              }
              onClick={() => setOpen(false)}
            >
              <Icon size={18} className="text-emerald-400" />
              <span>{name}</span>
            </NavLink>
          ))}

          <button
            type="button"
            onClick={handleLogout}
            className={navbarStylesDr.mobileLogoutButton}
          >
            <div className={navbarStylesDr.mobileLogoutContent}>
              <LogOut size={16} />
              Logout
            </div>
          </button>
        </div>
      </div>

      <div className={navbarStylesDr.spacer}></div>
    </>
  );
};

export default DoctorNavbar;
