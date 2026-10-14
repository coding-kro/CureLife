import { getAuth } from '@clerk/express';

export const requireClerkAuth = (req, res, next) => {
  const { userId } = getAuth(req);

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized. Please sign in first.',
    });
  }

  next();
};
