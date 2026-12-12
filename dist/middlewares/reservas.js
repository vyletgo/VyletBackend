import { reservasHabilitadas } from '../services/features.service.js';
export const requireReservasHabilitadas = (_req, res, next) => {
    if (!reservasHabilitadas()) {
        return res.status(403).json({ error: 'Las reservas están temporalmente deshabilitadas.' });
    }
    next();
};
