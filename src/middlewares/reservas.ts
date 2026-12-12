import { Request, Response, NextFunction } from 'express';
import { reservasHabilitadas } from '../services/features.service.js';

export const requireReservasHabilitadas = (_req: Request, res: Response, next: NextFunction) => {
  if (!reservasHabilitadas()) {
    return res.status(403).json({ error: 'Las reservas están temporalmente deshabilitadas.' });
  }
  next();
};
