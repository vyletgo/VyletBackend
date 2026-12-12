import { Router } from 'express';
import * as reserva from '../controllers/reserva.controller.js';
import { authenticate, authenticateOpcional } from '../middlewares/auth.js';
import { requireReservasHabilitadas } from '../middlewares/reservas.js';

const router = Router();

router.post('/sucursales/:id/reservas', authenticateOpcional, requireReservasHabilitadas, reserva.crearReserva);
router.post('/sucursales/:id/reservas/manual', authenticate, requireReservasHabilitadas, reserva.crearReservaManual);
router.get('/mis-reservas', authenticate, reserva.misReservas);
router.get('/empresas/:id/reservas', authenticate, reserva.listarReservasEmpresa);
router.patch('/empresas/:id/reservas/:reservaId', authenticate, requireReservasHabilitadas, reserva.actualizarEstadoReserva);
router.get('/sucursales/:id/reservas', authenticate, reserva.listarReservasSucursal);
router.patch('/sucursales/:id/reservas/:reservaId', authenticate, requireReservasHabilitadas, reserva.actualizarEstadoReservaSucursal);

export default router;