import { ref, push, set } from "firebase/database"
import { db } from "../firebase.js"

// Sistema de tracking de comportamiento del usuario
export class BehaviorTracker {
  static sessionId = this.generarSessionId()
  static timeoutHandle = null

  static generarSessionId() {
    return `session_${Date.now()}_${Math.random().toString(36).substring(7)}`
  }

  // Rastrear visualización de producto
  static async registrarVistaProducto(nombreProducto, precioProducto = null, datos = {}) {
    if (!db) return
    try {
      const eventRef = push(ref(db, "behavior_events"))
      await set(eventRef, {
        tipo: "product_view",
        producto: nombreProducto,
        precio: precioProducto,
        ...datos,
        sessionId: this.sessionId,
        timestamp: Date.now(),
        fecha: new Date().toISOString().split("T")[0],
      })
    } catch (e) {
      console.error("Error rastreando vista de producto", e)
    }
  }

  // Rastrear agregación al carrito
  static async registrarAgregarCarrito(nombreProducto, cantidad = 1, datos = {}) {
    if (!db) return
    try {
      const eventRef = push(ref(db, "behavior_events"))
      await set(eventRef, {
        tipo: "cart_add",
        producto: nombreProducto,
        cantidad,
        ...datos,
        sessionId: this.sessionId,
        timestamp: Date.now(),
        fecha: new Date().toISOString().split("T")[0],
      })
    } catch (e) {
      console.error("Error rastreando agregar carrito", e)
    }
  }

  // Rastrear compra
  static async registrarCompra(nombreProducto, precioProducto = null, datos = {}) {
    if (!db) return
    try {
      const eventRef = push(ref(db, "behavior_events"))
      await set(eventRef, {
        tipo: "product_purchased",
        producto: nombreProducto,
        precio: precioProducto,
        ...datos,
        sessionId: this.sessionId,
        timestamp: Date.now(),
        fecha: new Date().toISOString().split("T")[0],
      })
    } catch (e) {
      console.error("Error rastreando compra", e)
    }
  }

  // Rastrear tiempo en página
  static async registrarTiempoEnPagina(nombrePagina, segundos) {
    if (!db) return
    try {
      const eventRef = push(ref(db, "behavior_events"))
      await set(eventRef, {
        tipo: "time_spent",
        pagina: nombrePagina,
        segundos,
        sessionId: this.sessionId,
        timestamp: Date.now(),
        fecha: new Date().toISOString().split("T")[0],
      })
    } catch (e) {
      console.error("Error rastreando tiempo en página", e)
    }
  }

  // Rastrear flujo de navegación
  static async registrarFlujo(flujoNombre) {
    if (!db) return
    try {
      const eventRef = push(ref(db, "behavior_events"))
      await set(eventRef, {
        tipo: "navigation_flow",
        flujo: flujoNombre,
        sessionId: this.sessionId,
        timestamp: Date.now(),
        fecha: new Date().toISOString().split("T")[0],
      })
    } catch (e) {
      console.error("Error rastreando flujo", e)
    }
  }

  static async registrarVistaPagina(pagina, datos = {}) {
    if (!db) return
    try {
      const eventRef = push(ref(db, "behavior_events"))
      await set(eventRef, {
        tipo: "page_view",
        pagina,
        ...datos,
        sessionId: this.sessionId,
        timestamp: Date.now(),
        fecha: new Date().toISOString().split("T")[0],
      })
    } catch (e) {
      console.error("Error rastreando vista de página", e)
    }
  }

  static async registrarCarritoAbandonado(datos = {}) {
    if (!db) return
    try {
      const eventRef = push(ref(db, "behavior_events"))
      await set(eventRef, {
        tipo: "cart_abandoned",
        ...datos,
        sessionId: this.sessionId,
        timestamp: Date.now(),
        fecha: new Date().toISOString().split("T")[0],
      })
    } catch (e) {
      console.error("Error rastreando abandono", e)
    }
  }

  // Rastrear scroll (para heatmap conceptual)
  static async registrarScroll(nombrePagina, posicionScroll) {
    if (!db) return
    try {
      const eventRef = push(ref(db, "behavior_events"))
      await set(eventRef, {
        tipo: "scroll",
        pagina: nombrePagina,
        posicion: posicionScroll,
        sessionId: this.sessionId,
        timestamp: Date.now(),
        fecha: new Date().toISOString().split("T")[0],
      })
    } catch (e) {
      console.error("Error rastreando scroll", e)
    }
  }

  // Iniciar timer de página
  static iniciarPagina(nombrePagina) {
    this.paginaActual = nombrePagina
    this.horaInicio = Date.now()
  }

  // Finalizar timer de página
  static async finalizarPagina() {
    if (this.horaInicio && this.paginaActual) {
      const segundos = Math.round((Date.now() - this.horaInicio) / 1000)
      if (segundos > 1) {
        await this.registrarTiempoEnPagina(this.paginaActual, segundos)
      }
    }
  }
}

export default BehaviorTracker
