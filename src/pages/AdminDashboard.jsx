import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { ref, onValue } from "firebase/database"
import { db } from "../firebase.js"
import { formatPrice } from "../utils.js"
import { useLanguage } from "../context/LanguageContext.jsx"

export default function AdminDashboard() {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const [stats, setStats] = useState({
    ventasHoy: 0,
    ventasSemana: 0,
    ventasMes: 0,
    ventasAyerYantes: 0,
    totalPedidos: 0,
    totalPedidosSemana: 0,
    totalPedidosMes: 0,
    carritosTotalesAbandonados: 0,
    montoTotalAbandonado: 0,
    productosAbandonados: {},
    tasaAbandonoCarrito: 0,
    crecimientoSemanal: 0,
    ventasPromedioDia: 0,
    productoTendencia: null,
    ventasProxSemana: 0,
    clientesEnRiesgo: 0,
    clientesRecurrentes: 0,
    clientesNuevos: 0,
    clientesTotal: 0,
    ticketPromedio: 0,
    productosMasVendidos: [],
    metodosPago: {},
    pedidosCompletados: 0,
    pedidosPendientes: 0,
    tasaConversion: 0,
  })
  const [pedidos, setPedidos] = useState([])
  const [carrosAbandonados, setCarrosAbandonados] = useState([])
  const [loading, setLoading] = useState(true)
  const [tabActiva, setTabActiva] = useState("ventas")

  useEffect(() => {
    if (localStorage.getItem("va_isAdmin") !== "1") navigate("/admin/login")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
      calcularEstadisticas(lista, carrosAbandonados)
    })

    const carrosRef = ref(db, "abandoned_carts")
    unsubCarros = onValue(carrosRef, (snap) => {
      const data = snap.val() || {}
      const lista = Object.entries(data).map(([id, c]) => ({ id, ...c }))
      setCarrosAbandonados(lista)
      calcularEstadisticas(pedidos, lista)
      setLoading(false)
    })

    return () => {
      if (unsubPedidos) unsubPedidos()
      if (unsubCarros) unsubCarros()
    }
  }, [])

  function calcularEstadisticas(listaPedidos, listaCarros) {
    const ahora = Date.now()
    const hace1Dia = ahora - 24 * 60 * 60 * 1000
    const hace2Dias = ahora - 2 * 24 * 60 * 60 * 1000
    const hace7Dias = ahora - 7 * 24 * 60 * 60 * 1000
    const hace14Dias = ahora - 14 * 24 * 60 * 60 * 1000
    const hace30Dias = ahora - 30 * 24 * 60 * 60 * 1000

    let ventasHoy = 0, ventasSemana = 0, ventasMes = 0, ventasAyerYantes = 0
    let ventasSemanaAnterior = 0
    let pedidosHoy = 0, pedidosSemana = 0, pedidosMes = 0
    let productoMap = {}, metodoMap = {}, clienteMap = {}
    let sumaTotal = 0, pedidosCompletados = 0, pedidosPendientes = 0

    listaPedidos.forEach((p) => {
      const total = (p.total || 0) + (p.extraCharge || 0)
      const fecha = p.fecha || 0
      const estado = p.estado || 1
      const email = p.email || "anonymous"

      if (estado === 4) pedidosCompletados++
      if (estado <= 2) pedidosPendientes++

      if (fecha > hace1Dia) {
        ventasHoy += total
        pedidosHoy++
      } else if (fecha > hace2Dias) {
        ventasAyerYantes += total
      }

      if (fecha > hace7Dias) {
        ventasSemana += total
        pedidosSemana++
      } else if (fecha > hace14Dias) {
        ventasSemanaAnterior += total
      }

      if (fecha > hace30Dias) {
        ventasMes += total
        pedidosMes++
      }

      sumaTotal += total

      (p.items || []).forEach((item) => {
        productoMap[item.nombre] = (productoMap[item.nombre] || 0) + item.cantidad
      })

      if (p.metodoPago) metodoMap[p.metodoPago] = (metodoMap[p.metodoPago] || 0) + 1

      clienteMap[email] = (clienteMap[email] || 0) + 1
    })

    let carritosTotales = listaCarros.length
    let montoTotalAbandonado = 0
    let productosAbandonadosMap = {}

    listaCarros.forEach((c) => {
      montoTotalAbandonado += c.total || 0
      ;(c.items || []).forEach((item) => {
        productosAbandonadosMap[item.nombre] = (productosAbandonadosMap[item.nombre] || 0) + item.cantidad
      })
    })

    const tasaAbandonoCarrito = pedidosHoy + carritosTotales > 0 ? Math.round((carritosTotales / (pedidosHoy + carritosTotales)) * 100) : 0

    const crecimientoSemanal = ventasSemanaAnterior > 0 ? Math.round(((ventasSemana - ventasSemanaAnterior) / ventasSemanaAnterior) * 100) : 0

    const ventasPromedioDia = pedidosMes > 0 ? Math.round(ventasMes / 30) : 0
    const ventasProxSemana = ventasPromedioDia * 7

    const productosMasVendidos = Object.entries(productoMap).sort((a, b) => b[1] - a[1]).slice(0, 5)
    const productoTendencia = productosMasVendidos.length > 0 ? productosMasVendidos[0][0] : null

    const clientesRecurrentes = Object.values(clienteMap).filter((count) => count > 1).length
    const clientesNuevos = Object.values(clienteMap).filter((count) => count === 1).length
    const clientesEnRiesgo = Object.entries(clienteMap).filter(([email, _]) => {
      const ultimaCompra = listaPedidos.filter((p) => p.email === email).map((p) => p.fecha || 0).sort((a, b) => b - a)[0]
      return ultimaCompra && ahora - ultimaCompra > 30 * 24 * 60 * 60 * 1000
    }).length

    const ticketPromedio = listaPedidos.length > 0 ? sumaTotal / listaPedidos.length : 0
    const tasaConversion = listaPedidos.length > 0 ? Math.round((pedidosCompletados / listaPedidos.length) * 100) : 0

    setStats({
      ventasHoy,
      ventasSemana,
      ventasMes,
      ventasAyerYantes,
      totalPedidos: pedidosHoy,
      totalPedidosSemana: pedidosSemana,
      totalPedidosMes: pedidosMes,
      carritosTotalesAbandonados: carritosTotales,
      montoTotalAbandonado,
      productosAbandonados: productosAbandonadosMap,
      tasaAbandonoCarrito,
      crecimientoSemanal,
      ventasPromedioDia,
      productoTendencia,
      ventasProxSemana,
      clientesEnRiesgo,
      clientesRecurrentes,
      clientesNuevos,
      clientesTotal: Object.keys(clienteMap).length,
      ticketPromedio,
      productosMasVendidos,
      metodosPago: metodoMap,
      pedidosCompletados,
      pedidosPendientes,
      tasaConversion,
    })
  }

  if (loading) {
    return (
      <div className="screen" style={{ justifyContent: "center", alignItems: "center" }}>
        <div style={{ textAlign: "center", color: "var(--muted)" }}>Cargando datos...</div>
      </div>
    )
  }

  return (
    <div className="screen">
      <div className="topbar">
        <button className="back" onClick={() => navigate("/colegios")} aria-label="Volver">
          ←
        </button>
        <h1 style={{ flex: 1 }}>📊 Dashboard de Ventas</h1>
        <div className="topbar-actions">
          <button className="btn btn-ghost" onClick={() => navigate("/admin/pedidos")}>
            Pedidos
          </button>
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
        {/* Accesos rápidos */}
        <section style={{ marginBottom: 20 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
            <button
              onClick={() => navigate("/admin/estadisticas")}
              style={{
                padding: 16,
                backgroundColor: "var(--surface)",
                border: "1px solid var(--separator)",
                borderRadius: 8,
                cursor: "pointer",
                textAlign: "center",
                fontSize: 12,
              }}
              onMouseOver={(e) => (e.currentTarget.style.backgroundColor = "var(--thread)")}
              onMouseOut={(e) => (e.currentTarget.style.backgroundColor = "var(--surface)")}
            >
              📈 Estadísticas
            </button>
            <button
              onClick={() => navigate("/admin/inventario")}
              style={{
                padding: 16,
                backgroundColor: "var(--surface)",
                border: "1px solid var(--separator)",
                borderRadius: 8,
                cursor: "pointer",
                textAlign: "center",
                fontSize: 12,
              }}
              onMouseOver={(e) => (e.currentTarget.style.backgroundColor = "var(--thread)")}
              onMouseOut={(e) => (e.currentTarget.style.backgroundColor = "var(--surface)")}
            >
              📦 Inventario
            </button>
            <button
              onClick={() => navigate("/admin/rrhh")}
              style={{
                padding: 16,
                backgroundColor: "var(--surface)",
                border: "1px solid var(--separator)",
                borderRadius: 8,
                cursor: "pointer",
                textAlign: "center",
                fontSize: 12,
              }}
              onMouseOver={(e) => (e.currentTarget.style.backgroundColor = "var(--thread)")}
              onMouseOut={(e) => (e.currentTarget.style.backgroundColor = "var(--surface)")}
            >
              👥 RRHH
            </button>
            <button
              onClick={() => navigate("/admin/comportamiento")}
              style={{
                padding: 16,
                backgroundColor: "var(--surface)",
                border: "1px solid var(--separator)",
                borderRadius: 8,
                cursor: "pointer",
                textAlign: "center",
                fontSize: 12,
              }}
              onMouseOver={(e) => (e.currentTarget.style.backgroundColor = "var(--thread)")}
              onMouseOut={(e) => (e.currentTarget.style.backgroundColor = "var(--surface)")}
            >
              📊 Comportamiento
            </button>
          </div>
        </section>
        <div style={{ display: "flex", gap: 8, marginBottom: 20, borderBottom: "1px solid var(--separator)", paddingBottom: 12 }}>
          <button
            className={`btn ${tabActiva === "ventas" ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setTabActiva("ventas")}
            style={{ fontSize: 12 }}
          >
            📈 Ventas
          </button>
          <button
            className={`btn ${tabActiva === "abandono" ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setTabActiva("abandono")}
            style={{ fontSize: 12 }}
          >
            🛒 Abandonos ({stats.carritosTotalesAbandonados})
          </button>
          <button
            className={`btn ${tabActiva === "riesgo" ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setTabActiva("riesgo")}
            style={{ fontSize: 12 }}
          >
            ⚠️ En Riesgo ({stats.clientesEnRiesgo})
          </button>
        </div>

        {tabActiva === "ventas" && (
          <>
            <section style={{ marginBottom: 24 }}>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: 16, marginBottom: 12, color: "var(--ink)" }}>
                🎯 Métricas Clave
              </h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
                <KPICard
                  icon="💰"
                  label="Ventas Hoy"
                  value={formatPrice(stats.ventasHoy)}
                  description={`${stats.totalPedidos} pedidos | ${stats.ventasHoy > 0 ? stats.ventasAyerYantes > 0 ? Math.round(((stats.ventasHoy - stats.ventasAyerYantes) / stats.ventasAyerYantes) * 100) + "%" : "+" : "0"}`}
                />
                <KPICard
                  icon="📅"
                  label="Esta Semana"
                  value={formatPrice(stats.ventasSemana)}
                  description={`${stats.totalPedidosSemana} pedidos | Prom: ${formatPrice(Math.round(stats.ventasSemana / 7))}/día`}
                />
                <KPICard
                  icon="🗓️"
                  label="Este Mes"
                  value={formatPrice(stats.ventasMes)}
                  description={`${stats.totalPedidosMes} pedidos | Prom: ${formatPrice(stats.ventasPromedioDia)}/día`}
                />
                <KPICard
                  icon="📈"
                  label="Crecimiento Semanal"
                  value={`${stats.crecimientoSemanal > 0 ? "↑" : stats.crecimientoSemanal < 0 ? "↓" : "="} ${Math.abs(stats.crecimientoSemanal)}%`}
                  description={`Comparado con semana anterior`}
                />
                <KPICard
                  icon="🎯"
                  label="Ticket Promedio"
                  value={formatPrice(stats.ticketPromedio)}
                  description={`Valor medio por pedido`}
                />
                <KPICard
                  icon="✅"
                  label="Tasa Completitud"
                  value={`${stats.tasaConversion}%`}
                  description={`${stats.pedidosCompletados} completados | ${stats.pedidosPendientes} pendientes`}
                />
                <KPICard
                  icon="🏆"
                  label="Producto Top"
                  value={stats.productosMasVendidos[0]?.[0] || "N/A"}
                  description={`${stats.productosMasVendidos[0]?.[1] || 0} unidades`}
                />
                <KPICard
                  icon="📊"
                  label="Próx Semana (Est.)"
                  value={formatPrice(stats.ventasProxSemana)}
                  description={`Proyectado`}
                />
              </div>
            </section>

            {stats.productosMasVendidos.length > 0 && (
              <section style={{ marginBottom: 24 }}>
                <h2 style={{ fontFamily: "var(--font-display)", fontSize: 16, marginBottom: 12, color: "var(--ink)" }}>
                  🏆 Top 5 Productos
                </h2>
                <div className="stitch-card">
                  {stats.productosMasVendidos.map((item, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        paddingBottom: 12,
                        borderBottom: i !== stats.productosMasVendidos.length - 1 ? "1px solid var(--separator)" : "none",
                      }}
                    >
                      <div>
                        <span style={{ fontWeight: 600, fontSize: 14 }}>#{i + 1}</span>
                        <span style={{ marginLeft: 8 }}>{item[0]}</span>
                      </div>
                      <span style={{ backgroundColor: "var(--surface)", color: "var(--thread)", padding: "4px 10px", borderRadius: 4, fontWeight: 500 }}>
                        {item[1]} unidades
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {Object.keys(stats.metodosPago).length > 0 && (
              <section style={{ marginBottom: 24 }}>
                <h2 style={{ fontFamily: "var(--font-display)", fontSize: 16, marginBottom: 12, color: "var(--ink)" }}>
                  💳 Métodos de Pago
                </h2>
                <div className="stitch-card">
                  {Object.entries(stats.metodosPago).map(([metodo, cantidad], i) => {
                    const total = Object.values(stats.metodosPago).reduce((a, b) => a + b, 0)
                    const porcentaje = Math.round((cantidad / total) * 100)
                    return (
                      <div
                        key={i}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          paddingBottom: 12,
                          borderBottom: i !== Object.entries(stats.metodosPago).length - 1 ? "1px solid var(--separator)" : "none",
                        }}
                      >
                        <span style={{ fontWeight: 500, textTransform: "capitalize" }}>{metodo}</span>
                        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                          <div style={{ width: 80, height: 6, backgroundColor: "var(--surface)", borderRadius: 3, overflow: "hidden" }}>
                            <div style={{ width: `${porcentaje}%`, height: "100%", backgroundColor: "var(--thread)" }} />
                          </div>
                          <span style={{ backgroundColor: "var(--surface)", padding: "4px 8px", borderRadius: 4, minWidth: 40, textAlign: "right", fontSize: 12 }}>
                            {porcentaje}%
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )}
          </>
        )}

        {tabActiva === "abandono" && (
          <>
            <section style={{ marginBottom: 24 }}>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: 16, marginBottom: 12, color: "var(--ink)" }}>
                🛒 Carros Abandonados
              </h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
                <KPICard
                  icon="🛒"
                  label="Total Abandonados"
                  value={stats.carritosTotalesAbandonados.toString()}
                  description={`Carros sin completar`}
                />
                <KPICard
                  icon="💵"
                  label="Monto Perdido"
                  value={formatPrice(stats.montoTotalAbandonado)}
                  description={`$ en carros sin vender`}
                />
                <KPICard
                  icon="📊"
                  label="Tasa Abandono"
                  value={`${stats.tasaAbandonoCarrito}%`}
                  description={`De intentos`}
                />
                <KPICard
                  icon="⚡"
                  label="Potencial Recuperación"
                  value={`${Math.round((stats.montoTotalAbandonado / (stats.ventasMes || 1)) * 100)}%`}
                  description={`Del mes`}
                />
              </div>
            </section>

            {Object.keys(stats.productosAbandonados).length > 0 && (
              <section style={{ marginBottom: 24 }}>
                <h2 style={{ fontFamily: "var(--font-display)", fontSize: 16, marginBottom: 12, color: "var(--ink)" }}>
                  ❌ Productos Más Abandonados
                </h2>
                <div className="stitch-card">
                  {Object.entries(stats.productosAbandonados)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 5)
                    .map(([producto, cantidad], i) => (
                      <div
                        key={i}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          paddingBottom: 12,
                          borderBottom: i !== Math.min(5, Object.keys(stats.productosAbandonados).length) - 1 ? "1px solid var(--separator)" : "none",
                        }}
                      >
                        <div>
                          <span style={{ fontWeight: 600 }}>⚠️</span> {producto}
                        </div>
                        <span style={{ backgroundColor: "#FFE5E5", color: "#C00", padding: "4px 10px", borderRadius: 4, fontWeight: 500 }}>
                          {cantidad} veces
                        </span>
                      </div>
                    ))}
                </div>
              </section>
            )}

            {carrosAbandonados.length > 0 && (
              <section style={{ marginBottom: 24 }}>
                <h2 style={{ fontFamily: "var(--font-display)", fontSize: 16, marginBottom: 12, color: "var(--ink)" }}>
                  📋 Últimos Abandonos
                </h2>
                <div className="stitch-card" style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid var(--separator)" }}>
                        <th style={{ padding: 8, textAlign: "left" }}>Cliente</th>
                        <th style={{ padding: 8, textAlign: "right" }}>Total</th>
                        <th style={{ padding: 8, textAlign: "left" }}>Productos</th>
                        <th style={{ padding: 8, textAlign: "left" }}>Fecha</th>
                      </tr>
                    </thead>
                    <tbody>
                      {carrosAbandonados
                        .sort((a, b) => (b.abandonedAt || 0) - (a.abandonedAt || 0))
                        .slice(0, 5)
                        .map((c) => (
                          <tr key={c.id} style={{ borderBottom: "1px solid var(--separator)" }}>
                            <td style={{ padding: 8 }}>{c.email || "Anónimo"}</td>
                            <td style={{ padding: 8, textAlign: "right", fontWeight: 600 }}>
                              {formatPrice(c.total || 0)}
                            </td>
                            <td style={{ padding: 8 }}>
                              {(c.items || []).map((i) => `${i.nombre} (${i.cantidad})`).join(", ")}
                            </td>
                            <td style={{ padding: 8, color: "var(--muted)" }}>
                              {c.abandonedAt ? new Date(c.abandonedAt).toLocaleDateString("es-ES") : "—"}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}

        {tabActiva === "riesgo" && (
          <>
            <section style={{ marginBottom: 24 }}>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: 16, marginBottom: 12, color: "var(--ink)" }}>
                ⚠️ Clientes
              </h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
                <KPICard
                  icon="👥"
                  label="Total Clientes"
                  value={stats.clientesTotal.toString()}
                  description={`En historial`}
                />
                <KPICard
                  icon="🔁"
                  label="Recurrentes"
                  value={stats.clientesRecurrentes.toString()}
                  description={`Más de 1 compra`}
                />
                <KPICard
                  icon="🆕"
                  label="Nuevos"
                  value={stats.clientesNuevos.toString()}
                  description={`Primera compra`}
                />
                <KPICard
                  icon="⚠️"
                  label="En Riesgo"
                  value={stats.clientesEnRiesgo.toString()}
                  description={`Sin compra 30+ días`}
                />
                <KPICard
                  icon="📊"
                  label="Retención"
                  value={`${Math.round((stats.clientesRecurrentes / (stats.clientesTotal || 1)) * 100)}%`}
                  description={`Que vuelven`}
                />
              </div>
            </section>

            <section style={{ marginBottom: 24 }}>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: 16, marginBottom: 12, color: "var(--ink)" }}>
                💡 Recomendaciones
              </h2>
              <div className="stitch-card" style={{ padding: 16 }}>
                <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8 }}>
                  {stats.tasaAbandonoCarrito > 30 && (
                    <li>
                      <strong>Abandono alto ({stats.tasaAbandonoCarrito}%):</strong> Simplifica checkout.
                    </li>
                  )}
                  {stats.crecimientoSemanal < 0 && (
                    <li>
                      <strong>Tendencia negativa ({stats.crecimientoSemanal}%):</strong> Lanza promociones.
                    </li>
                  )}
                  {stats.clientesEnRiesgo > stats.clientesTotal * 0.2 && (
                    <li>
                      <strong>{stats.clientesEnRiesgo} clientes en riesgo:</strong> Envía descuentos.
                    </li>
                  )}
                  {stats.montoTotalAbandonado > stats.ventasMes * 0.1 && (
                    <li>
                      <strong>Dinero perdido ({formatPrice(stats.montoTotalAbandonado)}):</strong> Implementa recuperación.
                    </li>
                  )}
                </ul>
              </div>
            </section>
          </>
        )}

        {pedidos.length === 0 && (
          <div className="empty-state">
            <div className="glyph">📊</div>
            <p>Sin datos aún. Aparecerán con las primeras ventas.</p>
          </div>
        )}
      </div>
    </div>
  )
}

function KPICard({ icon, label, value, description }) {
  return (
    <div
      className="stitch-card"
      style={{
        padding: 16,
        backgroundColor: "var(--surface)",
        border: "1px solid var(--separator)",
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: 20 }}>{icon}</span>
        <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 500 }}>{label}</div>
      </div>
      <div style={{ fontSize: 18, fontWeight: 700, color: "var(--ink)", fontFamily: "var(--font-display)" }}>
        {value}
      </div>
      <div style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.4 }}>{description}</div>
    </div>
  )
}

function getEstadoLabel(estado) {
  const estados = {
    1: "Pendiente",
    2: "Preparando",
    3: "Listo",
    4: "Entregado",
  }
  return estados[estado] || "Desconocido"
}

function getEstadoColor(estado) {
  const colores = {
    1: "#FFA500",
    2: "#2563EB",
    3: "#10B981",
    4: "#8B5CF6",
  }
  return colores[estado] || "#999"
}
