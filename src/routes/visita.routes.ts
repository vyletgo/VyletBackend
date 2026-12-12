import { Router } from 'express';
import * as visitaController from '../controllers/visita.controller.js';
import { authenticate, authenticateOpcional } from '../middlewares/auth.js';
import { requireReservasHabilitadas } from '../middlewares/reservas.js';

const router = Router();

router.get('/sucursales/:id/reservas-visita', authenticateOpcional, visitaController.disponibilidad);
router.post('/sucursales/:id/reservas-visita', authenticate, requireReservasHabilitadas, visitaController.crearReservaVisita);
router.get('/sucursales/:id/reservas-visita/listado', authenticate, visitaController.listarReservasVisita);
router.patch('/sucursales/:id/reservas-visita/:reservaId', authenticate, requireReservasHabilitadas, visitaController.actualizarEstadoVisita);
router.post('/visitas/sucursal/:id', authenticateOpcional, visitaController.registrarVisita);

export default router;