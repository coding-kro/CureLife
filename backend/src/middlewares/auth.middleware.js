import { getAuth } from '@clerk/express';

export const requireClerkAuth = (req, res, next) => {
  try {
    const auth = getAuth(req);
    const userId = auth?.userId;

    if (!userId) {
      console.error('Clerk authentication failed:', {
        path: req.originalUrl,
        method: req.method,
        hasAuthorizationHeader: Boolean(req.headers.authorization),
        authorizationScheme:
          req.headers.authorization?.split(' ')[0] || 'missing',
        userId: auth?.userId ?? null,
        isAuthenticated: auth?.isAuthenticated ?? null,
      });

      return res.status(401).json({
        success: false,
        message: 'Unauthorized. Please sign in first.',
      });
    }

    req.authUserId = userId;
    return next();
  } catch (error) {
    console.error('Clerk authentication error:', error.message);

    return res.status(401).json({
      success: false,
      message: 'Unable to verify authentication.',
    });
  }
};
