import sqlite3 from "sqlite3";
import { open, Database } from "sqlite";
import { 
  Computer, DeviceCriteria, DeviceId, EnteredDevice, 
  FrequentComputer, MedicalDevice 
} from "@/core/domain";
import { DeviceRepository } from "@/core/repository";
import { SERVICE_ERRORS } from "@/core/service/error";

/**
 * Implementación de DeviceRepository que utiliza SQLite como almacenamiento.
 * Esta clase proporciona persistencia para dispositivos médicos, computadoras
 * y computadoras frecuentes usando una base de datos SQLite en memoria.
 * 
 * @implements {DeviceRepository}
 */
export class SQLiteDeviceRepository implements DeviceRepository {
  /**
   * Instancia de la base de datos SQLite
   * @private
   */
  private db!: Database;

  /**
   * Promesa que representa el proceso de inicialización de la base de datos
   * Garantiza que la BD esté lista antes de cualquier operación
   * @private
   */
  private initPromise: Promise<void>;

  /**
   * Crea una nueva instancia del repositorio SQLite
   * Inicializa inmediatamente la base de datos en memoria
   */
  constructor() {
    this.initPromise = this.init();
  }

  /**
   * Inicializa la base de datos SQLite en memoria y crea las tablas necesarias
   * @private
   * @returns {Promise<void>}
   */
  private async init(): Promise<void> {
    // Abre conexión con base de datos en memoria
    this.db = await open({
      filename: ":memory:", // Base de datos temporal en RAM
      driver: sqlite3.Database
    });

    // Crear tabla para computadoras regulares
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS computers (
        id TEXT PRIMARY KEY,
        brand TEXT,
        model TEXT,
        color TEXT,
        ownerName TEXT,
        ownerId TEXT,
        photoURL TEXT,
        checkinAt TEXT,    -- Fecha/hora de entrada en formato ISO
        checkoutAt TEXT,   -- Fecha/hora de salida en formato ISO
        updatedAt TEXT     -- Fecha/hora de última actualización
      );
    `);

    // Crear tabla para dispositivos médicos
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS medical_devices (
        id TEXT PRIMARY KEY,
        brand TEXT,
        model TEXT,
        ownerName TEXT,
        ownerId TEXT,
        photoURL TEXT,
        serial TEXT,       -- Número de serie del dispositivo médico
        checkinAt TEXT,
        checkoutAt TEXT,
        updatedAt TEXT
      );
    `);

