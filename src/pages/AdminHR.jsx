import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { ref, onValue, push, set, update } from "firebase/database"
import { db } from "../firebase.js"
import { useLanguage } from "../context/LanguageContext.jsx"

const ROLES = {
  administrador: { label: "Administrador", permisos: ["todo"] },
  vendedor: { label: "Vendedor", permisos: ["ver_ventas", "crear_venta", "ver_inventario"] },
  bodeguero: { label: "Bodeguero", permisos: ["ver_inventario", "ajustar_stock", "despacho"] },
  repartidor: { label: "Repartidor", permisos: ["ver_pedidos", "actualizar_estado"] },
}

const CARGOS = ["Administrador", "Vendedor", "Bodeguero", "Repartidor", "Gerente", "Contador"]

export default function AdminHR() {
  const navigate = useNavigate()
  const [empleados, setEmpleados] = useState([])
  const [asistencia, setAsistencia] = useState([])
  const [capacitaciones, setCapacitaciones] = useState([])
  const [desempen, setDesempen] = useState([])
  const [loading, setLoading] = useState(true)
  const [tabActiva, setTabActiva] = useState("empleados")

  // Form modal
  const [mostrarForm, setMostrarForm] = useState(false)
  const [editandoId, setEditandoId] = useState(null)
  const [formData, setFormData] = useState({
    nombre: "",
    cargo: "",
    email: "",
    telefono: "",
    fechaIngreso: new Date().toISOString().split("T")[0],
    sueldoSimulado: "",
    rol: "vendedor",
    estado: "activo",
  })

  useEffect(() => {
    if (localStorage.getItem("va_isAdmin") !== "1") navigate("/admin/login")
  }, [navigate])

  useEffect(() => {
    if (!db) {
      setLoading(false)
      return
    }

    let unsubs = []

    // Empleados
    const empRef = ref(db, "rrhh/empleados")
    unsubs.push(
      onValue(empRef, (snap) => {
        const data = snap.val() || {}
        const lista = Object.entries(data).map(([id, emp]) => ({ id, ...emp }))
        setEmpleados(lista)
      })
    )

    // Asistencia
    const asRef = ref(db, "rrhh/asistencia")
    unsubs.push(
      onValue(asRef, (snap) => {
        const data = snap.val() || {}
        const lista = Object.entries(data).map(([id, as]) => ({ id, ...as }))
        setAsistencia(lista)
      })
    )

    // Capacitaciones
    const capRef = ref(db, "rrhh/capacitaciones")
    unsubs.push(
      onValue(capRef, (snap) => {
        const data = snap.val() || {}
        const lista = Object.entries(data).map(([id, cap]) => ({ id, ...cap }))
        setCapacitaciones(lista)
      })
    )

    // Desempeño
    const desRef = ref(db, "rrhh/desempen")
    unsubs.push(
      onValue(desRef, (snap) => {
        const data = snap.val() || {}
        const lista = Object.entries(data).map(([id, des]) => ({ id, ...des }))
        setDesempen(lista)
        setLoading(false)
      })
    )

    return () => unsubs.forEach((u) => u())
  }, [])

  async function guardarEmpleado() {
    if (!formData.nombre || !formData.cargo) {
      alert("Nombre y cargo requeridos")
      return
    }

    try {
      const empData = {
        ...formData,
        sueldoSimulado: parseFloat(formData.sueldoSimulado) || 0,
        updatedAt: Date.now(),
      }

      if (editandoId) {
        await update(ref(db, `rrhh/empleados/${editandoId}`), empData)
      } else {
        empData.createdAt = Date.now()
        await set(push(ref(db, "rrhh/empleados")), empData)
      }

      resetForm()
    } catch (e) {
      console.error(e)
      alert("Error al guardar empleado")
    }
  }

  function resetForm() {
    setFormData({
      nombre: "",
      cargo: "",
      email: "",
      telefono: "",
      fechaIngreso: new Date().toISOString().split("T")[0],
      sueldoSimulado: "",
      rol: "vendedor",
      estado: "activo",
    })
    setEditandoId(null)
    setMostrarForm(false)
  }

  async function registrarAsistencia(empleadoId, presente) {
    try {
      const hoy = new Date().toISOString().split("T")[0]
      const key = `${empleadoId}_${hoy}`

      const asRef = ref(db, `rrhh/asistencia/${key}`)
      await set(asRef, {
        empleadoId,
        fecha: hoy,
        presente,
        hora: new Date().toLocaleTimeString("es-ES"),
        timestamp: Date.now(),
      })
    } catch (e) {
      console.error(e)
    }
  }

  function generarAlertas() {
    const alertas = []
    const hoy = new Date()

    empleados.forEach((emp) => {
      // Contrato por vencer (12 meses)
      const fechaIngreso = new Date(emp.fechaIngreso)
      const mesesTrabajado = (hoy - fechaIngreso) / (1000 * 60 * 60 * 24 * 30)
      if (mesesTrabajado > 11 && mesesTrabajado < 12.5) {
        alertas.push({
          tipo: "contrato",
          empleado: emp.nombre,
          mensaje: `Contrato de ${emp.nombre} por vencer en ${Math.round(30 - (mesesTrabajado % 1) * 30)} días`,
        })
      }

      // Exceso de horas
      const horasTrabajadas = asistencia.filter((a) => a.empleadoId === emp.id).length * 8
      if (horasTrabajadas > 160) {
        alertas.push({
          tipo: "horas",
          empleado: emp.nombre,
          mensaje: `${emp.nombre} ha trabajado ${horasTrabajadas}h/mes (máximo 160h)`,
        })
      }
    })

    return alertas
  }

  if (loading) {
    return (
      <div className="screen" style={{ justifyContent: "center", alignItems: "center" }}>
        <div style={{ textAlign: "center", color: "var(--muted)" }}>Cargando RRHH...</div>
      </div>
    )
  }

  const alertas = generarAlertas()
  const hoy = new Date().toISOString().split("T")[0]
  const asistenciaHoy = asistencia.filter((a) => a.fecha === hoy)

  return (
    <div className="screen">
      <div className="topbar">
        <button className="back" onClick={() => navigate("/admin/dashboard")} aria-label="Volver">
          ←
        </button>
        <h1 style={{ flex: 1 }}>👥 RRHH & Empleados</h1>
        <div className="topbar-actions">
          <button
            className="btn btn-ghost"
            onClick={() => {
              localStorage.removeItem("va_isAdmin")
              localStorage.removeItem("va_admin_remembered")
              navigate("/")
            }}
          >
            Logout
          </button>
        </div>
      </div>

      <div className="content">
        {/* Tabs */}
        <div style={{ display: "flex", gap: 8, marginBottom: 16, borderBottom: "1px solid var(--separator)", paddingBottom: 12, overflowX: "auto" }}>
          <button className={`btn ${tabActiva === "empleados" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTabActiva("empleados")} style={{ fontSize: 12, whiteSpace: "nowrap" }}>
            👥 Empleados ({empleados.length})
          </button>
          <button className={`btn ${tabActiva === "roles" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTabActiva("roles")} style={{ fontSize: 12, whiteSpace: "nowrap" }}>
            🎯 Roles & Permisos
          </button>
          <button className={`btn ${tabActiva === "asistencia" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTabActiva("asistencia")} style={{ fontSize: 12, whiteSpace: "nowrap" }}>
            ⏰ Asistencia ({asistenciaHoy.length})
          </button>
          <button className={`btn ${tabActiva === "desempen" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTabActiva("desempen")} style={{ fontSize: 12, whiteSpace: "nowrap" }}>
            ⭐ Desempeño
          </button>
          <button className={`btn ${tabActiva === "capacitacion" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTabActiva("capacitacion")} style={{ fontSize: 12, whiteSpace: "nowrap" }}>
            📚 Capacitación ({capacitaciones.length})
          </button>
          <button className={`btn ${tabActiva === "alertas" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTabActiva("alertas")} style={{ fontSize: 12, whiteSpace: "nowrap" }}>
            🔔 Alertas ({alertas.length})
          </button>
        </div>

        {/* TAB: EMPLEADOS */}
        {tabActiva === "empleados" && (
          <>
            <section style={{ marginBottom: 16 }}>
              <button className="btn btn-primary" onClick={() => setMostrarForm(true)}>
                ➕ Nuevo Empleado
              </button>
            </section>

            {mostrarForm && (
              <section style={{ marginBottom: 20 }}>
                <div className="stitch-card" style={{ padding: 16 }}>
                  <h3 style={{ marginBottom: 12 }}>Formulario de Empleado</h3>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 500 }}>Nombre *</label>
                      <input placeholder="Nombre completo" value={formData.nombre} onChange={(e) => setFormData({ ...formData, nombre: e.target.value })} />
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 500 }}>Cargo *</label>
                      <select value={formData.cargo} onChange={(e) => setFormData({ ...formData, cargo: e.target.value })}>
                        <option value="">Selecciona cargo</option>
                        {CARGOS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 500 }}>Email</label>
                      <input type="email" placeholder="email@ejemplo.com" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 500 }}>Teléfono</label>
                      <input placeholder="+56 9 1234 5678" value={formData.telefono} onChange={(e) => setFormData({ ...formData, telefono: e.target.value })} />
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 500 }}>Fecha de Ingreso</label>
                      <input type="date" value={formData.fechaIngreso} onChange={(e) => setFormData({ ...formData, fechaIngreso: e.target.value })} />
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 500 }}>Sueldo Simulado ($)</label>
                      <input type="number" placeholder="800000" value={formData.sueldoSimulado} onChange={(e) => setFormData({ ...formData, sueldoSimulado: e.target.value })} />
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 500 }}>Rol</label>
                      <select value={formData.rol} onChange={(e) => setFormData({ ...formData, rol: e.target.value })}>
                        {Object.entries(ROLES).map(([key, val]) => (
                          <option key={key} value={key}>
                            {val.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 500 }}>Estado</label>
                      <select value={formData.estado} onChange={(e) => setFormData({ ...formData, estado: e.target.value })}>
                        <option value="activo">✅ Activo</option>
                        <option value="vacaciones">🏖️ Vacaciones</option>
                        <option value="inactivo">❌ Inactivo</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 8 }}>
                    <button className="btn btn-primary" onClick={guardarEmpleado} style={{ flex: 1 }}>
                      Guardar
                    </button>
                    <button className="btn btn-ghost" onClick={resetForm}>
                      Cancelar
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Lista de empleados */}
            <section>
              <div className="stitch-card" style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", fontSize: 11, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid var(--separator)" }}>
                      <th style={{ padding: 8, textAlign: "left" }}>Nombre</th>
                      <th style={{ padding: 8, textAlign: "left" }}>Cargo</th>
                      <th style={{ padding: 8, textAlign: "left" }}>Rol</th>
                      <th style={{ padding: 8, textAlign: "left" }}>Email</th>
                      <th style={{ padding: 8, textAlign: "left" }}>Ingreso</th>
                      <th style={{ padding: 8, textAlign: "right" }}>Sueldo</th>
                      <th style={{ padding: 8, textAlign: "center" }}>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {empleados.map((emp) => (
                      <tr key={emp.id} style={{ borderBottom: "1px solid var(--separator)" }}>
                        <td style={{ padding: 8, fontWeight: 500 }}>{emp.nombre}</td>
                        <td style={{ padding: 8 }}>{emp.cargo}</td>
                        <td style={{ padding: 8 }}>
                          <span style={{ fontSize: 10, backgroundColor: "var(--surface)", padding: "2px 6px", borderRadius: 3 }}>{ROLES[emp.rol]?.label}</span>
                        </td>
                        <td style={{ padding: 8, fontSize: 10 }}>{emp.email}</td>
                        <td style={{ padding: 8, fontSize: 10 }}>{new Date(emp.fechaIngreso).toLocaleDateString("es-ES")}</td>
                        <td style={{ padding: 8, textAlign: "right", fontWeight: 600 }}>
                          ${emp.sueldoSimulado?.toLocaleString("es-ES")}
                        </td>
                        <td style={{ padding: 8, textAlign: "center" }}>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 600,
                              padding: "2px 6px",
                              borderRadius: 3,
                              backgroundColor: emp.estado === "activo" ? "#D4EDDA" : emp.estado === "vacaciones" ? "#D1E7F5" : "#FFE5E5",
                              color: emp.estado === "activo" ? "#155724" : emp.estado === "vacaciones" ? "#0C5AA0" : "#C00",
                            }}
                          >
                            {emp.estado === "activo" ? "✅" : emp.estado === "vacaciones" ? "🏖️" : "❌"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {/* TAB: ROLES & PERMISOS */}
        {tabActiva === "roles" && (
          <section>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: 14, marginBottom: 16, color: "var(--ink)" }}>🎯 Gestión de Roles y Permisos</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
              {Object.entries(ROLES).map(([key, role]) => (
                <div key={key} className="stitch-card" style={{ padding: 16 }}>
                  <h3 style={{ marginBottom: 12, fontSize: 14, fontWeight: 600 }}>{role.label}</h3>
                  <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.6 }}>
                    {role.permisos.includes("todo") ? (
                      <div style={{ backgroundColor: "#D4EDDA", padding: 8, borderRadius: 4, fontWeight: 600, color: "#155724" }}>✅ Acceso Total</div>
                    ) : (
                      <ul style={{ listStyle: "none", padding: 0 }}>
                        {role.permisos.map((p, i) => (
                          <li key={i} style={{ paddingBottom: 4 }}>
                            ✓ {p.replace(/_/g, " ")}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div style={{ marginTop: 12, fontSize: 11, color: "var(--muted)" }}>
                    {empleados.filter((e) => e.rol === key).length} empleados
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB: ASISTENCIA */}
        {tabActiva === "asistencia" && (
          <>
            <section style={{ marginBottom: 20 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
                <StatCard icon="👥" label="Trabajando Hoy" value={asistenciaHoy.length.toString()} />
                <StatCard icon="📊" label="Total Asistencias" value={asistencia.length.toString()} />
                <StatCard icon="📅" label="Tasa Asistencia" value={empleados.length > 0 ? `${Math.round((asistenciaHoy.length / empleados.length) * 100)}%` : "0%"} />
              </div>
            </section>

            <section style={{ marginBottom: 20 }}>
              <h3 style={{ marginBottom: 12 }}>Registrar Asistencia de Hoy ({hoy})</h3>
              <div className="stitch-card" style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid var(--separator)" }}>
                      <th style={{ padding: 8, textAlign: "left" }}>Empleado</th>
                      <th style={{ padding: 8, textAlign: "left" }}>Cargo</th>
                      <th style={{ padding: 8, textAlign: "center" }}>Presente</th>
                    </tr>
                  </thead>
                  <tbody>
                    {empleados.filter((e) => e.estado === "activo").map((emp) => {
                      const asistenciaEmpl = asistenciaHoy.find((a) => a.empleadoId === emp.id)
                      return (
                        <tr key={emp.id} style={{ borderBottom: "1px solid var(--separator)" }}>
                          <td style={{ padding: 8 }}>{emp.nombre}</td>
                          <td style={{ padding: 8 }}>{emp.cargo}</td>
                          <td style={{ padding: 8, textAlign: "center" }}>
                            {asistenciaEmpl ? (
                              <span style={{ color: "#155724", fontWeight: 600 }}>✅ {asistenciaEmpl.hora}</span>
                            ) : (
                              <button className="btn btn-ghost" onClick={() => registrarAsistencia(emp.id, true)} style={{ fontSize: 11 }}>
                                ➕ Marcar
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Historial últimos 30 días */}
            <section>
              <h3 style={{ marginBottom: 12 }}>Historial - Últimos 30 días</h3>
              <div className="stitch-card" style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", fontSize: 10, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid var(--separator)" }}>
                      <th style={{ padding: 6, textAlign: "left" }}>Empleado</th>
                      <th style={{ padding: 6, textAlign: "left" }}>Fecha</th>
                      <th style={{ padding: 6, textAlign: "left" }}>Hora</th>
                    </tr>
                  </thead>
                  <tbody>
                    {asistencia
                      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
                      .slice(0, 50)
                      .map((a) => {
                        const empleado = empleados.find((e) => e.id === a.empleadoId)
                        return (
                          <tr key={a.id} style={{ borderBottom: "1px solid var(--separator)" }}>
                            <td style={{ padding: 6 }}>{empleado?.nombre || "N/A"}</td>
                            <td style={{ padding: 6 }}>{a.fecha}</td>
                            <td style={{ padding: 6 }}>{a.hora}</td>
                          </tr>
                        )
                      })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {/* TAB: DESEMPEÑO */}
        {tabActiva === "desempen" && (
          <section>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: 14, marginBottom: 16, color: "var(--ink)" }}>⭐ Evaluación de Desempeño</h2>
            <div className="stitch-card" style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid var(--separator)" }}>
                    <th style={{ padding: 8, textAlign: "left" }}>Empleado</th>
                    <th style={{ padding: 8, textAlign: "left" }}>Cargo</th>
                    <th style={{ padding: 8, textAlign: "right" }}>Ventas (mes)</th>
                    <th style={{ padding: 8, textAlign: "right" }}>Rapidez Despacho</th>
                    <th style={{ padding: 8, textAlign: "center" }}>Asistencia</th>
                    <th style={{ padding: 8, textAlign: "center" }}>Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {empleados.map((emp) => {
                    const asistenciaEmpl = asistencia.filter((a) => a.empleadoId === emp.id).length
                    const trazaDesemp = desempen.find((d) => d.empleadoId === emp.id) || {}
                    const ventasMes = trazaDesemp.ventasMes || 0
                    const rapidez = trazaDesemp.rapidezDespacho || 0
                    const asistenciaPct = empleados.length > 0 ? Math.round((asistenciaEmpl / (empleados.length * 30)) * 100) : 0

                    return (
                      <tr key={emp.id} style={{ borderBottom: "1px solid var(--separator)" }}>
                        <td style={{ padding: 8 }}>{emp.nombre}</td>
                        <td style={{ padding: 8 }}>{emp.cargo}</td>
                        <td style={{ padding: 8, textAlign: "right" }}>${ventasMes?.toLocaleString("es-ES")}</td>
                        <td style={{ padding: 8, textAlign: "right" }}>{rapidez || "-"}</td>
                        <td style={{ padding: 8, textAlign: "center" }}>
                          <span style={{ fontSize: 11, backgroundColor: asistenciaPct > 90 ? "#D4EDDA" : asistenciaPct > 70 ? "#D1E7F5" : "#FFE5E5", padding: "2px 6px", borderRadius: 3 }}>
                            {asistenciaPct}%
                          </span>
                        </td>
                        <td style={{ padding: 8, textAlign: "center", fontSize: 12 }}>⭐ {((ventasMes > 0 ? 5 : 0) + (asistenciaPct > 90 ? 5 : 0)) / 2}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB: CAPACITACIÓN */}
        {tabActiva === "capacitacion" && (
          <>
            <section style={{ marginBottom: 16 }}>
              <button className="btn btn-primary" onClick={() => alert("Formulario de capacitación - Próximamente")}>
                ➕ Registrar Capacitación
              </button>
            </section>

            <section>
              <h3 style={{ marginBottom: 12 }}>Capacitaciones Registradas</h3>
              <div className="stitch-card" style={{ overflowX: "auto" }}>
                {capacitaciones.length === 0 ? (
                  <div style={{ padding: 16, textAlign: "center", color: "var(--muted)" }}>Sin capacitaciones registradas</div>
                ) : (
                  <table style={{ width: "100%", fontSize: 11, borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid var(--separator)" }}>
                        <th style={{ padding: 8, textAlign: "left" }}>Empleado</th>
                        <th style={{ padding: 8, textAlign: "left" }}>Curso</th>
                        <th style={{ padding: 8, textAlign: "left" }}>Tipo</th>
                        <th style={{ padding: 8, textAlign: "left" }}>Fecha</th>
                        <th style={{ padding: 8, textAlign: "left" }}>Habilidades</th>
                      </tr>
                    </thead>
                    <tbody>
                      {capacitaciones.map((cap) => (
                        <tr key={cap.id} style={{ borderBottom: "1px solid var(--separator)" }}>
                          <td style={{ padding: 8 }}>{cap.empleado}</td>
                          <td style={{ padding: 8 }}>{cap.curso}</td>
                          <td style={{ padding: 8 }}>
                            <span style={{ fontSize: 9, backgroundColor: "var(--surface)", padding: "2px 4px", borderRadius: 2 }}>
                              {cap.tipo === "interno" ? "Interno" : "Externo"}
                            </span>
                          </td>
                          <td style={{ padding: 8, fontSize: 9 }}>{new Date(cap.fecha).toLocaleDateString("es-ES")}</td>
                          <td style={{ padding: 8 }}>{cap.habilidades?.join(", ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </>
        )}

        {/* TAB: ALERTAS */}
        {tabActiva === "alertas" && (
          <section>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: 14, marginBottom: 16, color: "var(--ink)" }}>🔔 Alertas Internas</h2>

            {alertas.length === 0 ? (
              <div className="empty-state">
                <div className="glyph">✅</div>
                <p>Sin alertas activas</p>
              </div>
            ) : (
              <div style={{ display: "grid", gap: 12 }}>
                {alertas.map((alerta, i) => (
                  <div
                    key={i}
                    className="stitch-card"
                    style={{
                      padding: 16,
                      borderLeft: alerta.tipo === "contrato" ? "4px solid #FF9800" : "4px solid #F44336",
                      backgroundColor: alerta.tipo === "contrato" ? "#FFF3E0" : "#FFEBEE",
                    }}
                  >
                    <div style={{ fontWeight: 600, marginBottom: 4, color: alerta.tipo === "contrato" ? "#E65100" : "#B71C1C" }}>
                      {alerta.tipo === "contrato" ? "📋 Contrato por Vencer" : "⚠️ Exceso de Horas"}
                    </div>
                    <div style={{ fontSize: 12, color: alerta.tipo === "contrato" ? "#E65100" : "#B71C1C" }}>{alerta.mensaje}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Resumen */}
            <section style={{ marginTop: 24 }}>
              <h3 style={{ marginBottom: 12 }}>Resumen General</h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
                <StatCard icon="👥" label="Empleados Activos" value={empleados.filter((e) => e.estado === "activo").length.toString()} />
                <StatCard icon="🏖️" label="En Vacaciones" value={empleados.filter((e) => e.estado === "vacaciones").length.toString()} />
                <StatCard icon="⏰" label="Registros Hoy" value={asistenciaHoy.length.toString()} />
                <StatCard icon="🔴" label="Alertas" value={alertas.length.toString()} desc="Requieren atención" />
              </div>
            </section>
          </section>
        )}
      </div>
    </div>
  )
}

function StatCard({ icon, label, value, desc }) {
  return (
    <div className="stitch-card" style={{ padding: 12, backgroundColor: "var(--surface)", textAlign: "center" }}>
      <div style={{ fontSize: 20, marginBottom: 4 }}>{icon}</div>
      <div style={{ fontSize: 10, color: "var(--muted)", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{value}</div>
      {desc && <div style={{ fontSize: 9, color: "var(--muted)", marginTop: 2 }}>{desc}</div>}
    </div>
  )
}
