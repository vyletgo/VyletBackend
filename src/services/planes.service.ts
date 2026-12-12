import { prisma } from './prisma.js';
import { reservasHabilitadas } from './features.service.js';

export const PLAN_GRATIS_ID = 1;
export const DIAS_DEFAULT_SUSCRIPCION = 365;

// Suscripción activa de una empresa (con su plan)
export const suscripcionActiva = async (empresaId: number) => {
  const hoy = new Date();
  return prisma.suscripciones.findFirst({
    where: { empresa_id: empresaId, estado: 'activa', fecha_fin: { gte: hoy } },
    orderBy: { fecha_fin: 'desc' },
    include: { planes: true }
  });
};

// Plan efectivo de la empresa. Sin suscripción activa => plan Gratis por defecto.
export const planEfectivo = async (empresaId: number) => {
  const sub = await suscripcionActiva(empresaId);
  if (sub?.planes) return { suscripcion: sub, plan: sub.planes };
  const gratis = await prisma.planes.findFirst({ where: { id: PLAN_GRATIS_ID } });
  return { suscripcion: null, plan: gratis };
};

export interface PermisosPlan {
  reservas: boolean;
  cupones: boolean;
  cartillas: boolean;
}

// Un plan solo habilita funciones si es pagado y el flag está activo.
const permisosDePlan = (plan: any): PermisosPlan => {
  const pagado = Number(plan?.precio ?? 0) > 0;
  return {
    reservas: reservasHabilitadas() && pagado && plan?.permite_reservas === true,
    cupones: pagado && plan?.permite_cupones === true,
    cartillas: pagado && plan?.permite_cartillas === true,
  };
};

export const permisosPlanEmpresa = async (empresaId: number): Promise<PermisosPlan> => {
  const { plan } = await planEfectivo(empresaId);
  return permisosDePlan(plan);
};

export const permisosPlanPorEmpresa = async (empresaIds: number[]): Promise<Map<number, PermisosPlan>> => {
  const ids = [...new Set(empresaIds.filter((id) => Number.isInteger(id) && id > 0))];
  const resultado = new Map<number, PermisosPlan>();
  if (ids.length === 0) return resultado;

  const hoy = new Date();
  const [suscripciones, gratis] = await Promise.all([
    prisma.suscripciones.findMany({
      where: { empresa_id: { in: ids }, estado: 'activa', fecha_fin: { gte: hoy } },
      orderBy: { fecha_fin: 'desc' },
      include: { planes: true }
    }),
    prisma.planes.findFirst({ where: { id: PLAN_GRATIS_ID } })
  ]);

  const planPorEmpresa = new Map<number, any>();
  for (const sub of suscripciones) {
    const empresaId = sub.empresa_id;
    if (empresaId == null) continue;
    if (!planPorEmpresa.has(empresaId) && sub.planes) {
      planPorEmpresa.set(empresaId, sub.planes);
    }
  }

  for (const id of ids) {
    resultado.set(id, permisosDePlan(planPorEmpresa.get(id) ?? gratis));
  }
  return resultado;
};

const aLimite = (cantidad: number | null | undefined, defecto: number): number | null => {
  if (cantidad === null || cantidad === undefined) return defecto;
  if (cantidad >= 999999) return null;
  return cantidad;
};

// Límite de sucursales de una empresa (null = ilimitado). Sin suscripción => plan Gratis (1)
export const limiteSucursales = async (empresaId: number): Promise<number | null> => {
  const { plan } = await planEfectivo(empresaId);
  return aLimite(plan?.cantidad_sucursales, 1);
};

// Límite de productos/servicios de una empresa (null = ilimitado). Sin suscripción => plan Gratis (5)
export const limiteProductos = async (empresaId: number): Promise<number | null> => {
  const { plan } = await planEfectivo(empresaId);
  return aLimite(plan?.cantidad_productos, 5);
};

// ¿El plan de la empresa permite crear cupones? Sin suscripción => plan Gratis (no)
export const permiteCupones = async (empresaId: number): Promise<boolean> =>
  (await permisosPlanEmpresa(empresaId)).cupones;

// ¿El plan de la empresa permite cartillas?
export const permiteCartillas = async (empresaId: number): Promise<boolean> =>
  (await permisosPlanEmpresa(empresaId)).cartillas;

// ¿El plan de la empresa permite reservas? Sin suscripción => plan Gratis (no)
export const permiteReservas = async (empresaId: number): Promise<boolean> =>
  (await permisosPlanEmpresa(empresaId)).reservas;

// ¿La empresa tiene reservas habilitadas por su plan?
export const empresaTieneReservas = async (empresaId: number): Promise<boolean> =>
  permiteReservas(empresaId);

// Nombre del plan vigente de una empresa (para mensajes de error)
export const nombrePlan = async (empresaId: number): Promise<string> => {
  const { plan } = await planEfectivo(empresaId);
  return plan?.nombre ?? 'Gratis';
};
