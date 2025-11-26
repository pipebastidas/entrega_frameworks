import { ElysiaApiAdapter } from "./adapter/api/elysia";
import { BunDevicePhotoRepository } from "./adapter/photo/fileSystem/BunDeviceRepository";
import { SQLiteDeviceRepository } from "./adapter/repository/Sqlite/SQLiteDeviceRepository";
import { ComputerService, DeviceService, MedicalDeviceService } from "./core/service";

const deviceRepository = new SQLiteDeviceRepository();
const photoRepository = new BunDevicePhotoRepository();

const computerService = new ComputerService(deviceRepository, photoRepository, new URL("http://localhost:3000/api"))

const deviceService = new DeviceService (deviceRepository)

const medicalDevicesService = new MedicalDeviceService(
  deviceRepository,
  photoRepository
)

const app = new ElysiaApiAdapter(
  computerService,
  deviceService,
  medicalDevicesService
)

app.run()