import { Router } from 'express';
import { appointmentController } from '../controllers/appointment.controller';
import { authController } from '../controllers/auth.controller';
import { dashboardController } from '../controllers/dashboard.controller';
import { patientController } from '../controllers/patient.controller';
import { psychologistController } from '../controllers/psychologist.controller';
import { userController } from '../controllers/user.controller';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import { asyncHandler } from '../middlewares/error.middleware';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'PsiCore API' });
});

// Autenticação
apiRouter.post('/auth/login', asyncHandler(authController.login));
apiRouter.post('/auth/logout', authenticate, asyncHandler(authController.logout));
apiRouter.get('/auth/me', authenticate, asyncHandler(authController.me));
apiRouter.patch('/auth/me', authenticate, asyncHandler(authController.updateMe));

// Dashboard
apiRouter.get('/dashboard', authenticate, asyncHandler(dashboardController.summary));

// Gestão de Usuários (somente ADMIN)
apiRouter.get('/users', authenticate, authorizeRoles('ADMIN'), asyncHandler(userController.list));
apiRouter.post('/users', authenticate, authorizeRoles('ADMIN'), asyncHandler(userController.create));
apiRouter.patch('/users/:id', authenticate, authorizeRoles('ADMIN'), asyncHandler(userController.update));

// Psicólogos
apiRouter.get(
  '/psychologists',
  authenticate,
  authorizeRoles('ADMIN', 'PSICOLOGO', 'ATENDENTE'),
  asyncHandler(psychologistController.list)
);
apiRouter.post(
  '/psychologists',
  authenticate,
  authorizeRoles('ADMIN'),
  asyncHandler(psychologistController.create)
);
apiRouter.patch(
  '/psychologists/:id',
  authenticate,
  authorizeRoles('ADMIN', 'PSICOLOGO'),
  asyncHandler(psychologistController.update)
);

// Clientes / Pacientes
apiRouter.get(
  '/patients',
  authenticate,
  authorizeRoles('ADMIN', 'PSICOLOGO', 'ATENDENTE'),
  asyncHandler(patientController.list)
);
apiRouter.post(
  '/patients',
  authenticate,
  authorizeRoles('ADMIN', 'PSICOLOGO', 'ATENDENTE'),
  asyncHandler(patientController.create)
);
apiRouter.get(
  '/patients/:id',
  authenticate,
  authorizeRoles('ADMIN', 'PSICOLOGO', 'ATENDENTE'),
  asyncHandler(patientController.getById)
);
apiRouter.patch(
  '/patients/:id',
  authenticate,
  authorizeRoles('ADMIN', 'PSICOLOGO', 'ATENDENTE'),
  asyncHandler(patientController.update)
);

// Inovação: Agenda Multiárea com Confirmação de Atendimento
apiRouter.get(
  '/appointments',
  authenticate,
  authorizeRoles('ADMIN', 'PSICOLOGO', 'ATENDENTE'),
  asyncHandler(appointmentController.list)
);
apiRouter.post(
  '/appointments',
  authenticate,
  authorizeRoles('ADMIN', 'PSICOLOGO', 'ATENDENTE'),
  asyncHandler(appointmentController.create)
);
apiRouter.patch(
  '/appointments/:id/status',
  authenticate,
  authorizeRoles('ADMIN', 'PSICOLOGO', 'ATENDENTE'),
  asyncHandler(appointmentController.updateStatus)
);

// Auditoria (somente leitura para ADMIN — sem rota de exclusão)
apiRouter.get(
  '/audit-logs',
  authenticate,
  authorizeRoles('ADMIN'),
  asyncHandler(dashboardController.auditLogs)
);