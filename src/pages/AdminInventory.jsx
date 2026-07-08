import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { ref, onValue, push, set, update } from "firebase/database"
import { db } from "../firebase.js"
import { useLanguage } from "../context/LanguageContext.jsx"

export default function AdminInventory() {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const [inventario, setInventario] = useState([])
  const [movimientos, setMovimientos] = useState([])
  const [loading, setLoading] = useState(true)
  const [tabActiva, setTabActiva] = useState("stock")
  const [filtroEstado, setFiltroEstado] = useState("todos")

  // Form para agregar/editar
  const [mostrarForm, setMostrarForm] = useState(false)
  const [formData, setFormData] = useState({
    nombre: "",
    cantidad: "",
    minimo: "",
    precio: "",
  })

  useEffect(() => {
    if (localStorage.getItem("va_isAdmin") !== "1") navigate("/admin/login")
  }, [navigate])

  useEffect(() => {
    if (!db) {
      setLoading(false)
      return
    }

    let unsubInventario = null
    let unsubMovimientos = null

    // Escuchar inventario
    const inventarioRef = ref(db, "inventario")
    unsubInventario = onValue(inventarioRef, (snap) => {
      const data = snap.val() || {}
      const lista = Object.entries(data).map(([id, inv]) => ({ id, ...inv }))
      setInventario(lista)
    })

    // Escuchar movimientos
    const movimientosRef = ref(db, "inventory_movements")
    unsubMovimientos = onValue(movimientosRef, (snap) => {
      const data = snap.val() || {}
      const lista = Object.entries(data)
        .map(([id, mov]) => ({ id, ...mov }))
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
      setMovimientos(lista)
      setLoading(false)
    })

    return () => {
      if (unsubInventario) unsubInventario()
      if (unsubMovimientos) unsubMovimientos()
    }
  }, [])

  async function agregarProducto() {
    if (!formData.nombre || !formData.cantidad || !formData.minimo) {
      alert("Completa todos los campos")
      return
    }

    try {
      const newRef = push(ref(db, "inventario"))
      const productoData = {
        nombre: formData.nombre,
        cantidad: parseInt(formData.cantidad),
        minimo: parseInt(formData.minimo),
        precio: parseFloat(formData.precio || 0),
        createdAt: Date.now(),
        ultimaActualizacion: Date.now(),
      }

      await set(newRef, productoData)

      // Registrar movimiento
      const movRef = push(ref(db, "inventory_movements"))
      await set(movRef, {
        tipo: "entrada",
        producto: formData.nombre,
        cantidad: parseInt(formData.cantidad),
        razon: "Entrada inicial",
        usuario: "admin",
        timestamp: Date.now(),
      })

      setFormData({ nombre: "", cantidad: "", minimo: "", precio: "" })
      setMostrarForm(false)
    } catch (e) {
      console.error("Error al agregar producto", e)
      alert("Error al agregar producto")
    }
  }

  async function registrarMovimiento(productoId, tipo, cantidad, razon) {
    try {
      const productoRef = ref(db, `inventario/${productoId}`)
      const producto = inventario.find((p) => p.id === productoId)

      if (!producto) return

      const nuevaCantidad = tipo === "salida" ? producto.cantidad - parseInt(cantidad) : producto.cantidad + parseInt(cantidad)

      if (nuevaCantidad < 0) {
        alert("No hay suficiente stock")
        return
      }

      // Actualizar inventario
      await update(productoRef, {
        cantidad: nuevaCantidad,
        ultimaActualizacion: Date.now(),
      })

      // Registrar movimiento
      const movRef = push(ref(db, "inventory_movements"))
      await set(movRef, {
        tipo,
        producto: producto.nombre,
        cantidad: parseInt(cantidad),
        razon,
        usuario: "admin",
        timestamp: Date.now(),
        productoId,
      })
    } catch (e) {
      console.error("Error al registrar movimiento", e)
      alert("Error al registrar movimiento")
    }
  }

  if (loading) {
    return (
      <div className="screen" style={{ justifyContent: "center", alignItems: "center" }}>
        <div style={{ textAlign: "center", color: "var(--muted)" }}>Cargando inventario...</div>
      </div>
    )
  }

  const stockBajo = inventario.filter((p) => p.cantidad <= p.minimo)
  const totalProductos = inventario.length
  const totalStock = inventario.reduce((s, p) => s + p.cantidad, 0)

  return (
    <div className="screen">
      <div className="topbar">
        <button className="back" onClick={() => navigate("/admin/dashboard")} aria-label="Volver">
          ←
        </button>
        <h1 style={{ flex: 1 }}>📦 Gestión de Inventario</h1>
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
            className={`btn ${tabActiva === "stock" ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setTabActiva("stock")}
            style={{ fontSize: 12 }}
          >
            📊 Stock Actual
          </button>
          <button
            className={`btn ${tabActiva === "movimientos" ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setTabActiva("movimientos")}
            style={{ fontSize: 12 }}
          >
            📋 Movimientos ({movimientos.length})
          </button>
        </div>

        {/* TAB: STOCK ACTUAL */}
        {tabActiva === "stock" && (
          <>
            {/* KPIs */}
            <section style={{ marginBottom: 20 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
                <StatCard icon="📦" label="Total Productos" value={totalProductos.toString()} />
                <StatCard icon="📊" label="Total Stock" value={totalStock.toString()} desc="unidades" />
                <StatCard icon="⚠️" label="Stock Bajo" value={stockBajo.length.toString()} desc={`de ${totalProductos}`} />
              </div>
            </section>

            {/* Alerta de stock bajo */}
            {stockBajo.length > 0 && (
              <section style={{ marginBottom: 20 }}>
                <div className="stitch-card" style={{ padding: 16, backgroundColor: "#FFF3CD", borderLeft: "4px solid #FFC107" }}>
                  <div style={{ fontWeight: 600, marginBottom: 8, color: "#856404" }}>⚠️ {stockBajo.length} productos con stock bajo</div>
                  <div style={{ fontSize: 12, color: "#856404" }}>
                    {stockBajo.map((p) => `${p.nombre} (${p.cantidad}/${p.minimo})`).join(" • ")}
                  </div>
                </div>
              </section>
            )}

            {/* Botón agregar */}
            <section style={{ marginBottom: 16 }}>
              <button className="btn btn-primary" onClick={() => setMostrarForm(!mostrarForm)}>
                {mostrarForm ? "❌ Cancelar" : "➕ Agregar Producto"}
              </button>
            </section>

            {/* Form agregar */}
            {mostrarForm && (
              <section style={{ marginBottom: 20 }}>
                <div className="stitch-card" style={{ padding: 16 }}>
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ display: "block", fontSize: 12, marginBottom: 4, fontWeight: 500 }}>Nombre</label>
                    <input
                      placeholder="Nombre del producto"
                      value={formData.nombre}
                      onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                      style={{ marginBottom: 12, width: "100%" }}
                    />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
                    <div>
                      <label style={{ display: "block", fontSize: 12, marginBottom: 4, fontWeight: 500 }}>Cantidad Inicial</label>
                      <input
                        type="number"
                        placeholder="0"
                        value={formData.cantidad}
                        onChange={(e) => setFormData({ ...formData, cantidad: e.target.value })}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: 12, marginBottom: 4, fontWeight: 500 }}>Stock Mínimo</label>
                      <input
                        type="number"
                        placeholder="0"
                        value={formData.minimo}
                        onChange={(e) => setFormData({ ...formData, minimo: e.target.value })}
                      />
                    </div>
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ display: "block", fontSize: 12, marginBottom: 4, fontWeight: 500 }}>Precio (opcional)</label>
                    <input
                      type="number"
                      placeholder="0"
                      value={formData.precio}
                      onChange={(e) => setFormData({ ...formData, precio: e.target.value })}
                    />
                  </div>
                  <button className="btn btn-primary" onClick={agregarProducto} style={{ width: "100%" }}>
                    Guardar Producto
                  </button>
                </div>
              </section>
            )}

            {/* Listado de productos */}
            <section>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: 14, marginBottom: 12, color: "var(--ink)" }}>
                📦 Productos en Stock
              </h2>
              <div className="stitch-card" style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid var(--separator)" }}>
                      <th style={{ padding: 8, textAlign: "left" }}>Producto</th>
                      <th style={{ padding: 8, textAlign: "right" }}>Stock</th>
                      <th style={{ padding: 8, textAlign: "right" }}>Mínimo</th>
                      <th style={{ padding: 8, textAlign: "left" }}>Estado</th>
                      <th style={{ padding: 8, textAlign: "center" }}>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inventario.map((p) => {
                      const alertaStock = p.cantidad <= p.minimo
                      return (
                        <tr key={p.id} style={{ borderBottom: "1px solid var(--separator)" }}>
                          <td style={{ padding: 8, fontWeight: 500 }}>{p.nombre}</td>
                          <td style={{ padding: 8, textAlign: "right", fontWeight: 600 }}>{p.cantidad}</td>
                          <td style={{ padding: 8, textAlign: "right", color: "var(--muted)" }}>{p.minimo}</td>
                          <td style={{ padding: 8 }}>
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 500,
                                padding: "2px 6px",
                                borderRadius: 3,
                                backgroundColor: alertaStock ? "#FFE5E5" : "#D4EDDA",
                                color: alertaStock ? "#C00" : "#155724",
                              }}
                            >
                              {alertaStock ? "⚠️ Bajo" : "✅ OK"}
                            </span>
                          </td>
                          <td style={{ padding: 8, textAlign: "center" }}>
                            <InventoryActions productoId={p.id} onRegisterMovement={registrarMovimiento} />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {/* TAB: MOVIMIENTOS */}
        {tabActiva === "movimientos" && (
          <section>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: 14, marginBottom: 12, color: "var(--ink)" }}>
              📋 Historial de Movimientos
            </h2>
            <div className="stitch-card" style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", fontSize: 11, borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid var(--separator)" }}>
                    <th style={{ padding: 8, textAlign: "left" }}>Tipo</th>
                    <th style={{ padding: 8, textAlign: "left" }}>Producto</th>
                    <th style={{ padding: 8, textAlign: "right" }}>Cantidad</th>
                    <th style={{ padding: 8, textAlign: "left" }}>Razón</th>
                    <th style={{ padding: 8, textAlign: "left" }}>Fecha & Hora</th>
                  </tr>
                </thead>
                <tbody>
                  {movimientos.slice(0, 100).map((m) => {
                    const fecha = new Date(m.timestamp || 0)
                    const fechaFormato = fecha.toLocaleDateString("es-ES")
                    const horaFormato = fecha.toLocaleTimeString("es-ES")
                    return (
                      <tr key={m.id} style={{ borderBottom: "1px solid var(--separator)" }}>
                        <td style={{ padding: 8 }}>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 600,
                              padding: "2px 6px",
                              borderRadius: 3,
                              backgroundColor: m.tipo === "entrada" ? "#D4EDDA" : "#FFE5E5",
                              color: m.tipo === "entrada" ? "#155724" : "#C00",
                            }}
                          >
                            {m.tipo === "entrada" ? "📥 Entrada" : "📤 Salida"}
                          </span>
                        </td>
                        <td style={{ padding: 8 }}>{m.producto}</td>
                        <td style={{ padding: 8, textAlign: "right", fontWeight: 600 }}>{m.cantidad}</td>
                        <td style={{ padding: 8, fontSize: 10 }}>{m.razon}</td>
                        <td style={{ padding: 8, fontSize: 10, color: "var(--muted)" }}>
                          {fechaFormato} {horaFormato}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {inventario.length === 0 && (
          <div className="empty-state">
            <div className="glyph">📦</div>
            <p>Sin productos en el inventario. Agrega el primero.</p>
          </div>
        )}
      </div>
    </div>
  )
}

