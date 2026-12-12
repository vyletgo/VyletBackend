// Interruptor global de reservas.
// Solo se habilitan si RESERVAS_HABILITADAS=true (apagadas por defecto).
export const reservasHabilitadas = () => (process.env.RESERVAS_HABILITADAS ?? '').toLowerCase() === 'true';
