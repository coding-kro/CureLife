import { certificationStyles } from '../assets/dummyStyles';

import C1 from '../assets/C1.png';
import C2 from '../assets/C2.png';
import C3 from '../assets/C3.png';
import C4 from '../assets/C4.svg';
import C5 from '../assets/C5.png';
import C6 from '../assets/C6.png';
import C7 from '../assets/C7.svg';

const Certification = () => {
  const certifications = [
    {
      id: 1,
      name: 'Medical Commission',
      image: C1,
      alt: 'Medical Commission certification logo',
      type: 'international',
    },
    {
      id: 2,
      name: 'Government Approved',
      image: C2,
      alt: 'Government approval logo',
      type: 'government',
    },
    {
      id: 3,
      name: 'NABH Accredited',
      image: C3,
      alt: 'NABH accreditation logo',
      type: 'healthcare',
    },
    {
      id: 4,
      name: 'Medical Council',
      image: C4,
      alt: 'Medical Council logo',
      type: 'government',
    },
    {
      id: 5,
      name: 'Quality Healthcare',
      image: C5,
      alt: 'Quality Healthcare certification logo',
      type: 'healthcare',
    },
    {
      id: 6,
      name: 'Paramedical Council',
      image: C6,
      alt: 'Paramedical Council logo',
      type: 'healthcare',
    },
    {
      id: 7,
      name: 'Ministry of Health',
      image: C7,
      alt: 'Ministry of Health logo',
      type: 'government',
    },
  ];

  // Duplicate items to create a continuous marquee effect.
  const duplicatedCertifications = [
    ...certifications,
    ...certifications,
    ...certifications,
  ];

  return (
    <section
      className={certificationStyles.container}
      aria-labelledby="certification-heading"
    >
      {/* Decorative Background */}
      <div className={certificationStyles.backgroundGrid} aria-hidden="true">
        <div className={certificationStyles.topLine}></div>

        <div className={certificationStyles.gridContainer}>
          <div className={certificationStyles.grid}>
            {Array.from({ length: 144 }, (_, index) => (
              <div key={index} className={certificationStyles.gridCell}></div>
            ))}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className={certificationStyles.contentWrapper}>
        {/* Heading */}
        <div className={certificationStyles.headingContainer}>
          <div className={certificationStyles.headingInner}>
            <div className={certificationStyles.leftLine}></div>
            <div className={certificationStyles.rightLine}></div>

            <h2
              id="certification-heading"
              className={certificationStyles.title}
            >
              <span className={certificationStyles.titleText}>
                CERTIFIED &amp; EXCELLENCE
              </span>
            </h2>
          </div>

          <p className={certificationStyles.subtitle}>
            Government recognized and internationally accredited healthcare
            standards
          </p>

          <div className={certificationStyles.badgeContainer}>
            <div
              className={certificationStyles.badgeDot}
              aria-hidden="true"
            ></div>

            <span className={certificationStyles.badgeText}>
              OFFICIALLY CERTIFIED
            </span>
          </div>
        </div>

        {/* Certification Logos */}
        <div className={certificationStyles.logosContainer}>
          <div className={certificationStyles.logosInner}>
            <div className={certificationStyles.logosFlexContainer}>
              <div className={certificationStyles.logosMarquee}>
                {duplicatedCertifications.map((cert, index) => {
                  const isDuplicate = index >= certifications.length;

                  return (
                    <div
                      key={`cert-${cert.id}-${index}`}
                      className={certificationStyles.logoItem}
                      aria-hidden={isDuplicate ? 'true' : undefined}
                    >
                      <div className="relative">
                        <img
                          src={cert.image}
                          alt={isDuplicate ? '' : cert.alt}
                          className={certificationStyles.logoImage}
                          loading="lazy"
                          decoding="async"
                        />
                      </div>

                      <span className={certificationStyles.logoText}>
                        {cert.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Marquee Animation */}
      <style>{certificationStyles.animationStyles}</style>
    </section>
  );
};

export default Certification;
