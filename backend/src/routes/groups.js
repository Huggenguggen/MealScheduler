import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { enforceGroupLimit } from '../middleware/tierLimit.js';
import { validateBody } from '../middleware/validate.js';
import { createGroup, joinGroup, listMyGroups, leaveGroup, getGroup, createGroupSchema, joinGroupSchema } from '../controllers/groups.js';
import { patchSchedule, getWeekSchedules, patchScheduleSchema } from '../controllers/schedules.js';
import { scheduleLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.use(authMiddleware);

router.get('/', listMyGroups);
router.post('/', enforceGroupLimit, validateBody(createGroupSchema), createGroup);
router.post('/join', enforceGroupLimit, validateBody(joinGroupSchema), joinGroup);
router.get('/:id', getGroup);
router.post('/:id/leave', leaveGroup);

// schedules nested
router.get('/:id/schedules', scheduleLimiter, getWeekSchedules);
router.patch('/:id/schedules', scheduleLimiter, validateBody(patchScheduleSchema), patchSchedule);

export default router;
