import { getAuth } from '@clerk/express';

export const requireClerkAuth = (req, res, next) => {
  try {
    const auth = getAuth(req);

    const userId = auth?.userId || null;

    if (!userId) {
      console.error('Clerk authentication failed:', {
        path: req.originalUrl,
        method: req.method,
        hasAuthorizationHeader: Boolean(req.headers.authorization),
        authorizationScheme:
          req.headers.authorization?.split(' ')[0] || 'missing',
        hasClerkAuth: Boolean(auth),
        userId: auth?.userId || null,
        isAuthenticated: auth?.isAuthenticated ?? null,
      });

      return res.status(401).json({
        success: false,
        message:
          'Unauthorized. Clerk session is missing or expired. Please sign in again.',
      });
    }

    // Store authenticated Clerk user ID for controllers.
    req.authUserId = userId;

    return next();
  } catch (error) {
    console.error('Clerk authentication middleware error:', {
      message: error.message,
      path: req.originalUrl,
      method: req.method,
    });

    return res.status(401).json({
      success: false,
      message: 'Unable to verify your Clerk authentication.',
    });
  }
};