    // Crear tabla para computadoras frecuentes (con URLs de checkin/checkout)
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS frequent_computers (
        id TEXT PRIMARY KEY,
        brand TEXT,
        model TEXT,
        color TEXT,
        ownerName TEXT,
        ownerId TEXT,
        photoURL TEXT,
        checkinURL TEXT,   -- URL para realizar checkin automático
        checkoutURL TEXT,  -- URL para realizar checkout automático
        checkinAt TEXT,
        checkoutAt TEXT,
        updatedAt TEXT
      );
    `);

    // Crear tabla para dispositivos actualmente dentro del sistema
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS entered_devices (
        id TEXT PRIMARY KEY,
        brand TEXT,
        model TEXT,
        ownerName TEXT,
        ownerId TEXT,
        checkinAt TEXT,
        updatedAt TEXT,
        type TEXT          -- Tipo de dispositivo: "computer", "medical-device", "frequent-computer"
      );
    `);
  }

  /**
   * Garantiza que la base de datos esté inicializada antes de ejecutar operaciones
   * @private
   * @returns {Promise<void>}
   */
  private async ensureInit(): Promise<void> {
    await this.initPromise;
  }

  /**
   * Obtiene todas las computadoras del sistema según los criterios especificados
   * @param {DeviceCriteria} criteria - Criterios de filtrado y paginación
   * @returns {Promise<Computer[]>} Lista de computadoras
   */
  async getComputers(criteria: DeviceCriteria): Promise<Computer[]> {
  await this.ensureInit();

  let query = "SELECT * FROM computers";
  const params: any[] = [];

  // 1️⃣ Filtro
  if (criteria.filterBy) {
    const { field, value } = criteria.filterBy;
    switch (field) {
      case "brand":
        query += " WHERE brand = ?";
        params.push(value);
        break;
      case "owner.id":
        query += " WHERE ownerId = ?";
        params.push(value);
        break;
    }
  }

  // 2️⃣ Ordenamiento
  if (criteria.sortBy) {
    const { field, isAscending } = criteria.sortBy;
    const order = isAscending ? "ASC" : "DESC";
    if (["updatedAt", "checkinAt", "checkoutAt"].includes(field)) {
      query += ` ORDER BY ${field} ${order}`;
    }
  }

  // 3️⃣ Paginación
  if (criteria.limit !== undefined) {
    query += " LIMIT ?";
    params.push(criteria.limit);

    if (criteria.offset !== undefined) {
      query += " OFFSET ?";
      params.push(criteria.offset);
    }
  }

  // Ejecutar consulta
  const rows = await this.db.all(query, params);
  return rows.map((row) => this.rowToComputer(row));
}


  /**
   * Obtiene todos los dispositivos médicos del sistema según los criterios especificados
   * @param {DeviceCriteria} criteria - Criterios de filtrado y paginación
   * @returns {Promise<MedicalDevice[]>} Lista de dispositivos médicos
   */
  async getMedicalDevices(criteria: DeviceCriteria): Promise<MedicalDevice[]> {
    await this.ensureInit();
    const rows = await this.db.all("SELECT * FROM medical_devices");
    return rows.map(row => this.rowToMedicalDevice(row));
  }

  /**
   * Obtiene todos los dispositivos que actualmente están dentro del sistema
   * @param {DeviceCriteria} criteria - Criterios de filtrado y paginación
   * @returns {Promise<EnteredDevice[]>} Lista de dispositivos con entrada activa
   */
  async getEnteredDevices(criteria: DeviceCriteria): Promise<EnteredDevice[]> {
    await this.ensureInit();
    const rows = await this.db.all("SELECT * FROM entered_devices");
    return rows.map(row => this.rowToEnteredDevice(row));
  }

  /**
   * Registra una computadora como frecuente en el sistema
   * @param {FrequentComputer} computer - Computadora frecuente a registrar
   * @returns {Promise<FrequentComputer>} La computadora frecuente registrada
   */
  async registerFrequentComputer(computer: FrequentComputer): Promise<FrequentComputer> {
    await this.ensureInit();
    
    await this.db.run(
      `INSERT OR REPLACE INTO frequent_computers 
       (id, brand, model, color, ownerName, ownerId, photoURL, checkinURL, checkoutURL, checkinAt, checkoutAt, updatedAt) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        computer.device.id,
        computer.device.brand,
        computer.device.model,
        computer.device.color || null,
        computer.device.owner.name,
        computer.device.owner.id,
        computer.device.photoURL.toString(),
        computer.checkinURL.toString(),
        computer.checkoutURL.toString(),
        computer.device.checkinAt?.toISOString() || null,
        computer.device.checkoutAt?.toISOString() || null,
        computer.device.updatedAt.toISOString()
      ]
    );
    
    return computer;
  }

  /**
   * Obtiene todas las computadoras frecuentes registradas en el sistema
   * @param {DeviceCriteria} criteria - Criterios de filtrado y paginación
   * @returns {Promise<FrequentComputer[]>} Lista de computadoras frecuentes
   */
  async getFrequentComputers(criteria: DeviceCriteria): Promise<FrequentComputer[]> {
    await this.ensureInit();
    const rows = await this.db.all("SELECT * FROM frequent_computers");
    return rows.map(row => this.rowToFrequentComputer(row));
  }

  /**
   * Registra el check-in de una computadora en el sistema
   * @param {Computer} computer - Computadora a registrar entrada
   * @returns {Promise<Computer>} Computadora con fecha de check-in actualizada
   */
  async checkinComputer(computer: Computer): Promise<Computer> {
    await this.ensureInit();
    
    // Asegurar que tenga fecha de check-in
    const computerWithCheckin = {
      ...computer,
      checkinAt: computer.checkinAt || new Date()
    };

    // Guardar en tabla de computadoras
    await this.db.run(
      `INSERT OR REPLACE INTO computers 
       (id, brand, model, color, ownerName, ownerId, photoURL, checkinAt, checkoutAt, updatedAt) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        computerWithCheckin.id,
        computerWithCheckin.brand,
        computerWithCheckin.model,
        computerWithCheckin.color || null,
        computerWithCheckin.owner.name,
        computerWithCheckin.owner.id,
        computerWithCheckin.photoURL.toString(),
        computerWithCheckin.checkinAt.toISOString(),
        computerWithCheckin.checkoutAt?.toISOString() || null,
        computerWithCheckin.updatedAt.toISOString()
      ]
    );

    // Registrar en tabla de dispositivos dentro del sistema
    const entered = this.mapDeviceFromComputer(computerWithCheckin);
    await this.insertEnteredDevice(entered);
    
    return computerWithCheckin;
  }

  /**
   * Registra el check-out de un dispositivo del sistema
   * @param {DeviceId} id - Identificador del dispositivo
   * @param {Date} datetime - Fecha y hora del check-out
   * @returns {Promise<void>}
   * @throws {SERVICE_ERRORS.DeviceNotFound} Si el dispositivo no está registrado con entrada activa
   */
  async checkoutDevice(id: DeviceId, datetime: Date): Promise<void> {
    await this.ensureInit();
    
    // Verificar que el dispositivo tenga entrada activa
    const device = await this.db.get("SELECT * FROM entered_devices WHERE id = ?", [id]);
    if (!device) {
      throw SERVICE_ERRORS.DeviceNotFound;
    }

    // Actualizar fecha de salida según el tipo de dispositivo
    switch (device.type) {
      case "computer":
        await this.db.run(
          `UPDATE computers SET checkoutAt = ? WHERE id = ?`, 
          [datetime.toISOString(), id]
        );
        break;
      case "medical-device":
        await this.db.run(
          `UPDATE medical_devices SET checkoutAt = ? WHERE id = ?`, 
          [datetime.toISOString(), id]
        );
        break;
      case "frequent-computer":
        await this.db.run(
          `UPDATE frequent_computers SET checkoutAt = ? WHERE id = ?`, 
          [datetime.toISOString(), id]
        );
        break;
    }

    // Remover de la tabla de dispositivos con entrada activa
    await this.db.run(`DELETE FROM entered_devices WHERE id = ?`, [id]);
  }

  /**
   * Verifica si un dispositivo tiene actualmente una entrada activa en el sistema
   * @param {DeviceId} id - Identificador del dispositivo
   * @returns {Promise<boolean>} True si el dispositivo está dentro del sistema
   */
  async isDeviceEntered(id: DeviceId): Promise<boolean> {
    await this.ensureInit();
    const device = await this.db.get("SELECT id FROM entered_devices WHERE id = ?", [id]);
    return !!device;
  }

  /**
   * Verifica si una computadora está registrada como frecuente
   * @param {DeviceId} id - Identificador de la computadora
   * @returns {Promise<boolean>} True si es una computadora frecuente registrada
   */
  async isFrequentComputerRegistered(id: DeviceId): Promise<boolean> {
    await this.ensureInit();
    const device = await this.db.get("SELECT id FROM frequent_computers WHERE id = ?", [id]);
    return !!device;
  }

  /**
   * Registra el check-in de un dispositivo médico en el sistema
   * @param {MedicalDevice} device - Dispositivo médico a registrar entrada
   * @returns {Promise<MedicalDevice>} Dispositivo médico con fecha de check-in actualizada
   */
  async checkinMedicalDevice(device: MedicalDevice): Promise<MedicalDevice> {
    await this.ensureInit();
    
    // Asegurar que tenga fecha de check-in
    const deviceWithCheckin = {
      ...device,
      checkinAt: device.checkinAt || new Date()
    };

    // Guardar en tabla de dispositivos médicos
    await this.db.run(
      `INSERT OR REPLACE INTO medical_devices 
       (id, brand, model, ownerName, ownerId, photoURL, serial, checkinAt, checkoutAt, updatedAt) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        deviceWithCheckin.id,
        deviceWithCheckin.brand,
        deviceWithCheckin.model,
        deviceWithCheckin.owner.name,
        deviceWithCheckin.owner.id,
        deviceWithCheckin.photoURL.toString(),
        deviceWithCheckin.serial,
        deviceWithCheckin.checkinAt.toISOString(),
        deviceWithCheckin.checkoutAt?.toISOString() || null,
        deviceWithCheckin.updatedAt.toISOString()
      ]
    );

    // Registrar en tabla de dispositivos dentro del sistema
    const entered = this.mapDeviceFromMedicalDevice(deviceWithCheckin);
    await this.insertEnteredDevice(entered);
    
    return deviceWithCheckin;
  }

  /**
   * Registra el check-in de una computadora frecuente por su ID
   * @param {DeviceId} id - Identificador de la computadora frecuente
   * @param {Date} datetime - Fecha y hora del check-in
   * @returns {Promise<FrequentComputer>} Computadora frecuente con check-in actualizado
   * @throws {SERVICE_ERRORS.DeviceNotFound} Si la computadora frecuente no está registrada
   */
  async checkinFrequentComputer(id: DeviceId, datetime: Date): Promise<FrequentComputer> {
    await this.ensureInit();
    
    // Obtener datos de la computadora frecuente
    const row = await this.db.get("SELECT * FROM frequent_computers WHERE id = ?", [id]);
    if (!row) {
      throw SERVICE_ERRORS.DeviceNotFound;
    }

    // Actualizar fecha de entrada
    await this.db.run(
      `UPDATE frequent_computers SET checkinAt = ? WHERE id = ?`,
      [datetime.toISOString(), id]
    );

    // Reconstruir objeto FrequentComputer
    const computer = this.rowToComputer({ ...row, checkinAt: datetime.toISOString() });
    const frequent: FrequentComputer = {
      device: computer,
      checkinURL: this.safeParseURL(row.checkinURL) || new URL('http://example.com/checkin'),
      checkoutURL: this.safeParseURL(row.checkoutURL) || new URL('http://example.com/checkout')
    };

    // Registrar en tabla de dispositivos dentro del sistema
    const entered = this.mapDeviceFromFrequentComputer(frequent);
    await this.insertEnteredDevice(entered);

    return frequent;
  }

  /**
   * Inserta o actualiza un dispositivo en la tabla de dispositivos con entrada activa
   * @private
   * @param {EnteredDevice} entered - Dispositivo a registrar como activo
   * @returns {Promise<void>}
   */
  private async insertEnteredDevice(entered: EnteredDevice): Promise<void> {
    await this.db.run(
      `INSERT OR REPLACE INTO entered_devices 
       (id, brand, model, ownerName, ownerId, checkinAt, updatedAt, type) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entered.id,
        entered.brand,
        entered.model,
        entered.owner.name,
        entered.owner.id,
        entered.checkinAt?.toISOString() || null,
        entered.updatedAt.toISOString(),
        entered.type
      ]
    );
  }

  /**
   * Parsea de forma segura una cadena a objeto URL
   * @private
   * @param {string | null | undefined} urlString - Cadena a parsear como URL
   * @returns {URL | undefined} Objeto URL o undefined si no es válido
   */
  private safeParseURL(urlString: string | null | undefined): URL | undefined {
    if (!urlString || typeof urlString !== 'string') return undefined;
    try {
      return new URL(urlString);
    } catch {
      return undefined;
    }
  }

  /**
   * Convierte una fila de la base de datos a objeto Computer
   * @private
   * @param {any} row - Fila de la base de datos
   * @returns {Computer} Objeto Computer
   */
  private rowToComputer(row: any): Computer {
    return {
      id: row.id,
      brand: row.brand,
      model: row.model,
      color: row.color || undefined,
      owner: { name: row.ownerName, id: row.ownerId },
      photoURL: this.safeParseURL(row.photoURL) || new URL('http://example.com/default'),
      checkinAt: row.checkinAt ? new Date(row.checkinAt) : undefined,
      checkoutAt: row.checkoutAt ? new Date(row.checkoutAt) : undefined,
      updatedAt: new Date(row.updatedAt)
    };
  }

  /**
   * Convierte una fila de la base de datos a objeto MedicalDevice
   * @private
   * @param {any} row - Fila de la base de datos
   * @returns {MedicalDevice} Objeto MedicalDevice
   */
  private rowToMedicalDevice(row: any): MedicalDevice {
    return {
      id: row.id,
      brand: row.brand,
      model: row.model,
      owner: { name: row.ownerName, id: row.ownerId },
      photoURL: this.safeParseURL(row.photoURL) || new URL('http://example.com/default'),
      serial: row.serial,
      checkinAt: row.checkinAt ? new Date(row.checkinAt) : undefined,
      checkoutAt: row.checkoutAt ? new Date(row.checkoutAt) : undefined,
      updatedAt: new Date(row.updatedAt)
    };
  }

  /**
   * Convierte una fila de la base de datos a objeto FrequentComputer
   * @private
   * @param {any} row - Fila de la base de datos
   * @returns {FrequentComputer} Objeto FrequentComputer
   */
  private rowToFrequentComputer(row: any): FrequentComputer {
    return {
      device: this.rowToComputer(row),
      checkinURL: this.safeParseURL(row.checkinURL) || new URL('http://example.com/checkin'),
      checkoutURL: this.safeParseURL(row.checkoutURL) || new URL('http://example.com/checkout')
    };
  }

  /**
   * Convierte una fila de la base de datos a objeto EnteredDevice
   * @private
   * @param {any} row - Fila de la base de datos
   * @returns {EnteredDevice} Objeto EnteredDevice
   */
  private rowToEnteredDevice(row: any): EnteredDevice {
    return {
      id: row.id,
      brand: row.brand,
      model: row.model,
      owner: { name: row.ownerName, id: row.ownerId },
      checkinAt: row.checkinAt ? new Date(row.checkinAt) : undefined,
      updatedAt: new Date(row.updatedAt),
      type: row.type as "computer" | "frequent-computer" | "medical-device"
    };
  }

  /**
   * Mapea un objeto Computer a EnteredDevice
   * @private
   * @param {Computer} computer - Computadora a mapear
   * @returns {EnteredDevice} Dispositivo con entrada activa
   */
  private mapDeviceFromComputer(computer: Computer): EnteredDevice {
    return {
      id: computer.id,
      brand: computer.brand,
      model: computer.model,
      owner: computer.owner,
      updatedAt: new Date(),
      checkinAt: computer.checkinAt || new Date(),
      type: "computer"
    };
  }

  /**
   * Mapea un objeto MedicalDevice a EnteredDevice
   * @private
   * @param {MedicalDevice} device - Dispositivo médico a mapear
   * @returns {EnteredDevice} Dispositivo con entrada activa
   */
  private mapDeviceFromMedicalDevice(device: MedicalDevice): EnteredDevice {
    return {
      id: device.id,
      brand: device.brand,
      model: device.model,
      owner: device.owner,
      updatedAt: new Date(),
      checkinAt: device.checkinAt || new Date(),
      type: "medical-device"
    };
  }

  /**
   * Mapea un objeto FrequentComputer a EnteredDevice
   * @private
   * @param {FrequentComputer} computer - Computadora frecuente a mapear
   * @returns {EnteredDevice} Dispositivo con entrada activa
   */
  private mapDeviceFromFrequentComputer(computer: FrequentComputer): EnteredDevice {
    return {
      id: computer.device.id,
      brand: computer.device.brand,
      model: computer.device.model,
      owner: computer.device.owner,
      updatedAt: new Date(),
      checkinAt: computer.device.checkinAt || new Date(),
      type: "frequent-computer"
    };
  }
}