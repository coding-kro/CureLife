import { useEffect } from 'react';
import axios from 'axios';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@clerk/react';

const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000/api'
).replace(/\/+$/, '');

const API = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
});

const VerifyServicePaymentPage = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const { isLoaded, isSignedIn, getToken } = useAuth();

  useEffect(() => {
    if (!isLoaded) return;

    let cancelled = false;

    const verifyServicePayment = async () => {
      const params = new URLSearchParams(location.search);

      // Handle cancelled payment
      if (location.pathname === '/service-appointment/cancel') {
        navigate('/appointments?service_payment=Cancelled', {
          replace: true,
        });
        return;
      }

      if (!isSignedIn) {
        navigate('/appointments?service_payment=Failed', {
          replace: true,
        });
        return;
      }

      // Razorpay response parameters
      const orderId = params.get('razorpay_order_id');
      const paymentId = params.get('razorpay_payment_id');
      const signature = params.get('razorpay_signature');

      if (!orderId || !paymentId || !signature) {
        navigate('/appointments?service_payment=Failed', {
          replace: true,
        });
        return;
      }

      try {
        const token = await getToken();

        if (!token) {
          throw new Error('Clerk authentication token unavailable.');
        }

        const response = await API.post(
          '/service-appointments/confirm',
          {
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: signature,
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );

        if (cancelled) return;

        if (response?.data?.success) {
          navigate('/appointments?service_payment=Paid', {
            replace: true,
          });
        } else {
          navigate('/appointments?service_payment=Failed', {
            replace: true,
          });
        }
      } catch (error) {
        console.error(
          'Service payment verification failed:',
          error?.response?.data || error.message,
        );

        if (!cancelled) {
          navigate('/appointments?service_payment=Failed', {
            replace: true,
          });
        }
      }
    };

    verifyServicePayment();

    return () => {
      cancelled = true;
    };
  }, [
    isLoaded,
    isSignedIn,
    getToken,
    location.pathname,
    location.search,
    navigate,
  ]);

  return null;
};

export default VerifyServicePaymentPage;
