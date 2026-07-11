import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { onValue, ref } from "firebase/database"
import { db } from "../firebase.js"
import { formatPrice } from "../utils.js"

export default function AdminDashboard() {
  const navigate = useNavigate()
  const [pedidos, setPedidos] = useState([])
  const [carrosAbandonados, setCarrosAbandonados] = useState([])
  const [eventos, setEventos] = useState([])
  const [loading, setLoading] = useState(true)
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null)

  useEffect(() => {
    if (localStorage.getItem("va_isAdmin") !== "1") navigate("/admin/login")
  }, [navigate])

  useEffect(() => {
    if (!db) {
      setLoading(false)
      return undefined
    }

    let pedidosListos = false
    let carrosListos = false
    let eventosListos = false
    const terminarCarga = () => {
      if (pedidosListos && carrosListos && eventosListos) setLoading(false)
    }

    const cancelarPedidos = onValue(ref(db, "pedidos"), (snap) => {
      const data = snap.val() || {}
      setPedidos(Object.entries(data).map(([id, pedido]) => ({ id, ...pedido })))
      setUltimaActualizacion(Date.now())
      pedidosListos = true
      terminarCarga()
    })

    const cancelarCarros = onValue(ref(db, "abandoned_carts"), (snap) => {
      const data = snap.val() || {}
      setCarrosAbandonados(Object.entries(data).map(([id, carro]) => ({ id, ...carro })))
      setUltimaActualizacion(Date.now())
      carrosListos = true
      terminarCarga()
    })

    const cancelarEventos = onValue(ref(db, "behavior_events"), (snap) => {
      const data = snap.val() || {}
      setEventos(Object.entries(data).map(([id, evento]) => ({ id, ...evento })))
      setUltimaActualizacion(Date.now())
      eventosListos = true
      terminarCarga()
    })

    return () => {
      cancelarPedidos()
      cancelarCarros()
      cancelarEventos()
    }
  }, [])

  const resumen = useMemo(() => {
    const inicioHoy = new Date()
    inicioHoy.setHours(0, 0, 0, 0)
    const haceSieteDias = Date.now() - 7 * 24 * 60 * 60 * 1000
    let ventasHoy = 0
    let pedidosHoy = 0
    let ventasSemana = 0
    let pedidosPendientes = 0
    const productos = {}
    const productosVistos = {}
    const uniformes = {}
    const colegios = {}
    const paginas = {}

    pedidos.forEach((pedido) => {
      // Un pedido de Webpay se crea con pagado:false antes de que el cliente pague;
      // si cancela o el banco lo rechaza, nunca debe contarse como venta.
      const ventaConfirmada = pedido.metodoPago !== "webpay" || pedido.pagado === true
      if (!ventaConfirmada) return

      const total = (pedido.total || 0) + (pedido.extraCharge || 0)
      const fecha = pedido.fecha || 0

      if (fecha >= inicioHoy.getTime()) {
        ventasHoy += total
        pedidosHoy += 1
      }
      if (fecha >= haceSieteDias) {
        ventasSemana += total
        ;(pedido.items || []).forEach((item) => {
          productos[item.nombre] = (productos[item.nombre] || 0) + (item.cantidad || 0)
          const uniforme = nombreUniforme(item.nombre)
          uniformes[uniforme] = (uniformes[uniforme] || 0) + (item.cantidad || 0)
          if (item.colegio) colegios[item.colegio] = (colegios[item.colegio] || 0) + (item.cantidad || 0)
        })
      }
      if ((pedido.estado || 1) <= 2) pedidosPendientes += 1
    })

    eventos.forEach((evento) => {
      if ((evento.timestamp || 0) < haceSieteDias) return
      if (evento.tipo === "product_view" && evento.producto) {
        productosVistos[evento.producto] = (productosVistos[evento.producto] || 0) + 1
      }
      if (evento.tipo === "page_view" && evento.pagina) {
        paginas[evento.pagina] = (paginas[evento.pagina] || 0) + 1
      }
    })

    return {
      ventasHoy,
      pedidosHoy,
      ventasSemana,
      pedidosPendientes,
      carritosSemana: carrosAbandonados.filter((carro) => (carro.abandonedAt || 0) >= haceSieteDias).length,
      productosDestacados: Object.entries(productos).sort((a, b) => b[1] - a[1]).slice(0, 3),
      productosVistos: Object.entries(productosVistos).sort((a, b) => b[1] - a[1]).slice(0, 3),
      uniformesDestacados: Object.entries(uniformes).sort((a, b) => b[1] - a[1]).slice(0, 3),
      colegiosDestacados: Object.entries(colegios).sort((a, b) => b[1] - a[1]).slice(0, 3),
      paginasDestacadas: Object.entries(paginas).sort((a, b) => b[1] - a[1]).slice(0, 3),
    }
  }, [pedidos, eventos, carrosAbandonados])

  if (loading) {
    return <div className="screen dashboard-loading">Cargando resumen...</div>
  }

  const hayAtencionPendiente = resumen.pedidosPendientes > 0 || resumen.carritosSemana > 0

  return (
    <div className="screen">
      <header className="topbar">
        <button className="back" onClick={() => navigate("/colegios")} aria-label="Volver">←</button>
        <h1>Resumen del negocio</h1>
        <button
          className="btn-logout"
          onClick={() => {
            localStorage.removeItem("va_isAdmin")
            localStorage.removeItem("va_admin_remembered")
            navigate("/")
          }}
        >
          Salir
        </button>
      </header>

      <main className="content dashboard-content">
        <section className="dashboard-intro">
          <p className="dashboard-eyebrow">Así va tu día</p>
          <h2>Lo importante, de un vistazo.</h2>
          <p>Se actualiza automáticamente con cada compra, visita o carrito abandonado{ultimaActualizacion ? " · actualizado ahora" : ""}.</p>
        </section>

        <section className="dashboard-summary" aria-label="Resumen de ventas">
          <SummaryCard label="Ventas de hoy" value={formatPrice(resumen.ventasHoy)} detail={`${resumen.pedidosHoy} pedido${resumen.pedidosHoy === 1 ? "" : "s"} recibido${resumen.pedidosHoy === 1 ? "" : "s"}`} />
          <SummaryCard label="Por preparar" value={resumen.pedidosPendientes} detail="Pedidos que aún requieren atención" accent={resumen.pedidosPendientes > 0} />
          <SummaryCard label="Ventas de la semana" value={formatPrice(resumen.ventasSemana)} detail={`${resumen.carritosSemana} carrito${resumen.carritosSemana === 1 ? "" : "s"} sin finalizar`} />
        </section>

        {hayAtencionPendiente && (
          <section className="dashboard-attention">
            <div>
              <strong>Hay tareas para revisar</strong>
              <p>
                {resumen.pedidosPendientes > 0 && `${resumen.pedidosPendientes} pedido${resumen.pedidosPendientes === 1 ? "" : "s"} por preparar`}
                {resumen.pedidosPendientes > 0 && resumen.carritosSemana > 0 && " · "}
                {resumen.carritosSemana > 0 && `${resumen.carritosSemana} carrito${resumen.carritosSemana === 1 ? "" : "s"} sin finalizar esta semana`}
              </p>
            </div>
            <button className="btn btn-primary dashboard-action" onClick={() => navigate("/admin/pedidos")}>Ver pedidos</button>
          </section>
        )}

        <section className="dashboard-section">
          <div className="dashboard-section-heading">
            <div>
              <p className="dashboard-eyebrow">Accesos rápidos</p>
              <h2>¿Qué necesitas hacer?</h2>
            </div>
          </div>
          <div className="dashboard-links">
            <QuickLink title="Gestionar pedidos" text="Preparar y actualizar entregas" onClick={() => navigate("/admin/pedidos")} />
          </div>
        </section>

        {resumen.productosDestacados.length > 0 && (
          <section className="dashboard-section dashboard-products">
            <p className="dashboard-eyebrow">Esta semana</p>
            <h2>Lo que más se vende</h2>
            <div className="stitch-card dashboard-product-list">
              {resumen.productosDestacados.map(([nombre, cantidad], index) => (
                <div className="dashboard-product" key={nombre}>
                  <span className="dashboard-rank">{index + 1}</span>
                  <span>{nombre}</span>
                  <strong>{cantidad} un.</strong>
                </div>
              ))}
            </div>
          </section>
        )}

        {resumen.productosVistos.length > 0 && (
          <section className="dashboard-section dashboard-products">
            <p className="dashboard-eyebrow">Interés de clientes</p>
            <h2>Lo que más miran</h2>
            <p className="dashboard-section-description">Estas visitas ayudan a detectar productos que podrían necesitar una promoción o más stock.</p>
            <div className="stitch-card dashboard-product-list">
              {resumen.productosVistos.map(([nombre, cantidad], index) => (
                <div className="dashboard-product" key={nombre}>
                  <span className="dashboard-rank">{index + 1}</span>
                  <span>{nombre}</span>
                  <strong>{cantidad} vista{cantidad === 1 ? "" : "s"}</strong>
                </div>
              ))}
            </div>
          </section>
        )}

        {(resumen.uniformesDestacados.length > 0 || resumen.colegiosDestacados.length > 0 || resumen.paginasDestacadas.length > 0) && (
          <section className="dashboard-section dashboard-insights">
            <p className="dashboard-eyebrow">Señales de la semana</p>
            <h2>En qué conviene poner atención</h2>
            <div className="dashboard-insight-grid">
              {resumen.uniformesDestacados.length > 0 && <InsightList title="Uniformes más pedidos" items={resumen.uniformesDestacados} suffix="un." />}
              {resumen.colegiosDestacados.length > 0 && <InsightList title="Colegios con más demanda" items={resumen.colegiosDestacados} suffix="un." />}
              {resumen.paginasDestacadas.length > 0 && <InsightList title="Páginas más vistas" items={resumen.paginasDestacadas} suffix="visitas" />}
            </div>
          </section>
        )}

        {pedidos.length === 0 && (
          <div className="empty-state">
            <div className="glyph">—</div>
            <p>Aún no hay ventas. Aquí verás el resumen cuando lleguen los primeros pedidos.</p>
          </div>
        )}
      </main>
    </div>
  )
}

function SummaryCard({ label, value, detail, accent = false }) {
  return (
    <article className={`stitch-card dashboard-summary-card${accent ? " is-attention" : ""}`}>
      <p>{label}</p>
      <strong>{value}</strong>
      <span>{detail}</span>
    </article>
  )
}

function QuickLink({ title, text, onClick }) {
  return (
    <button className="dashboard-link" onClick={onClick}>
      <span><strong>{title}</strong><small>{text}</small></span>
      <b aria-hidden="true">→</b>
    </button>
  )
}

function InsightList({ title, items, suffix }) {
  return (
    <div className="stitch-card dashboard-insight-list">
      <h3>{title}</h3>
      {items.map(([nombre, cantidad]) => (
        <div key={nombre}><span>{nombre}</span><strong>{cantidad} {suffix}</strong></div>
      ))}
    </div>
  )
}

function nombreUniforme(nombre = "") {
  return nombre.split(" T-")[0].trim() || "Sin nombre"
}
