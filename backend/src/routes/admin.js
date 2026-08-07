import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { validateBody } from '../middleware/validate.js';
import { listUsers, getUser, updateUserRole, setBanStatus, listRoles, updateRoleSchema, banSchema } from '../controllers/admin.js';

const router = Router();

router.use(authMiddleware, requireAdmin);

router.get('/roles', listRoles);
router.get('/users', listUsers);
router.get('/users/:id', getUser);
router.patch('/users/:id/role', validateBody(updateRoleSchema), updateUserRole);
router.patch('/users/:id/ban', validateBody(banSchema), setBanStatus);

export default router;
