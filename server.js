import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import webpayRouter from "./server/webpay.js";
import contactRouter from "./server/contact.js";
import hrRouter from "./server/hr.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.API_PORT || process.env.PORT || 3000;

app.use(express.json());
app.use("/api/webpay", webpayRouter);
app.use("/api/contacto", contactRouter);
app.use("/api/rrhh", hrRouter);

// Servir la carpeta dist generada por vite build
app.use(express.static(path.join(__dirname, "dist")));

// Capturar cualquier ruta y devolver index.html
app.use((req, res) => {
  res.sendFile(path.join(__dirname, "dist", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
});
