import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { ref, onValue, push, set } from "firebase/database"
import { db } from "../firebase.js"
import { formatPrice } from "../utils.js"
import { useLanguage } from "../context/LanguageContext.jsx"

export default function AdminBehavior() {
  const navigate = useNavigate()
  const [eventos, setEventos] = useState([])
  const [pedidos, setPedidos] = useState([])
  const [carrosAbandonados, setCarrosAbandonados] = useState([])
  const [loading, setLoading] = useState(true)
  const [tabActiva, setTabActiva] = useState("productos")
  const [filtroFecha, setFiltroFecha] = useState("mes") // dia, semana, mes, ano

  useEffect(() => {
    if (localStorage.getItem("va_isAdmin") !== "1") navigate("/admin/login")
  }, [navigate])

  useEffect(() => {
    if (!db) {
      setLoading(false)
      return
    }

    let unsubs = []

    // Eventos de comportamiento
    const eventosRef = ref(db, "behavior_events")
    unsubs.push(
      onValue(eventosRef, (snap) => {
        const data = snap.val() || {}
        const lista = Object.entries(data).map(([id, evt]) => ({ id, ...evt }))
        setEventos(lista)
      })
    )

    // Pedidos
    const pedidosRef = ref(db, "pedidos")
    unsubs.push(
      onValue(pedidosRef, (snap) => {
        const data = snap.val() || {}
        const lista = Object.entries(data).map(([id, p]) => ({ id, ...p }))
        setPedidos(lista)
      })
    )

    // Carros abandonados
    const carrosRef = ref(db, "abandoned_carts")
    unsubs.push(
      onValue(carrosRef, (snap) => {
        const data = snap.val() || {}
        const lista = Object.entries(data).map(([id, c]) => ({ id, ...c }))
        setCarrosAbandonados(lista)
        setLoading(false)
      })
    )

    return () => unsubs.forEach((u) => u())
  }, [])

  // Rastrear evento de comportamiento
  async function registrarEvento(tipo, datos) {
    try {
      const eventRef = push(ref(db, "behavior_events"))
      await set(eventRef, {
        tipo, // product_view, cart_add, checkout_start, page_load, time_spent
        ...datos,
        timestamp: Date.now(),
        fecha: new Date().toISOString().split("T")[0],
      })
    } catch (e) {
      console.error(e)
    }
  }

  function filtrarEventosPorFecha(lista) {
    const ahora = Date.now()
    const hoy = new Date()
    hoy.setHours(0, 0, 0, 0)

    let diasAtras = 30
    if (filtroFecha === "dia") diasAtras = 1
    else if (filtroFecha === "semana") diasAtras = 7
    else if (filtroFecha === "mes") diasAtras = 30
    else if (filtroFecha === "ano") diasAtras = 365

    const fechaLimite = new Date(hoy.getTime() - diasAtras * 24 * 60 * 60 * 1000).getTime()

    return lista.filter((e) => (e.timestamp || 0) > fechaLimite)
  }

  function productosTopVistos() {
    const eventos_filtrados = filtrarEventosPorFecha(eventos)
    const productosMap = {}

    eventos_filtrados.forEach((e) => {
      if (e.tipo === "product_view" && e.producto) {
        productosMap[e.producto] = (productosMap[e.producto] || 0) + 1
      }
    })

    return Object.entries(productosMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
  }

  function tasaConversion() {
    const eventos_filtrados = filtrarEventosPorFecha(eventos)
    const productosMap = {}

    eventos_filtrados.forEach((e) => {
      if (e.producto) {
        if (!productosMap[e.producto]) {
          productosMap[e.producto] = { vistos: 0, comprados: 0 }
        }

        if (e.tipo === "product_view") productosMap[e.producto].vistos++
        if (e.tipo === "product_purchased") productosMap[e.producto].comprados++
      }
    })

    return Object.entries(productosMap)
      .map(([producto, datos]) => ({
        producto,
        vistos: datos.vistos,
        comprados: datos.comprados,
        conversion: datos.vistos > 0 ? ((datos.comprados / datos.vistos) * 100).toFixed(1) : 0,
      }))
      .sort((a, b) => parseFloat(b.conversion) - parseFloat(a.conversion))
      .slice(0, 10)
  }

  function tiempoPromedioPagina() {
    const eventos_filtrados = filtrarEventosPorFecha(eventos)
    const tiemposMap = {}

    eventos_filtrados.forEach((e) => {
      if (e.tipo === "time_spent" && e.pagina) {
        if (!tiemposMap[e.pagina]) {
          tiemposMap[e.pagina] = { total: 0, contador: 0 }
        }
        tiemposMap[e.pagina].total += e.segundos || 0
        tiemposMap[e.pagina].contador++
      }
    })

    return Object.entries(tiemposMap)
      .map(([pagina, datos]) => ({
        pagina,
        tiempoPromedio: Math.round(datos.total / datos.contador),
        visitas: datos.contador,
      }))
      .sort((a, b) => b.tiempoPromedio - a.tiempoPromedio)
  }

  function flujoClientes() {
    const eventos_filtrados = filtrarEventosPorFecha(eventos)
    const flujoMap = {}

    // Contar transiciones Home -> Store -> ProductDetail -> Cart -> Checkout
    eventos_filtrados.forEach((e) => {
      if (e.flujo) {
        flujoMap[e.flujo] = (flujoMap[e.flujo] || 0) + 1
      }
    })

    return flujoMap
  }

  function segmentacionClientes() {
    const eventos_filtrados = filtrarEventosPorFecha(eventos)
    const clientesMap = {}

    eventos_filtrados.forEach((e) => {
      if (e.sessionId) {
        if (!clientesMap[e.sessionId]) {
          clientesMap[e.sessionId] = {
            eventos: 0,
            ultimoEvento: e.timestamp,
            tipo: "navegador",
          }
        }
        clientesMap[e.sessionId].eventos++
        clientesMap[e.sessionId].ultimoEvento = Math.max(clientesMap[e.sessionId].ultimoEvento, e.timestamp)
      }
    })

    const segmentos = {
      alto_interes: 0,
      interes_medio: 0,
      bajo_interes: 0,
      convertidos: 0,
    }

    Object.values(clientesMap).forEach((cliente) => {
      if (cliente.eventos > 50) segmentos.alto_interes++
      else if (cliente.eventos > 20) segmentos.interes_medio++
      else segmentos.bajo_interes++
    })

    segmentos.convertidos = pedidos.length

    return segmentos
  }

  if (loading) {
    return (
      <div className="screen" style={{ justifyContent: "center", alignItems: "center" }}>
        <div style={{ textAlign: "center", color: "var(--muted)" }}>Cargando análisis...</div>
      </div>
    )
  }

  const topProductos = productosTopVistos()
  const conversion = tasaConversion()
  const tiempos = tiempoPromedioPagina()
  const flujo = flujoClientes()
  const segmentos = segmentacionClientes()

  const totalEventos = eventos.length
  const vistasTotales = eventos.filter((e) => e.tipo === "product_view").length
  const tasaAbandonoCarrito = carrosAbandonados.length + pedidos.length > 0 ? ((carrosAbandonados.length / (carrosAbandonados.length + pedidos.length)) * 100).toFixed(1) : 0

  return (
    <div className="screen">
      <div className="topbar">
        <button className="back" onClick={() => navigate("/admin/dashboard")} aria-label="Volver">
          ←
        </button>
        <h1 style={{ flex: 1 }}>📊 Análisis de Comportamiento</h1>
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
        {/* Filtro de fecha */}
        <section style={{ marginBottom: 16 }}>
          <select
            value={filtroFecha}
            onChange={(e) => setFiltroFecha(e.target.value)}
            style={{ padding: "8px 12px", borderRadius: 4, border: "1px solid var(--separator)" }}
          >
            <option value="dia">📅 Últimas 24 horas</option>
            <option value="semana">📅 Última semana</option>
            <option value="mes">📅 Último mes</option>
            <option value="ano">📅 Último año</option>
          </select>
        </section>

        {/* KPIs Principales */}
        <section style={{ marginBottom: 20 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
            <StatCard icon="👁️" label="Vistas de Productos" value={vistasTotales.toString()} />
            <StatCard icon="🛒" label="Tasa Abandono Carrito" value={`${tasaAbandonoCarrito}%`} desc={`${carrosAbandonados.length} abandonados`} />
            <StatCard icon="📈" label="Total Eventos" value={totalEventos.toString()} />
            <StatCard icon="✅" label="Conversiones" value={pedidos.length.toString()} desc={`Tasa: ${vistasTotales > 0 ? ((pedidos.length / vistasTotales) * 100).toFixed(1) : 0}%`} />
          </div>
        </section>

        {/* Tabs */}
        <div style={{ display: "flex", gap: 8, marginBottom: 16, borderBottom: "1px solid var(--separator)", paddingBottom: 12, overflowX: "auto" }}>
          <button className={`btn ${tabActiva === "productos" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTabActiva("productos")} style={{ fontSize: 12, whiteSpace: "nowrap" }}>
            🏆 Productos
          </button>
          <button className={`btn ${tabActiva === "conversion" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTabActiva("conversion")} style={{ fontSize: 12, whiteSpace: "nowrap" }}>
            🎯 Conversión
          </button>
          <button className={`btn ${tabActiva === "tiempo" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTabActiva("tiempo")} style={{ fontSize: 12, whiteSpace: "nowrap" }}>
            ⏱️ Tiempo en Página
          </button>
          <button className={`btn ${tabActiva === "flujo" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTabActiva("flujo")} style={{ fontSize: 12, whiteSpace: "nowrap" }}>
            🔄 Flujo de Clientes
          </button>
          <button className={`btn ${tabActiva === "segmentos" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTabActiva("segmentos")} style={{ fontSize: 12, whiteSpace: "nowrap" }}>
            👥 Segmentación
          </button>
          <button className={`btn ${tabActiva === "eventos" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTabActiva("eventos")} style={{ fontSize: 12, whiteSpace: "nowrap" }}>
            📋 Eventos
          </button>
        </div>

        {/* TAB: PRODUCTOS MÁS VISTOS */}
        {tabActiva === "productos" && (
          <section>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: 14, marginBottom: 12, color: "var(--ink)" }}>
              🏆 Productos Más Vistos
            </h2>
            <div className="stitch-card" style={{ overflowX: "auto" }}>
              {topProductos.length === 0 ? (
                <div style={{ padding: 16, textAlign: "center", color: "var(--muted)" }}>Sin datos de visualización</div>
              ) : (
                <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid var(--separator)" }}>
                      <th style={{ padding: 8, textAlign: "left" }}>Ranking</th>
                      <th style={{ padding: 8, textAlign: "left" }}>Producto</th>
                      <th style={{ padding: 8, textAlign: "right" }}>Vistas</th>
                      <th style={{ padding: 8, textAlign: "center" }}>Popularidad</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topProductos.map((item, i) => {
                      const maxVistas = topProductos[0]?.[1] || 1
                      const barWidth = (item[1] / maxVistas) * 100
                      return (
                        <tr key={i} style={{ borderBottom: "1px solid var(--separator)" }}>
                          <td style={{ padding: 8, fontWeight: 600 }}>#{i + 1}</td>
                          <td style={{ padding: 8 }}>{item[0]}</td>
                          <td style={{ padding: 8, textAlign: "right", fontWeight: 600 }}>{item[1]}</td>
                          <td style={{ padding: 8 }}>
                            <div style={{ width: "100px", height: 20, backgroundColor: "var(--surface)", borderRadius: 3, overflow: "hidden" }}>
                              <div
                                style={{
                                  width: `${barWidth}%`,
                                  height: "100%",
                                  backgroundColor: "var(--thread)",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "flex-end",
                                  paddingRight: 4,
                                  color: "white",
                                  fontSize: 10,
                                  fontWeight: 600,
                                }}
                              >
                                {barWidth > 30 && `${Math.round(barWidth)}%`}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}

        {/* TAB: TASA DE CONVERSIÓN */}
        {tabActiva === "conversion" && (
          <section>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: 14, marginBottom: 12, color: "var(--ink)" }}>
              🎯 Tasa de Conversión por Producto
            </h2>
            <div className="stitch-card" style={{ overflowX: "auto" }}>
              {conversion.length === 0 ? (
                <div style={{ padding: 16, textAlign: "center", color: "var(--muted)" }}>Sin datos de conversión</div>
              ) : (
                <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid var(--separator)" }}>
                      <th style={{ padding: 8, textAlign: "left" }}>Producto</th>
                      <th style={{ padding: 8, textAlign: "right" }}>Vistos</th>
                      <th style={{ padding: 8, textAlign: "right" }}>Comprados</th>
                      <th style={{ padding: 8, textAlign: "center" }}>Conversión</th>
                    </tr>
                  </thead>
                  <tbody>
                    {conversion.map((item, i) => {
                      const convPct = parseFloat(item.conversion)
                      return (
                        <tr key={i} style={{ borderBottom: "1px solid var(--separator)" }}>
                          <td style={{ padding: 8 }}>{item.producto}</td>
                          <td style={{ padding: 8, textAlign: "right" }}>{item.vistos}</td>
                          <td style={{ padding: 8, textAlign: "right", fontWeight: 600 }}>{item.comprados}</td>
                          <td
                            style={{
                              padding: 8,
                              textAlign: "center",
                              backgroundColor: convPct > 50 ? "#D4EDDA" : convPct > 20 ? "#D1E7F5" : "#FFE5E5",
                              borderRadius: 3,
                              fontWeight: 600,
                              color: convPct > 50 ? "#155724" : convPct > 20 ? "#0C5AA0" : "#C00",
                            }}
                          >
                            {item.conversion}%
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}

        {/* TAB: TIEMPO EN PÁGINA */}
        {tabActiva === "tiempo" && (
          <section>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: 14, marginBottom: 12, color: "var(--ink)" }}>
              ⏱️ Tiempo Promedio en Página
            </h2>
            <div className="stitch-card" style={{ overflowX: "auto" }}>
              {tiempos.length === 0 ? (
                <div style={{ padding: 16, textAlign: "center", color: "var(--muted)" }}>Sin datos de tiempo</div>
              ) : (
                <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid var(--separator)" }}>
                      <th style={{ padding: 8, textAlign: "left" }}>Página</th>
                      <th style={{ padding: 8, textAlign: "right" }}>Tiempo Promedio</th>
                      <th style={{ padding: 8, textAlign: "right" }}>Visitas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tiempos.map((item, i) => (
                      <tr key={i} style={{ borderBottom: "1px solid var(--separator)" }}>
                        <td style={{ padding: 8 }}>{item.pagina}</td>
                        <td style={{ padding: 8, textAlign: "right", fontWeight: 600 }}>
                          {item.tiempoPromedio}s
                        </td>
                        <td style={{ padding: 8, textAlign: "right", color: "var(--muted)" }}>{item.visitas}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}

        {/* TAB: FLUJO DE CLIENTES */}
        {tabActiva === "flujo" && (
          <section>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: 14, marginBottom: 12, color: "var(--ink)" }}>
              🔄 Flujo de Navegación de Clientes
            </h2>
            <div className="stitch-card" style={{ padding: 16 }}>
              <div style={{ marginBottom: 16 }}>
                <p style={{ fontSize: 12, color: "var(--muted)", marginBottom: 12 }}>Camino típico del cliente:</p>
                <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 12 }}>
                  <div style={{ padding: 8, backgroundColor: "var(--surface)", borderRadius: 4, fontWeight: 600 }}>Home</div>
                  <div style={{ color: "var(--muted)" }}>→</div>
                  <div style={{ padding: 8, backgroundColor: "var(--surface)", borderRadius: 4, fontWeight: 600 }}>Store</div>
                  <div style={{ color: "var(--muted)" }}>→</div>
                  <div style={{ padding: 8, backgroundColor: "var(--surface)", borderRadius: 4, fontWeight: 600 }}>Product</div>
                  <div style={{ color: "var(--muted)" }}>→</div>
                  <div style={{ padding: 8, backgroundColor: "var(--surface)", borderRadius: 4, fontWeight: 600 }}>Cart</div>
                  <div style={{ color: "var(--muted)" }}>→</div>
                  <div style={{ padding: 8, backgroundColor: "#D4EDDA", borderRadius: 4, fontWeight: 600, color: "#155724" }}>✅ Checkout</div>
                </div>
              </div>

              <div style={{ marginTop: 20 }}>
                <p style={{ fontSize: 12, color: "var(--muted)", marginBottom: 12 }}>Eventos registrados por flujo:</p>
                {Object.keys(flujo).length === 0 ? (
                  <div style={{ textAlign: "center", color: "var(--muted)" }}>Sin datos de flujo</div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 12 }}>
                    {Object.entries(flujo).map(([key, val]) => (
                      <div key={key} className="stitch-card" style={{ padding: 12, textAlign: "center" }}>
                        <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>{key}</div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: "var(--thread)" }}>{val}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB: SEGMENTACIÓN */}
        {tabActiva === "segmentos" && (
          <section>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: 14, marginBottom: 12, color: "var(--ink)" }}>
              👥 Segmentación de Clientes
            </h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginBottom: 20 }}>
              <SegmentCard icon="🔥" label="Alto Interés" value={segmentos.alto_interes} desc=">50 eventos" color="#D4EDDA" />
              <SegmentCard icon="⭐" label="Interés Medio" value={segmentos.interes_medio} desc="20-50 eventos" color="#D1E7F5" />
              <SegmentCard icon="👀" label="Bajo Interés" value={segmentos.bajo_interes} desc="<20 eventos" color="#FFE5E5" />
              <SegmentCard icon="✅" label="Convertidos" value={segmentos.convertidos} desc="Han comprado" color="#E8F5E9" />
            </div>

            <div className="stitch-card" style={{ padding: 16 }}>
              <h3 style={{ marginBottom: 12, fontSize: 12 }}>Interpretación:</h3>
              <ul style={{ fontSize: 11, lineHeight: 1.8, color: "var(--muted)" }}>
                <li>🔥 Alto Interés: Clientes muy comprometidos, estrategia: personalización y ofertas premium</li>
                <li>⭐ Interés Medio: Clientes en consideración, estrategia: recordatorios y descuentos limitados</li>
                <li>👀 Bajo Interés: Navegadores casuales, estrategia: contenido educativo y retargeting</li>
                <li>✅ Convertidos: Clientes que ya compraron, estrategia: fidelización y upselling</li>
              </ul>
            </div>
          </section>
        )}

        {/* TAB: EVENTOS BRUTOS */}
        {tabActiva === "eventos" && (
          <section>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: 14, marginBottom: 12, color: "var(--ink)" }}>
              📋 Eventos Registrados (Últimos 50)
            </h2>
            <div className="stitch-card" style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", fontSize: 10, borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid var(--separator)" }}>
                    <th style={{ padding: 6, textAlign: "left" }}>Tipo</th>
                    <th style={{ padding: 6, textAlign: "left" }}>Producto/Página</th>
                    <th style={{ padding: 6, textAlign: "left" }}>Session</th>
                    <th style={{ padding: 6, textAlign: "left" }}>Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {filtrarEventosPorFecha(eventos)
                    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
                    .slice(0, 50)
                    .map((e, i) => (
                      <tr key={i} style={{ borderBottom: "1px solid var(--separator)" }}>
                        <td style={{ padding: 6 }}>
                          <span style={{ fontSize: 9, backgroundColor: "var(--surface)", padding: "2px 4px", borderRadius: 2 }}>
                            {e.tipo === "product_view" ? "👁️" : e.tipo === "cart_add" ? "🛒" : e.tipo === "product_purchased" ? "✅" : "📊"} {e.tipo}
                          </span>
                        </td>
                        <td style={{ padding: 6 }}>{e.producto || e.pagina || "-"}</td>
                        <td style={{ padding: 6, fontSize: 9, color: "var(--muted)" }}>{e.sessionId?.slice(0, 8)}...</td>
                        <td style={{ padding: 6, fontSize: 9 }}>
                          {new Date(e.timestamp).toLocaleString("es-ES")}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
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

function SegmentCard({ icon, label, value, desc, color }) {
  return (
    <div className="stitch-card" style={{ padding: 16, backgroundColor: color, textAlign: "center" }}>
      <div style={{ fontSize: 24, marginBottom: 4 }}>{icon}</div>
      <div style={{ fontSize: 11, fontWeight: 500, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: "var(--ink)", marginBottom: 4 }}>{value}</div>
      <div style={{ fontSize: 9, color: "var(--muted)" }}>{desc}</div>
    </div>
  )
}
