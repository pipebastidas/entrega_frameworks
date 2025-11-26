import { mkdir } from "fs/promises";

/* ---------- Dominio ---------- */
export type DeviceId = string;

export interface DevicePhotoRepository {
  savePhoto(file: File, id: DeviceId): Promise<URL>;
}

/* ---------- Implementación con Bun ---------- */
class BunDevicePhotoRepository implements DevicePhotoRepository {
  private readonly basePath = "./public/photos";

  async savePhoto(file: File, id: DeviceId): Promise<URL> {
    // Crear carpeta si no existe
    await mkdir(this.basePath, { recursive: true });

    // Obtener extensión del archivo
    const extension = file.name.split(".").pop() || "jpg";

    // Ruta física de guardado
    const filePath = `${this.basePath}/${id}.${extension}`;

    // Guardar el archivo
    await Bun.write(filePath, file);

    // Devolver URL pública
    return new URL(`/photos/${id}.${extension}`, "http://localhost:3000");
  }
}

/* ---------- Servidor ---------- */
const BASE_PATH = "./public";
await mkdir(`${BASE_PATH}/photos`, { recursive: true });

const photoRepo = new BunDevicePhotoRepository();

Bun.serve({
  port: 3001,

  async fetch(req) {
    const url = new URL(req.url);

    // Endpoint para subir foto
    if (url.pathname === "/upload" && req.method === "POST") {
      try {
        const formData = await req.formData();
        const file = formData.get("file");
        const id = formData.get("id");

        if (!(file instanceof File) || !id) {
          return new Response(
            JSON.stringify({ error: "Debe enviar 'id' y 'file' válidos" }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          );
        }

        const photoUrl = await photoRepo.savePhoto(file, id.toString());
        return new Response(JSON.stringify({ url: photoUrl.href }), {
          headers: { "Content-Type": "application/json" },
        });
      } catch (err) {
        console.error("Error subiendo archivo:", err);
        return new Response(
          JSON.stringify({ error: "Error al subir la foto" }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        );
      }
    }

    // Servir archivos estáticos (fotos)
    const filePath = BASE_PATH + url.pathname;
    const file = Bun.file(filePath);
    if (await file.exists()) return new Response(file);

    return new Response("Archivo no encontrado", { status: 404 });
  },
});

console.log("Servidor corriendo en http://localhost:3000");
