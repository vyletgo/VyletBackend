import { prisma } from '../services/prisma.js';
const includePublicidad = {
    empresas: { select: { id: true, nombre: true, logo: true } },
    publicidad_ubicaciones: {
        include: { ubicaciones_publicidad: { select: { nombre: true } } }
    }
};
const parseFecha = (v) => (v === undefined || v === null || v === '' ? undefined : new Date(String(v)));
const parseDecimal = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v));
const separarUbicaciones = (valor) => {
    if (Array.isArray(valor)) {
        return valor.map((v) => String(v).trim()).filter(Boolean);
    }
    if (typeof valor !== 'string')
        return [];
    return valor.split(',').map((v) => v.trim()).filter(Boolean);
};
const normalizarUbicaciones = (valor) => {
    if (valor === undefined)
        return undefined;
    return [...new Set(separarUbicaciones(valor))];
};
const ubicacionesDePublicidad = (publicidad) => {
    const desdeTabla = (publicidad.publicidad_ubicaciones ?? [])
        .map((relacion) => relacion.ubicaciones_publicidad?.nombre)
        .filter((nombre) => Boolean(nombre));
    if (desdeTabla.length > 0)
        return [...new Set(desdeTabla)];
    return [...new Set(separarUbicaciones(publicidad.ubicacion))];
};
const serializarPublicidad = (publicidad) => ({
    ...publicidad,
    ubicaciones: ubicacionesDePublicidad(publicidad)
});
const sincronizarUbicaciones = async (tx, publicidadId, ubicaciones) => {
    await tx.publicidad_ubicaciones.deleteMany({ where: { publicidad_id: publicidadId } });
    if (ubicaciones.length === 0)
        return;
    const ubicacionIds = [];
    for (const nombre of ubicaciones) {
        const existente = await tx.ubicaciones_publicidad.findFirst({ where: { nombre } });
        const registro = existente ?? await tx.ubicaciones_publicidad.create({ data: { nombre } });
        ubicacionIds.push(registro.id);
    }
    await tx.publicidad_ubicaciones.createMany({
        data: ubicacionIds.map((ubicacion_id) => ({ publicidad_id: publicidadId, ubicacion_id }))
    });
};
const buildData = (body) => {
    const data = {};
    const campos = ['titulo', 'subtitulo', 'imagen', 'enlace', 'descripcion', 'ubicacion', 'estado'];
    for (const c of campos)
        if (body[c] !== undefined)
            data[c] = body[c];
    if (body.empresa_id !== undefined)
        data.empresa_id = Number(body.empresa_id);
    if (body.fecha_inicio !== undefined)
        data.fecha_inicio = body.fecha_inicio === '' || body.fecha_inicio === null ? null : parseFecha(body.fecha_inicio);
    if (body.fecha_fin !== undefined)
        data.fecha_fin = body.fecha_fin === '' || body.fecha_fin === null ? null : parseFecha(body.fecha_fin);
    if (body.presupuesto !== undefined)
        data.presupuesto = body.presupuesto === '' || body.presupuesto === null ? null : parseDecimal(body.presupuesto);
    if (body.activo !== undefined)
        data.activo = typeof body.activo === 'boolean' ? body.activo : body.activo === '1' || body.activo === 'true';
    return data;
};
// GET /api/publicidad  (público: solo activas)
export const listPublic = async (req, res) => {
    try {
        const hoy = new Date();
        const publicidades = await prisma.publicidades.findMany({
            where: {
                activo: true,
                estado: 'activa',
                OR: [{ fecha_inicio: null }, { fecha_inicio: { lte: hoy } }],
                AND: [{ OR: [{ fecha_fin: null }, { fecha_fin: { gte: hoy } }] }]
            },
            orderBy: { fecha_creacion: 'desc' },
            include: includePublicidad
        });
        res.json(publicidades.map(serializarPublicidad));
    }
    catch (error) {
        console.error('Error listando publicidad:', error);
        res.status(500).json({ error: 'Error al listar publicidad' });
    }
};
// GET /api/admin/publicidad  (staff Vylet: todas)
export const adminList = async (req, res) => {
    try {
        const publicidades = await prisma.publicidades.findMany({
            orderBy: { fecha_creacion: 'desc' },
            include: includePublicidad
        });
        res.json(publicidades.map(serializarPublicidad));
    }
    catch (error) {
        console.error('Error listando publicidad (admin):', error);
        res.status(500).json({ error: 'Error al listar publicidad' });
    }
};
// POST /api/admin/publicidad
export const adminCreate = async (req, res) => {
    try {
        const data = buildData(req.body);
        const ubicaciones = normalizarUbicaciones(req.body.ubicaciones) ?? normalizarUbicaciones(req.body.ubicacion) ?? [];
        if (!data.titulo)
            return res.status(400).json({ error: 'titulo es requerido' });
        if (!data.empresa_id)
            return res.status(400).json({ error: 'empresa_id es requerido' });
        if (ubicaciones.length === 0)
            return res.status(400).json({ error: 'Selecciona al menos una ubicación' });
        const empresa = await prisma.empresas.findUnique({ where: { id: data.empresa_id } });
        if (!empresa)
            return res.status(404).json({ error: 'Empresa no encontrada' });
        data.estado = data.estado ?? 'activa';
        data.ubicacion = ubicaciones[0];
        const publicidad = await prisma.$transaction(async (tx) => {
            const creada = await tx.publicidades.create({ data });
            await sincronizarUbicaciones(tx, creada.id, ubicaciones);
            return tx.publicidades.findUniqueOrThrow({ where: { id: creada.id }, include: includePublicidad });
        });
        res.status(201).json(serializarPublicidad(publicidad));
    }
    catch (error) {
        console.error('Error creando publicidad:', error);
        res.status(500).json({ error: 'Error al crear publicidad' });
    }
};
// PATCH /api/admin/publicidad/:publicidadId
export const adminUpdate = async (req, res) => {
    try {
        const publicidadId = Number(req.params.publicidadId);
        const publicidad = await prisma.publicidades.findUnique({ where: { id: publicidadId } });
        if (!publicidad)
            return res.status(404).json({ error: 'Publicidad no encontrada' });
        const data = buildData(req.body);
        const ubicaciones = normalizarUbicaciones(req.body.ubicaciones) ?? normalizarUbicaciones(req.body.ubicacion);
        if (ubicaciones !== undefined && ubicaciones.length === 0) {
            return res.status(400).json({ error: 'Selecciona al menos una ubicación' });
        }
        if (data.empresa_id) {
            const empresa = await prisma.empresas.findUnique({ where: { id: data.empresa_id } });
            if (!empresa)
                return res.status(404).json({ error: 'Empresa no encontrada' });
        }
        if (ubicaciones !== undefined)
            data.ubicacion = ubicaciones[0];
        const actualizado = await prisma.$transaction(async (tx) => {
            await tx.publicidades.update({ where: { id: publicidadId }, data });
            if (ubicaciones !== undefined) {
                await sincronizarUbicaciones(tx, publicidadId, ubicaciones);
            }
            return tx.publicidades.findUniqueOrThrow({ where: { id: publicidadId }, include: includePublicidad });
        });
        res.json(serializarPublicidad(actualizado));
    }
    catch (error) {
        console.error('Error actualizando publicidad:', error);
        res.status(500).json({ error: 'Error al actualizar publicidad' });
    }
};
// DELETE /api/admin/publicidad/:publicidadId  (soft)
export const adminRemove = async (req, res) => {
    try {
        const publicidadId = Number(req.params.publicidadId);
        const publicidad = await prisma.publicidades.findUnique({ where: { id: publicidadId } });
        if (!publicidad)
            return res.status(404).json({ error: 'Publicidad no encontrada' });
        await prisma.publicidades.update({ where: { id: publicidadId }, data: { activo: false } });
        res.json({ message: 'Publicidad desactivada' });
    }
    catch (error) {
        console.error('Error eliminando publicidad:', error);
        res.status(500).json({ error: 'Error al eliminar publicidad' });
    }
};
