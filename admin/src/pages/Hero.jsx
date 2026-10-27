import Navbar from '../components/Navbar';
import { heroStyles } from '../assets/dummyStyles';
import logoImg from '../assets/logo.png';

const Hero = ({ role = 'admin', userName = 'Doctor' }) => {
  const isDoctor = role === 'doctor';

  const displayName = String(userName || 'Doctor').trim() || 'Doctor';

  return (
    <div className={heroStyles.container}>
      <Navbar />

      <main className={heroStyles.mainContainer}>
        <section className={heroStyles.section} aria-labelledby="hero-heading">
          {/* Decorative background */}
          <div className={heroStyles.decorativeBg.container} aria-hidden="true">
            <div className={heroStyles.decorativeBg.blurBackground}>
              <div className={heroStyles.decorativeBg.blurShape} />
            </div>
          </div>

          {/* Hero content */}
          <div className={heroStyles.contentBox}>
            <div className={heroStyles.logoContainer}>
              <img
                src={logoImg}
                alt="CureLife"
                className={heroStyles.logo}
                draggable="false"
              />
            </div>

            <h1 id="hero-heading" className={heroStyles.heading}>
              {isDoctor
                ? `Welcome, Dr. ${displayName}`
                : 'WELCOME TO CURELIFE ADMIN PANEL'}
            </h1>

            <p className={heroStyles.description}>
              {isDoctor
                ? 'Access your patient records, manage appointments, and review medical reports securely from your dashboard.'
                : 'Manage hospital operations, doctors, staff, patient records, and system settings from a centralized control panel.'}
            </p>

            {/* Information cards */}
            <div className={heroStyles.infoCards.container}>
              <article className={heroStyles.infoCards.card}>
                <h2 className={heroStyles.infoCards.cardTitle}>
                  Secure Access
                </h2>

                <p className={heroStyles.infoCards.cardText}>
                  Role-based login with protected medical data.
                </p>
              </article>

              <article className={heroStyles.infoCards.card}>
                <h2 className={heroStyles.infoCards.cardTitle}>
                  Real-time Management
                </h2>

                <p className={heroStyles.infoCards.cardText}>
                  Monitor hospital activity and patient flow.
                </p>
              </article>

              <article className={heroStyles.infoCards.card}>
                <h2 className={heroStyles.infoCards.cardTitle}>
                  Medical Dashboard
                </h2>

                <p className={heroStyles.infoCards.cardText}>
                  Clean, fast, and doctor-friendly interface.
                </p>
              </article>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default Hero;
