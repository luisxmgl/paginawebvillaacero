import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { ref, onValue } from "firebase/database"
import { db } from "../firebase.js"
import { formatPrice } from "../utils.js"
import { useLanguage } from "../context/LanguageContext.jsx"

export default function AdminStatistics() {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const [pedidos, setPedidos] = useState([])
  const [carrosAbandonados, setCarrosAbandonados] = useState([])
  const [periodo, setPeriodo] = useState("mes") // mes, año, dia, semana
  const [filtroEstado, setFiltroEstado] = useState("todos") // todos, completados, pendientes, cancelados
  const [loading, setLoading] = useState(true)
  const [tabActiva, setTabActiva] = useState("estadisticas") // estadisticas, historial

  useEffect(() => {
    if (localStorage.getItem("va_isAdmin") !== "1") navigate("/admin/login")
  }, [navigate])

  useEffect(() => {
    if (!db) {
      setLoading(false)
      return
    }

    let unsubPedidos = null
    let unsubCarros = null

    const pedidosRef = ref(db, "pedidos")
    unsubPedidos = onValue(pedidosRef, (snap) => {
      const data = snap.val() || {}
      const lista = Object.entries(data).map(([id, p]) => ({ id, ...p }))
      setPedidos(lista)
    })

    const carrosRef = ref(db, "abandoned_carts")
    unsubCarros = onValue(carrosRef, (snap) => {
      const data = snap.val() || {}
      const lista = Object.entries(data).map(([id, c]) => ({ id, ...c }))
      setCarrosAbandonados(lista)
      setLoading(false)
    })

    return () => {
      if (unsubPedidos) unsubPedidos()
      if (unsubCarros) unsubCarros()
    }
  }, [])

  // Generar estadísticas por período
  function generarEstadisticas() {
    const ahora = Date.now()
    const hoy = new Date()
    hoy.setHours(0, 0, 0, 0)

    let estadisticas = {}
    let labelFormat = "día"

    if (periodo === "dia") {
      // Cada hora del día
      for (let h = 0; h < 24; h++) {
        const key = `${h}:00 - ${h}:59`
        estadisticas[key] = { ventas: 0, cantidad: 0, ingresos: 0, perdidas: 0 }
      }

      pedidos.forEach((p) => {
        const fecha = p.fecha || 0
        const hora = new Date(fecha).getHours()
        const key = `${hora}:00 - ${hora}:59`
        if (estadisticas[key]) {
          const total = (p.total || 0) + (p.extraCharge || 0)
          estadisticas[key].ventas++
          estadisticas[key].cantidad += (p.items || []).reduce((s, i) => s + i.cantidad, 0)
          if (p.estado === 4) estadisticas[key].ingresos += total
          else estadisticas[key].perdidas += total
        }
      })
    } else if (periodo === "semana") {
      // Cada día de la semana
      const dias = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
      dias.forEach((d) => {
        estadisticas[d] = { ventas: 0, cantidad: 0, ingresos: 0, perdidas: 0 }
      })

      pedidos.forEach((p) => {
        const fecha = new Date(p.fecha || 0)
        const diaNum = fecha.getDay()
        const dia = dias[diaNum === 0 ? 6 : diaNum - 1]
        if (estadisticas[dia]) {
          const total = (p.total || 0) + (p.extraCharge || 0)
          estadisticas[dia].ventas++
          estadisticas[dia].cantidad += (p.items || []).reduce((s, i) => s + i.cantidad, 0)
          if (p.estado === 4) estadisticas[dia].ingresos += total
          else estadisticas[dia].perdidas += total
        }
      })
    } else if (periodo === "mes") {
      // Cada día del mes
      for (let d = 1; d <= 31; d++) {
        estadisticas[d] = { ventas: 0, cantidad: 0, ingresos: 0, perdidas: 0 }
      }

      pedidos.forEach((p) => {
        const fecha = new Date(p.fecha || 0)
        const dia = fecha.getDate()
        if (estadisticas[dia]) {
          const total = (p.total || 0) + (p.extraCharge || 0)
          estadisticas[dia].ventas++
          estadisticas[dia].cantidad += (p.items || []).reduce((s, i) => s + i.cantidad, 0)
          if (p.estado === 4) estadisticas[dia].ingresos += total
          else estadisticas[dia].perdidas += total
        }
      })
    } else if (periodo === "año") {
      // Cada mes del año
      const meses = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
      meses.forEach((m) => {
        estadisticas[m] = { ventas: 0, cantidad: 0, ingresos: 0, perdidas: 0 }
      })

      pedidos.forEach((p) => {
        const fecha = new Date(p.fecha || 0)
        const mes = meses[fecha.getMonth()]
        if (estadisticas[mes]) {
          const total = (p.total || 0) + (p.extraCharge || 0)
          estadisticas[mes].ventas++
          estadisticas[mes].cantidad += (p.items || []).reduce((s, i) => s + i.cantidad, 0)
          if (p.estado === 4) estadisticas[mes].ingresos += total
          else estadisticas[mes].perdidas += total
        }
      })
    }

    return estadisticas
  }

  // Filtrar pedidos según estado
  function pedidosFiltrados() {
    return pedidos.filter((p) => {
      if (filtroEstado === "completados") return p.estado === 4
      if (filtroEstado === "pendientes") return p.estado <= 2
      if (filtroEstado === "cancelados") return p.estado === 0 // Asumimos 0 = cancelado
      return true
    })
  }

  if (loading) {
    return (
      <div className="screen" style={{ justifyContent: "center", alignItems: "center" }}>
        <div style={{ textAlign: "center", color: "var(--muted)" }}>Cargando datos...</div>
      </div>
    )
  }

  const stats = generarEstadisticas()
  const filtrados = pedidosFiltrados()
  const totalVentas = filtrados.length
  const totalIngresos = filtrados.reduce((s, p) => s + ((p.total || 0) + (p.extraCharge || 0)), 0)
  const totalAbandoned = carrosAbandonados.length
  const montoAbandoned = carrosAbandonados.reduce((s, c) => s + (c.total || 0), 0)

  return (
    <div className="screen">
      <div className="topbar">
        <button className="back" onClick={() => navigate("/admin/dashboard")} aria-label="Volver">
          ←
        </button>
        <h1 style={{ flex: 1 }}>📊 Estadísticas de Ventas</h1>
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
        <div style={{ display: "flex", gap: 8, marginBottom: 16, borderBottom: "1px solid var(--separator)", paddingBottom: 12 }}>
          <button
            className={`btn ${tabActiva === "estadisticas" ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setTabActiva("estadisticas")}
            style={{ fontSize: 12 }}
          >
            📈 Estadísticas
          </button>
          <button
            className={`btn ${tabActiva === "historial" ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setTabActiva("historial")}
            style={{ fontSize: 12 }}
          >
            📋 Historial
          </button>
        </div>

        {/* TAB: ESTADÍSTICAS */}
        {tabActiva === "estadisticas" && (
          <>
            {/* Filtros */}
            <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
              <select
                value={periodo}
                onChange={(e) => setPeriodo(e.target.value)}
                style={{ padding: "8px 12px", borderRadius: 4, border: "1px solid var(--separator)" }}
              >
                <option value="dia">📅 Por Hora (Hoy)</option>
                <option value="semana">📅 Por Día (Semana)</option>
                <option value="mes">📅 Por Día (Mes)</option>
                <option value="año">📅 Por Mes (Año)</option>
              </select>

              <select
                value={filtroEstado}
                onChange={(e) => setFiltroEstado(e.target.value)}
                style={{ padding: "8px 12px", borderRadius: 4, border: "1px solid var(--separator)" }}
              >
                <option value="todos">Todos los Estados</option>
                <option value="completados">✅ Completados</option>
                <option value="pendientes">⏳ Pendientes</option>
              </select>
            </div>

            {/* KPIs Resumen */}
            <section style={{ marginBottom: 24 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
                <StatCard icon="💵" label="Total Ingresos" value={formatPrice(totalIngresos)} desc={`${totalVentas} ventas`} />
                <StatCard icon="🛒" label="Abandonadas" value={totalAbandoned.toString()} desc={formatPrice(montoAbandoned)} />
                <StatCard icon="📊" label="Tasa Conversión" value={`${totalVentas + totalAbandoned > 0 ? Math.round((totalVentas / (totalVentas + totalAbandoned)) * 100) : 0}%`} desc="Completadas / Intentos" />
              </div>
            </section>

            {/* Gráfico de barras ASCII */}
            <section style={{ marginBottom: 24 }}>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: 14, marginBottom: 12, color: "var(--ink)" }}>
                📉 Ventas por {periodo === "dia" ? "Hora" : periodo === "semana" ? "Día" : periodo === "mes" ? "Día" : "Mes"}
              </h2>
              <div className="stitch-card">
                {Object.entries(stats)
                  .filter(([_, s]) => s.ventas > 0)
                  .map(([periodo, s]) => {
                    const maxVentas = Math.max(...Object.values(stats).map((x) => x.ventas || 0))
                    const barWidth = maxVentas > 0 ? (s.ventas / maxVentas) * 100 : 0
                    return (
                      <div key={periodo} style={{ marginBottom: 12 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                          <span style={{ fontWeight: 500, fontSize: 12 }}>{periodo}</span>
                          <span style={{ fontSize: 12, color: "var(--muted)" }}>
                            {s.ventas} ventas | {s.cantidad} productos | {formatPrice(s.ingresos)}
                          </span>
                        </div>
                        <div style={{ width: "100%", height: 24, backgroundColor: "var(--surface)", borderRadius: 4, overflow: "hidden" }}>
                          <div
                            style={{
                              width: `${barWidth}%`,
                              height: "100%",
                              backgroundColor: "var(--thread)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "flex-end",
                              paddingRight: 8,
                              color: "white",
                              fontSize: 11,
                              fontWeight: 600,
                            }}
                          >
                            {barWidth > 20 && `${s.ventas}`}
                          </div>
                        </div>
                      </div>
                    )
                  })}
              </div>
            </section>

            {/* Top Productos */}
            {(() => {
              const productoMap = {}
              filtrados.forEach((p) => {
                ;(p.items || []).forEach((item) => {
                  productoMap[item.nombre] = (productoMap[item.nombre] || 0) + item.cantidad
                })
              })
              const topProductos = Object.entries(productoMap)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)

              return topProductos.length > 0 ? (
                <section>
                  <h2 style={{ fontFamily: "var(--font-display)", fontSize: 14, marginBottom: 12, color: "var(--ink)" }}>
                    🏆 Productos Más Vendidos
                  </h2>
                  <div className="stitch-card">
                    {topProductos.map((item, i) => (
                      <div
                        key={i}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          paddingBottom: 12,
                          borderBottom: i !== topProductos.length - 1 ? "1px solid var(--separator)" : "none",
                        }}
                      >
                        <span>#{i + 1} {item[0]}</span>
                        <span style={{ fontWeight: 600 }}>{item[1]} unidades</span>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null
            })()}
          </>
        )}

        {/* TAB: HISTORIAL */}
        {tabActiva === "historial" && (
          <section>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: 14, marginBottom: 12, color: "var(--ink)" }}>
              📋 Historial Detallado de Ventas
            </h2>
            <div className="stitch-card" style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid var(--separator)" }}>
                    <th style={{ padding: 8, textAlign: "left" }}>ID Venta</th>
                    <th style={{ padding: 8, textAlign: "left" }}>Cliente</th>
                    <th style={{ padding: 8, textAlign: "left" }}>Fecha & Hora</th>
                    <th style={{ padding: 8, textAlign: "right" }}>Total</th>
                    <th style={{ padding: 8, textAlign: "left" }}>Productos</th>
                    <th style={{ padding: 8, textAlign: "center" }}>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados
                    .sort((a, b) => (b.fecha || 0) - (a.fecha || 0))
                    .slice(0, 50)
                    .map((p) => {
                      const fecha = new Date(p.fecha || 0)
                      const fechaFormato = fecha.toLocaleDateString("es-ES")
                      const horaFormato = fecha.toLocaleTimeString("es-ES")
                      return (
                        <tr key={p.id} style={{ borderBottom: "1px solid var(--separator)" }}>
                          <td style={{ padding: 8, fontWeight: 600 }}>#{p.codigoRetiro}</td>
                          <td style={{ padding: 8, fontSize: 11 }}>{p.email || "Anónimo"}</td>
                          <td style={{ padding: 8, fontSize: 11 }}>
                            {fechaFormato} <br /> {horaFormato}
                          </td>
                          <td style={{ padding: 8, textAlign: "right", fontWeight: 600 }}>
                            {formatPrice((p.total || 0) + (p.extraCharge || 0))}
                          </td>
                          <td style={{ padding: 8, fontSize: 10 }}>
                            {(p.items || [])
                              .slice(0, 2)
                              .map((i) => `${i.nombre} (${i.cantidad})`)
                              .join(", ")}
                            {p.items && p.items.length > 2 && "..."}
                          </td>
                          <td style={{ padding: 8, textAlign: "center" }}>
                            <span
                              style={{
                                display: "inline-block",
                                padding: "2px 6px",
                                borderRadius: 3,
                                fontSize: 10,
                                fontWeight: 600,
                                backgroundColor:
                                  p.estado === 4
                                    ? "#D4EDDA"
                                    : p.estado <= 2
                                      ? "#FFF3CD"
                                      : "#F8D7DA",
                                color: p.estado === 4 ? "#155724" : p.estado <= 2 ? "#856404" : "#721C24",
                              }}
                            >
                              {p.estado === 4 ? "✅ Hecho" : p.estado <= 2 ? "⏳ Pendiente" : "🔄 Proceso"}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {totalVentas === 0 && tabActiva === "estadisticas" && (
          <div className="empty-state">
            <div className="glyph">📊</div>
            <p>Sin ventas en este período.</p>
          </div>
        )}
      </div>
    </div>
  )
}

function StatCard({ icon, label, value, desc }) {
  return (
    <div className="stitch-card" style={{ padding: 16, backgroundColor: "var(--surface)", textAlign: "center" }}>
      <div style={{ fontSize: 24, marginBottom: 8 }}>{icon}</div>
      <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", fontFamily: "var(--font-display)" }}>
        {value}
      </div>
      <div style={{ fontSize: 10, color: "var(--muted)", marginTop: 4 }}>{desc}</div>
    </div>
  )
}
