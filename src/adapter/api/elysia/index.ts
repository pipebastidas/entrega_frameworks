import { ComputerService, DeviceService, MedicalDeviceService } from "@/core/service";
import { Controller } from "./controller";
import Elysia from "elysia";
import openapi from "@elysiajs/openapi";
import { cors } from "@elysiajs/cors";
import { BETTER_AUTH_OPEN_API_SCHEMA } from "./auth";

export class ElysiaApiAdapter {
    private controller: Controller;
    public app: Elysia;
    
    constructor(
        computerService: ComputerService,
        deviceService: DeviceService,
        medicalDeviceService: MedicalDeviceService
    ) {
        this.controller = new Controller(
            computerService,
            deviceService,
            medicalDeviceService
        );
        
        // IMPORTANTE: Configurar CORS antes de las rutas
        this.app = new Elysia()
            .use(cors({
                origin: 'http://localhost:5173', // Ajusta al puerto de tu frontend (Vite usa 5173)
                credentials: true, // Importante para cookies de sesión
            }))
            .use(this.controller.routes());
    }
    
    async run() {
        this.app
            .use(openapi({
                documentation: {
                    components: await BETTER_AUTH_OPEN_API_SCHEMA.components, 
                    paths: await BETTER_AUTH_OPEN_API_SCHEMA.getPaths()
                }
            }))
            .listen(3000);
      
        console.log("🚀 El servidor está corriendo en http://localhost:3000");
        console.log("📚 Documentación OpenAPI en http://localhost:3000/swagger");
        console.log("🔐 Auth endpoints en http://localhost:3000/api/auth/*");
        
        // DEBUG: Listar todas las rutas registradas
        console.log("\n📋 Rutas registradas:");
        console.log(this.app.routes);
    }
}