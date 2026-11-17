import { useNavigate } from 'react-router-dom';
import { bannerStyles } from '../assets/dummyStyles';
import {
  Calendar,
  Clock,
  Phone,
  Ribbon,
  ShieldUser,
  Star,
  Stethoscope,
  Users,
} from 'lucide-react';
import banner from '../assets/BannerImg.png';

const Banner = () => {
  const navigate = useNavigate();

  return (
    <div className={bannerStyles.bannerContainer}>
      <div className={bannerStyles.mainContainer}>
        <div className={bannerStyles.borderOutline}>
          <div className={bannerStyles.outerAnimatedBand}></div>
          <div className={bannerStyles.innerWhiteBorder}></div>
        </div>

        <div className={bannerStyles.contentContainer}>
          <div className={bannerStyles.flexContainer}>
            {/* Left Content */}
            <div className={bannerStyles.leftContent}>
              <div className={bannerStyles.headerBadgeContainer}>
                <div className={bannerStyles.stethoscopeContainer}>
                  <div className={bannerStyles.stethoscopeInner}>
                    <Stethoscope
                      className={bannerStyles.stethoscopeIcon}
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <div className={bannerStyles.titleContainer}>
                  <h1 className={bannerStyles.title}>
                    Cure
                    <span className={bannerStyles.titleGradient}>Life</span>
                  </h1>

                  {/* Rating Stars */}
                  <div
                    className={bannerStyles.starsContainer}
                    aria-label="5 out of 5 stars"
                  >
                    <div className={bannerStyles.starsInner}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          className={bannerStyles.starIcon}
                          key={star}
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Tagline */}
              <p className={bannerStyles.tagline}>
                Premium HealthCare
                <span className={`block ${bannerStyles.taglineHighlight}`}>
                  At Your Fingertips
                </span>
              </p>

              {/* Features */}
              <div className={bannerStyles.featuresGrid}>
                <div
                  className={`${bannerStyles.featureItem} ${bannerStyles.featureBorderGreen}`}
                >
                  <Ribbon
                    className={bannerStyles.featureIcon}
                    aria-hidden="true"
                  />
                  <span className={bannerStyles.featureText}>
                    Certified Specialist
                  </span>
                </div>

                <div
                  className={`${bannerStyles.featureItem} ${bannerStyles.featureBorderBlue}`}
                >
                  <Clock
                    className={bannerStyles.featureIcon}
                    aria-hidden="true"
                  />
                  <span className={bannerStyles.featureText}>
                    24/7 Availability
                  </span>
                </div>

                <div
                  className={`${bannerStyles.featureItem} ${bannerStyles.featureBorderEmerald}`}
                >
                  <ShieldUser
                    className={bannerStyles.featureIcon}
                    aria-hidden="true"
                  />
                  <span className={bannerStyles.featureText}>
                    Safe &amp; Secure
                  </span>
                </div>

                <div
                  className={`${bannerStyles.featureItem} ${bannerStyles.featureBorderPurple}`}
                >
                  <Users
                    className={bannerStyles.featureIcon}
                    aria-hidden="true"
                  />
                  <span className={bannerStyles.featureText}>500+ Doctors</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className={bannerStyles.ctaButtonsContainer}>
                <button
                  type="button"
                  onClick={() => navigate('/doctors')}
                  className={bannerStyles.bookButton}
                  aria-label="Book a doctor appointment"
                >
                  <div className={bannerStyles.bookButtonOverlay}></div>

                  <div className={bannerStyles.bookButtonContent}>
                    <Calendar
                      className={bannerStyles.bookButtonIcon}
                      aria-hidden="true"
                    />
                    <span>Book Appointment Now</span>
                  </div>
                </button>

                <a
                  href="tel:112"
                  className={bannerStyles.emergencyButton}
                  aria-label="Call emergency services at 112"
                >
                  <div className={bannerStyles.emergencyButtonContent}>
                    <Phone
                      className={bannerStyles.emergencyButtonIcon}
                      aria-hidden="true"
                    />
                    <span>Emergency Call</span>
                  </div>
                </a>
              </div>
            </div>

            {/* Right Image */}
            <div className={bannerStyles.rightImageSection}>
              <div className={bannerStyles.imageContainer}>
                <div className={bannerStyles.imageFrame}>
                  <img
                    src={banner}
                    alt="CureLife healthcare and medical services"
                    className={bannerStyles.image}
                    loading="eager"
                    decoding="async"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Banner;
