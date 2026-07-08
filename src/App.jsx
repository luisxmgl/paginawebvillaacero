import { Routes, Route } from "react-router-dom"
import GlobalLayout from "./components/GlobalLayout.jsx"
import Home from "./pages/Home.jsx"
import SchoolSelector from "./pages/SchoolSelector.jsx"
import Store from "./pages/Store.jsx"
import ProductDetail from "./pages/ProductDetail.jsx"
import Cart from "./pages/Cart.jsx"
import MyOrders from "./pages/MyOrders.jsx"
import Tracking from "./pages/Tracking.jsx"
import SobreNosotros from "./pages/SobreNosotros.jsx"
import Contacto from "./pages/Contacto.jsx"
import TerminosCondiciones from "./pages/TerminosCondiciones.jsx"
import AdminLogin from "./pages/AdminLogin.jsx"
import AdminDashboard from "./pages/AdminDashboard.jsx"
import AdminStatistics from "./pages/AdminStatistics.jsx"
import AdminInventory from "./pages/AdminInventory.jsx"
import AdminHR from "./pages/AdminHR.jsx"
import AdminBehavior from "./pages/AdminBehavior.jsx"
import AdminOrders from "./pages/AdminOrders.jsx"
import AdminChatList from "./pages/AdminChatList.jsx"
import Chat from "./pages/Chat.jsx"
import Caja from "./pages/Caja.jsx"
import PagoResultado from "./pages/PagoResultado.jsx"

export default function App() {
  return (
    <Routes>
      <Route element={<GlobalLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/colegios" element={<SchoolSelector />} />
        <Route path="/tienda/:colegioId" element={<Store />} />
        <Route path="/producto/:colegioId/:idproducto" element={<ProductDetail />} />
        <Route path="/carrito" element={<Cart />} />
        <Route path="/pago-resultado" element={<PagoResultado />} />
        <Route path="/mis-pedidos" element={<MyOrders />} />
        <Route path="/seguimiento" element={<Tracking />} />
        <Route path="/sobre-nosotros" element={<SobreNosotros />} />
        <Route path="/contacto" element={<Contacto />} />
        <Route path="/terminos-y-condiciones" element={<TerminosCondiciones />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
        <Route path="/admin/estadisticas" element={<AdminStatistics />} />
        <Route path="/admin/inventario" element={<AdminInventory />} />
        <Route path="/admin/rrhh" element={<AdminHR />} />
        <Route path="/admin/comportamiento" element={<AdminBehavior />} />
        <Route path="/admin/pedidos" element={<AdminOrders />} />
        <Route path="/admin/caja" element={<Caja />} />
        <Route path="/admin/mensajes" element={<AdminChatList />} />
        <Route path="/admin/chat/:chatId" element={<Chat admin />} />
      </Route>
      <Route path="/admin/login" element={<AdminLogin />} />
    </Routes>
  )
}
