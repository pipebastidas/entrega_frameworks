import {
  ComputerService,
  DeviceService,
  MedicalDeviceService,
} from "@/core/service";
import Elysia from "elysia";
import {
  CRITERIA_QUERY_PARAMS_SCHEMA,
  CriteriaHelper,
  CriteriaQueryParams,
} from "./criteria.helper";
import {
  COMPUTER_REQUEST_SCHEMA,
  ComputerRequest,
  MED_DEVICE_REQUEST_SCHEMA,
  MedDeviceRequest,
} from "@/core/dto";
import {
  Computer,
  EnteredDevice,
  FrequentComputer,
  MedicalDevice,
} from "@/core/domain";
import z from "zod";
import { auth } from "./auth";

export class Controller {
  constructor(
    private computerService: ComputerService,
    private deviceService: DeviceService,
    private medicalDeviceService: MedicalDeviceService
  ) {}

  public routes() {
    const app = new Elysia();

    // DEBUG: Log todas las peticiones
    app.onRequest(({ request }) => {
      const url = new URL(request.url);
      console.log(`📍 [${request.method}] ${url.pathname}`);
    });

    // SOLUCIÓN SIMPLE: Usar .all() con el handler directamente como en tu ejemplo
    const betterAuthView = ({ request }: { request: Request }) => {
      const BETTER_AUTH_ACCEPT_METHODS = ["POST", "GET"];
      if (BETTER_AUTH_ACCEPT_METHODS.includes(request.method)) {
        console.log('🔐 Delegando a better-auth:', request.method, new URL(request.url).pathname);
        return auth.handler(request);
      } else {
        return new Response(JSON.stringify({ error: "Method not allowed" }), {
          status: 405,
          headers: { "Content-Type": "application/json" }
        });
      }
    };

    app.all("/api/auth/*", betterAuthView);    
    // Middleware de autenticación para rutas protegidas
    const protectedRoutes = new Elysia({ prefix: "/api" })
      .derive(async ({ request, set }) => {
        const session = await auth.api.getSession({
          headers: request.headers
        });
        
        if (!session) {
          set.status = 401;
          return { error: "No autenticado" };
        }
        
        return {
          user: session.user,
          session: session.session
        };
      })
      .post("/computers/checkin", async ({ body }) => {
        return await this.checkinComputerI(body);
      }, {
        type: "multipart/form-data",
        body: COMPUTER_REQUEST_SCHEMA,
      })
      .post("/medicaldevices/checkin", async ({ body }) => {
        return await this.checkinMedicalDevice(body);
      }, {
        body: MED_DEVICE_REQUEST_SCHEMA,
      })
      .post("/computers/frequent", async ({ body }) => {
        return await this.registerFrequentComputer(body);
      }, {
        type: "multipart/form-data",
        body: COMPUTER_REQUEST_SCHEMA,
      })
      .get("/computers", async ({ query }) => {
        return await this.getComputers(query);
      }, {
        query: CRITERIA_QUERY_PARAMS_SCHEMA,
      })
      .get("/medicaldevices", async ({ query }) => {
        return await this.getMedicalDevices(query);
      }, {
        query: CRITERIA_QUERY_PARAMS_SCHEMA,
      })
      .get("/computers/frequent", async ({ query }) => {
        return await this.getFrequentComputers(query);
      }, {
        query: CRITERIA_QUERY_PARAMS_SCHEMA,
      })
      .get("/devices/entered", async ({ query }) => {
        return await this.getEnteredDevices(query);
      }, {
        query: CRITERIA_QUERY_PARAMS_SCHEMA,
      })
      .patch("/computers/frequent/checkin/:id", async ({ params: { id } }) => {
        return await this.checkinFrequentComputer(id);
      }, {
        params: z.object({
          id: z.uuid(),
        }),
      })
      .patch("/devices/checkout/:id", async ({ params: { id } }) => {
        return await this.checkoutDevice(id);
      }, {
        params: z.object({
          id: z.uuid(),
        }),
      });
    
    app.use(protectedRoutes);

    return app;
  }

  async checkinComputerI(request: ComputerRequest): Promise<Computer> {
    return this.computerService.checkinComputer(request);
  }

  async checkinFrequentComputer(id: string): Promise<FrequentComputer> {
    return this.computerService.checkinFrequentComputer(id);
  }

  async checkinMedicalDevice(
    request: MedDeviceRequest
  ): Promise<MedicalDevice> {
    return this.medicalDeviceService.checkinMedicalDevice(request);
  }

  async registerFrequentComputer(
    request: ComputerRequest
  ): Promise<FrequentComputer> {
    return this.computerService.registerFrequentComputer(request);
  }

  async getComputers(queryParams: CriteriaQueryParams): Promise<Computer[]> {
    const criteria = CriteriaHelper.parseFromQuery(queryParams);
    return this.computerService.getComputers(criteria);
  }

  async getFrequentComputers(
    queryParams: CriteriaQueryParams
  ): Promise<FrequentComputer[]> {
    const criteria = CriteriaHelper.parseFromQuery(queryParams);
    return this.computerService.getFrequentComputers(criteria);
  }

  async getEnteredDevices(
    queryParams: CriteriaQueryParams
  ): Promise<EnteredDevice[]> {
    const criteria = CriteriaHelper.parseFromQuery(queryParams);
    return this.deviceService.getEnteredDevices(criteria);
  }

  async checkoutDevice(id: string) {
    return this.deviceService.checkoutDevice(id);
  }

  async getMedicalDevices(
    queryParams: CriteriaQueryParams
  ): Promise<MedicalDevice[]> {
    const criteria = CriteriaHelper.parseFromQuery(queryParams);
    return this.medicalDeviceService.getMedicalDevice(criteria);
  }
}