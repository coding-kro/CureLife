import Banner from '../components/Banner';
import Certification from '../components/Certification';
import HomeDoctors from '../components/HomeDoctors';
import Navbar from '../components/Navbar';
import Testimonial from '../components/Testimonial';

const Home = () => {
  return (
    <div>
      <Navbar />
      <Banner />
      <Certification />
      <HomeDoctors />
      <Testimonial />
    </div>
  );
};

export default Home;
