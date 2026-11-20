
import { Link } from 'react-router-dom';
import { footerStyles } from '../assets/dummyStyles';
import logo from '../assets/logo.png';

import {
  Stethoscope,
  Activity,
  Phone,
  Mail,
  MapPin,
  ArrowRight,
  Send,
} from 'lucide-react';

import {
  FaFacebook,
  FaLinkedin,
  FaInstagram,
  FaYoutube,
} from 'react-icons/fa';

import { FaXTwitter } from 'react-icons/fa6';

const Footer = () => {
  const currentYear = new Date().getFullYear();

  const quickLinks = [
    { name: 'Home', href: '/' },
    { name: 'Doctors', href: '/doctors' },
    { name: 'Services', href: '/services' },
    { name: 'Contact', href: '/contact' },
    { name: 'Appointments', href: '/appointments' },
  ];

  const services = [
    { name: 'Blood Pressure Check', href: '/services' },
    { name: 'Blood Sugar Test', href: '/services' },
    { name: 'Full Blood Count', href: '/services' },
    { name: 'X-Ray Scan', href: '/services' },
  ];

  const socialLinks = [
    {
      Icon: FaFacebook,
      color: footerStyles.facebookColor,
      name: 'Facebook',
      href: 'https://www.facebook.com/',
    },
    {
      Icon: FaXTwitter,
      color: footerStyles.xColor,
      name: 'X',
      href: 'https://www.x.com/',
    },
    {
      Icon: FaInstagram,
      color: footerStyles.instagramColor,
      name: 'Instagram',
      href: 'https://www.instagram.com/',
    },
    {
      Icon: FaLinkedin,
      color: footerStyles.linkedinColor,
      name: 'LinkedIn',
      href: 'https://www.linkedin.com/',
    },
    {
      Icon: FaYoutube,
      color: footerStyles.youtubeColor,
      name: 'YouTube',
      href: 'https://www.youtube.com/',
    },
  ];

  const handleNewsletterSubmit = (event) => {
    event.preventDefault();

    // Newsletter backend integration can be added here.
  };

  return (
    <footer className={footerStyles.footerContainer}>
      {/* Floating Background Icons */}
      <div className={footerStyles.floatingIcon1} aria-hidden="true">
        <Stethoscope className={footerStyles.stethoscopeIcon} />
      </div>

      <div
        className={footerStyles.floatingIcon2}
        style={{ animationDelay: '3s' }}
        aria-hidden="true"
      >
        <Activity className={footerStyles.activityIcon} />
      </div>

      <div className={footerStyles.mainContent}>
        <div className={footerStyles.gridContainer}>
          {/* Company Information */}
          <div className={footerStyles.companySection}>
            <div className={footerStyles.logoContainer}>
              <div className={footerStyles.logoWrapper}>
                <div className={footerStyles.logoImageContainer}>
                  <img
                    src={logo}
                    alt="CureLife logo"
                    className={footerStyles.logoImage}
                    loading="lazy"
                  />
                </div>
              </div>

              <div>
                <h2 className={footerStyles.companyName}>CureLife</h2>

                <p className={footerStyles.companyTagline}>
                  Healthcare Solutions
                </p>
              </div>
            </div>

            <p className={footerStyles.companyDescription}>
              Your trusted partner in healthcare innovation. We're
              committed to providing exceptional medical care with
              cutting-edge technology and compassionate service.
            </p>

            {/* Contact Information */}
            <div className={footerStyles.contactContainer}>
              <a
                href="tel:112"
                className={footerStyles.contactItem}
                aria-label="Call emergency services at 112"
              >
                <div className={footerStyles.contactIconWrapper}>
                  <Phone className={footerStyles.contactIcon} />
                </div>

                <span className={footerStyles.contactText}>112</span>
              </a>

              <a
                href="mailto:curelife.service@gmail.com"
                className={footerStyles.contactItem}
              >
                <div className={footerStyles.contactIconWrapper}>
                  <Mail className={footerStyles.contactIcon} />
                </div>

                <span className={footerStyles.contactText}>
                  curelife.service@gmail.com
                </span>
              </a>

              <div className={footerStyles.contactItem}>
                <div className={footerStyles.contactIconWrapper}>
                  <MapPin className={footerStyles.contactIcon} />
                </div>

                <span className={footerStyles.contactText}>
                  Patna, Bihar
                </span>
              </div>
            </div>
          </div>

          {/* Quick Links */}
          <div className={footerStyles.linksSection}>
            <h3 className={footerStyles.sectionTitle}>Quick Links</h3>

            <ul className={footerStyles.linksList}>
              {quickLinks.map((link, index) => (
                <li
                  key={link.name}
                  className={footerStyles.linkItem}
                >
                  <Link
                    to={link.href}
                    className={footerStyles.quickLink}
                    style={{
                      animationDelay: `${index * 60}ms`,
                    }}
                  >
                    <div className={footerStyles.quickLinkIconWrapper}>
                      <ArrowRight
                        className={footerStyles.quickLinkIcon}
                        aria-hidden="true"
                      />
                    </div>

                    <span>{link.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Services */}
          <div className={footerStyles.linksSection}>
            <h3 className={footerStyles.sectionTitle}>Our Services</h3>

            <ul className={footerStyles.linksList}>
              {services.map((service) => (
                <li key={service.name}>
                  <Link
                    to={service.href}
                    className={footerStyles.serviceLink}
                  >
                    <div
                      className={footerStyles.serviceIcon}
                      aria-hidden="true"
                    ></div>

                    <span>{service.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Newsletter and Social Links */}
          <div className={footerStyles.newsletterSection}>
            <h3 className={footerStyles.newsletterTitle}>
              Stay Connected
            </h3>

            <p className={footerStyles.newsletterDescription}>
              Subscribe for health tips, medical updates, and wellness
              insights delivered to your inbox.
            </p>

            <div className={footerStyles.newsletterForm}>
              {/* Mobile Newsletter Form */}
              <form
                className={footerStyles.mobileNewsletterContainer}
                onSubmit={handleNewsletterSubmit}
              >
                <input
                  type="email"
                  placeholder="Enter your email"
                  aria-label="Your email address"
                  className={footerStyles.emailInput}
                  required
                />

                <button
                  type="submit"
                  className={footerStyles.mobileSubscribeButton}
                >
                  <Send
                    className={footerStyles.mobileButtonIcon}
                    aria-hidden="true"
                  />

                  Subscribe
                </button>
              </form>

              {/* Desktop Newsletter Form */}
              <form
                className={footerStyles.desktopNewsletterContainer}
                onSubmit={handleNewsletterSubmit}
              >
                <input
                  type="email"
                  placeholder="Enter your email"
                  aria-label="Your email address"
                  className={footerStyles.desktopEmailInput}
                  required
                />

                <button
                  type="submit"
                  className={footerStyles.desktopSubscribeButton}
                >
                  <Send
                    className={footerStyles.desktopButtonIcon}
                    aria-hidden="true"
                  />

                  <span className={footerStyles.desktopButtonText}>
                    Subscribe
                  </span>
                </button>
              </form>

              {/* Social Media */}
              <div className={footerStyles.socialContainer}>
                {socialLinks.map(
                  ({ Icon, color, name, href }, index) => (
                    <a
                      key={name}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Visit CureLife on ${name}`}
                      className={footerStyles.socialLink}
                      style={{
                        animationDelay: `${index * 120}ms`,
                      }}
                    >
                      <div
                        className={footerStyles.socialIconBackground}
                        aria-hidden="true"
                      />

                      <Icon
                        className={`${footerStyles.socialIcon} ${color}`}
                        aria-hidden="true"
                      />
                    </a>
                  )
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Footer */}
        <div className={footerStyles.bottomSection}>
          <div className={footerStyles.copyright}>
            <span>
              &copy; {currentYear} CureLife Healthcare. All rights
              reserved.
            </span>
          </div>

          <div className={footerStyles.designerText}>
            <span>Designed by</span>

            <a
              href="https://mohit-portfolio-blue-eight.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className={footerStyles.designerLink}
            >
              Mohit Kumar
            </a>
          </div>
        </div>
      </div>

      <style>{footerStyles.animationStyles}</style>
    </footer>
  );
};

export default Footer;