function InventoryActions({ productoId, onRegisterMovement }) {
  const [mostrarOpciones, setMostrarOpciones] = useState(false)
  const [cantidad, setCantidad] = useState("")

  async function handleMovimiento(tipo) {
    if (!cantidad) return
    await onRegisterMovement(productoId, tipo, cantidad, tipo === "entrada" ? "Reabastecimiento manual" : "Salida manual")
    setCantidad("")
    setMostrarOpciones(false)
  }

  if (mostrarOpciones) {
    return (
      <div style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 10 }}>
        <input
          type="number"
          placeholder="Cant."
          value={cantidad}
          onChange={(e) => setCantidad(e.target.value)}
          style={{ width: 50, padding: "4px 6px" }}
        />
        <button
          className="btn btn-ghost"
          onClick={() => handleMovimiento("entrada")}
          style={{ padding: "4px 6px", fontSize: 10 }}
        >
          ➕
        </button>
        <button
          className="btn btn-ghost"
          onClick={() => handleMovimiento("salida")}
          style={{ padding: "4px 6px", fontSize: 10 }}
        >
          ➖
        </button>
      </div>
    )
  }

  return (
    <button className="btn btn-ghost" onClick={() => setMostrarOpciones(true)} style={{ fontSize: 11 }}>
      ⚙️ Ajustar
    </button>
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
