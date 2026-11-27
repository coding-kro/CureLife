import  { useEffect } from 'react';
import axios from 'axios';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@clerk/react';

const API_BASE = (
  import.meta.env.VITE_API_BASE || 'http://localhost:3000/api'
).replace(/\/+$/, '');

const API = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
});

const VerifyPaymentPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { isLoaded, isSignedIn, getToken } = useAuth();

  useEffect(() => {
    if (!isLoaded) return;

    let cancelled = false;

    const verifyPayment = async () => {
      const params = new URLSearchParams(location.search);

      // Handle cancelled payment
      if (location.pathname === '/appointment/cancel') {
        navigate('/appointments?payment_status=Cancelled', {
          replace: true,
        });
        return;
      }

      if (!isSignedIn) {
        navigate('/appointments?payment_status=Failed', {
          replace: true,
        });
        return;
      }

      // Razorpay callback parameters
      const razorpayOrderId = params.get('razorpay_order_id');
      const razorpayPaymentId = params.get('razorpay_payment_id');
      const razorpaySignature = params.get('razorpay_signature');

      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        navigate('/appointments?payment_status=Failed', {
          replace: true,
        });
        return;
      }

      try {
        const token = await getToken();

        if (!token) {
          throw new Error('Authentication token unavailable.');
        }

        const response = await API.post(
          '/appointments/confirm',
          {
            razorpay_order_id: razorpayOrderId,
            razorpay_payment_id: razorpayPaymentId,
            razorpay_signature: razorpaySignature,
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );

        if (cancelled) return;

        if (response?.data?.success) {
          navigate('/appointments?payment_status=Paid', {
            replace: true,
          });
        } else {
          navigate('/appointments?payment_status=Failed', {
            replace: true,
          });
        }
      } catch (error) {
        console.error(
          'Payment verification failed:',
          error?.response?.data || error.message,
        );

        if (!cancelled) {
          navigate('/appointments?payment_status=Failed', {
            replace: true,
          });
        }
      }
    };

    verifyPayment();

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

export default VerifyPaymentPage;
