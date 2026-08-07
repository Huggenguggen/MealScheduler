import { Router } from 'express';
import { mockLogin, me, updateSettings, mockLoginSchema, updateSettingsSchema, googleRedirect, googleCallback } from '../controllers/auth.js';
import { authMiddleware } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { authLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.post('/mock-login', authLimiter, validateBody(mockLoginSchema), mockLogin);
router.get('/google', googleRedirect);
router.get('/google/callback', googleCallback);
router.get('/me', authMiddleware, me);
router.patch('/settings', authMiddleware, validateBody(updateSettingsSchema), updateSettings);

export default router;
