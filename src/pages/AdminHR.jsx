import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { onValue, push, ref, remove, set, update } from "firebase/database"
import { db } from "../firebase.js"

const CARGOS = ["Vendedora", "Dueño(a) del local"]

const nuevoFormulario = () => ({
  nombre: "",
  cargo: "",
  telefono: "",
  fechaIngreso: new Date().toISOString().split("T")[0],
  sueldoSimulado: "",
  rol: "vendedor",
  estado: "activo",
})

export default function AdminHR() {
  const navigate = useNavigate()
  const [empleados, setEmpleados] = useState([])
  const [loading, setLoading] = useState(true)
  const [mostrarForm, setMostrarForm] = useState(false)
  const [editandoId, setEditandoId] = useState(null)
  const [formData, setFormData] = useState(nuevoFormulario)
  const [errorGuardado, setErrorGuardado] = useState("")

  useEffect(() => {
    if (localStorage.getItem("va_isAdmin") !== "1") navigate("/admin/login")
  }, [navigate])

  useEffect(() => {
    if (!db) {
      setLoading(false)
      return undefined
    }

    return onValue(ref(db, "rrhh/empleados"), (snap) => {
      const data = snap.val() || {}
      setEmpleados(Object.entries(data).map(([id, empleado]) => ({ id, ...empleado })))
      setLoading(false)
    })
  }, [])

  const resetForm = () => {
    setFormData(nuevoFormulario())
    setEditandoId(null)
    setMostrarForm(false)
  }

  const guardarEmpleado = async () => {
    if (!formData.nombre || !formData.cargo) {
      alert("Nombre y cargo requeridos")
      return
    }

    const empleado = { ...formData, sueldoSimulado: Number(formData.sueldoSimulado) || 0, updatedAt: Date.now() }
    setErrorGuardado("")
    try {
      if (editandoId) {
        try {
          await update(ref(db, `rrhh/empleados/${editandoId}`), empleado)
        } catch (clientError) {
          const respuesta = await fetch(`/api/rrhh/empleados/${editandoId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(empleado),
          })
          if (!respuesta.ok) throw clientError
        }
      } else {
        try {
          await set(push(ref(db, "rrhh/empleados")), { ...empleado, createdAt: Date.now() })
        } catch (clientError) {
          const respuesta = await fetch("/api/rrhh/empleados", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(empleado),
          })
          if (!respuesta.ok) throw clientError
        }
      }
      resetForm()
    } catch (error) {
      console.error(error)
      setErrorGuardado("No se pudo guardar. Verifica que el servidor esté iniciado y que Firebase tenga permisos para RR.HH.")
    }
  }

  const editarEmpleado = (empleado) => {
    setFormData({
      nombre: empleado.nombre || "",
      cargo: empleado.cargo || "",
      telefono: empleado.telefono || "",
      fechaIngreso: empleado.fechaIngreso || new Date().toISOString().split("T")[0],
      sueldoSimulado: empleado.sueldoSimulado ?? "",
      rol: empleado.rol || "vendedor",
      estado: empleado.estado || "activo",
    })
    setEditandoId(empleado.id)
    setErrorGuardado("")
    setMostrarForm(true)
  }

  const eliminarEmpleado = async (empleado) => {
    if (!window.confirm(`¿Eliminar a ${empleado.nombre}? Esta acción no se puede deshacer.`)) return

    setErrorGuardado("")
    try {
      try {
        await remove(ref(db, `rrhh/empleados/${empleado.id}`))
      } catch (clientError) {
        const respuesta = await fetch(`/api/rrhh/empleados/${empleado.id}`, { method: "DELETE" })
        if (!respuesta.ok) throw clientError
      }
      if (editandoId === empleado.id) resetForm()
    } catch (error) {
      console.error(error)
      setErrorGuardado("No se pudo eliminar. Verifica que el servidor esté iniciado y que Firebase tenga permisos para RR.HH.")
    }
  }

  if (loading) return <div className="screen dashboard-loading">Cargando empleados...</div>

  return (
    <div className="screen">
      <header className="topbar">
        <button className="back" onClick={() => navigate("/admin/dashboard")} aria-label="Volver">←</button>
        <h1>Empleados</h1>
        <button className="btn-logout" onClick={() => { localStorage.removeItem("va_isAdmin"); localStorage.removeItem("va_admin_remembered"); navigate("/") }}>Salir</button>
      </header>

      <main className="content">
        <section style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, marginBottom: 20 }}>
          <div>
            <p className="dashboard-eyebrow">Equipo</p>
            <h2 style={{ margin: 0, color: "var(--ink-dark)", fontSize: 22 }}>Gestiona a tus empleados</h2>
          </div>
          <button className="btn btn-primary" style={{ width: "auto", padding: "11px 16px", fontSize: 14 }} onClick={() => setMostrarForm(true)}>Nuevo empleado</button>
        </section>

        {mostrarForm && (
          <section className="stitch-card" style={{ marginBottom: 20 }}>
            <h3 style={{ marginTop: 0 }}>{editandoId ? "Editar empleado" : "Datos del empleado"}</h3>
            {errorGuardado && <p className="form-error" role="alert">{errorGuardado}</p>}
            <div className="hr-form-grid">
              <Field label="Nombre *"><input placeholder="Nombre completo" value={formData.nombre} onChange={(e) => setFormData({ ...formData, nombre: e.target.value })} /></Field>
              <Field label="Cargo *"><select value={formData.cargo} onChange={(e) => setFormData({ ...formData, cargo: e.target.value })}><option value="">Selecciona cargo</option>{CARGOS.map((cargo) => <option key={cargo} value={cargo}>{cargo}</option>)}</select></Field>
              <Field label="Teléfono"><input placeholder="+56 9 1234 5678" value={formData.telefono} onChange={(e) => setFormData({ ...formData, telefono: e.target.value })} /></Field>
              <Field label="Fecha de ingreso"><input type="date" value={formData.fechaIngreso} onChange={(e) => setFormData({ ...formData, fechaIngreso: e.target.value })} /></Field>
              <Field label="Estado"><select value={formData.estado} onChange={(e) => setFormData({ ...formData, estado: e.target.value })}><option value="activo">Activo</option><option value="vacaciones">Vacaciones</option><option value="inactivo">Inactivo</option></select></Field>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 18 }}>
              <button className="btn btn-primary" style={{ width: "auto", padding: "11px 16px", fontSize: 14 }} onClick={guardarEmpleado}>Guardar</button>
              <button className="btn btn-ghost" style={{ width: "auto", padding: "11px 16px", fontSize: 14 }} onClick={resetForm}>Cancelar</button>
            </div>
          </section>
        )}

        {empleados.length === 0 ? (
          <div className="empty-state"><div className="glyph">—</div><p>Aún no hay empleados registrados.</p></div>
        ) : (
          <section className="stitch-card" style={{ overflowX: "auto" }}>
            <table className="hr-table">
              <thead><tr><th>Nombre</th><th>Cargo</th><th>Teléfono</th><th>Ingreso</th><th>Estado</th><th></th></tr></thead>
              <tbody>{empleados.map((empleado) => (
                <tr key={empleado.id}>
                  <td><strong>{empleado.nombre}</strong></td><td>{empleado.cargo}</td><td>{empleado.telefono || "—"}</td>
                  <td>{empleado.fechaIngreso ? new Date(`${empleado.fechaIngreso}T12:00:00`).toLocaleDateString("es-CL") : "—"}</td>
                  <td><span className={`hr-status is-${empleado.estado || "activo"}`}>{empleado.estado || "activo"}</span></td>
                  <td style={{ display: "flex", gap: 6 }}>
                    <button className="btn btn-ghost" style={{ width: "auto", padding: "6px 12px", fontSize: 13 }} onClick={() => editarEmpleado(empleado)}>Editar</button>
                    <button className="btn btn-ghost" style={{ width: "auto", padding: "6px 12px", fontSize: 13, color: "var(--danger, #c0392b)" }} onClick={() => eliminarEmpleado(empleado)}>Eliminar</button>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </section>
        )}
      </main>
    </div>
  )
}

function Field({ label, children }) {
  return <label className="hr-field"><span>{label}</span>{children}</label>
}
