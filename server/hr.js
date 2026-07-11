import { Router } from "express";
import { createEmpleado, eliminarEmpleado, updateEmpleado } from "./firebaseAdmin.js";

const router = Router();
const CARGOS_PERMITIDOS = ["Vendedora", "Dueño(a) del local"];
const ESTADOS_PERMITIDOS = ["activo", "vacaciones", "inactivo"];

function normalizarEmpleado(body = {}) {
  const { nombre, cargo, telefono = "", fechaIngreso, estado = "activo", rol = "vendedor", sueldoSimulado = 0 } = body;
  if (!nombre?.trim() || !CARGOS_PERMITIDOS.includes(cargo)) return null;

  return {
    nombre: nombre.trim(),
    cargo,
    telefono: telefono.trim(),
    fechaIngreso: fechaIngreso || new Date().toISOString().split("T")[0],
    estado: ESTADOS_PERMITIDOS.includes(estado) ? estado : "activo",
    rol,
    sueldoSimulado: Number(sueldoSimulado) || 0,
  };
}

router.post("/empleados", async (req, res) => {
  const empleado = normalizarEmpleado(req.body);
  if (!empleado) return res.status(400).json({ error: "Nombre y cargo válidos son requeridos" });

  const resultado = await createEmpleado({ ...empleado, createdAt: Date.now(), updatedAt: Date.now() });

  if (!resultado.ok) return res.status(503).json({ error: resultado.error });
  return res.status(201).json({ id: resultado.id });
});

router.put("/empleados/:id", async (req, res) => {
  const empleado = normalizarEmpleado(req.body);
  if (!empleado) return res.status(400).json({ error: "Nombre y cargo válidos son requeridos" });

  const resultado = await updateEmpleado(req.params.id, { ...empleado, updatedAt: Date.now() });

  if (!resultado.ok) return res.status(503).json({ error: resultado.error });
  return res.status(200).json({ id: req.params.id });
});

router.delete("/empleados/:id", async (req, res) => {
  const resultado = await eliminarEmpleado(req.params.id);

  if (!resultado.ok) return res.status(503).json({ error: resultado.error });
  return res.status(200).json({ id: req.params.id });
});

export default router;
