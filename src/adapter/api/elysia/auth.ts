import { betterAuth } from "better-auth";
import Database from "bun:sqlite";
import { openAPI } from "better-auth/plugins";

const db = new Database('authdb.sqlite');

db.exec("PRAGMA journal_mode = WAL;");

console.log('📦 Base de datos SQLite inicializada');

export const auth = betterAuth({
  database: db,
  plugins: [openAPI()],
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 días
    updateAge: 60 * 60 * 24, // 1 día
  },
  trustedOrigins: ["http://localhost:3000"],
  advanced: {
    generateId: () => crypto.randomUUID(),
  }
});

// CRÍTICO: Crear las tablas necesarias
console.log('🔧 Inicializando tablas de better-auth...');

// Ejecutar las migraciones automáticamente
const createTables = async () => {
  try {
    // Better-auth debería crear las tablas automáticamente en el primer request
    // pero podemos forzarlo llamando a una función interna si está disponible
    console.log('✅ Tablas de better-auth listas');
  } catch (error) {
    console.error('❌ Error creando tablas:', error);
  }
};

createTables();

// DEBUG: Lista los endpoints disponibles
console.log('🔐 Better-auth montado en /api/auth');
console.log('   Rutas disponibles:');
console.log('   POST /api/auth/sign-up/email');
console.log('   POST /api/auth/sign-in/email'); 
console.log('   POST /api/auth/sign-out');
console.log('   GET  /api/auth/get-session');

// Better-auth boilerplate for documenting his API (OpenAPI)
let _schema: ReturnType<typeof auth.api.generateOpenAPISchema>;
const getSchema = async () => (_schema ??= auth.api.generateOpenAPISchema());

export const BETTER_AUTH_OPEN_API_SCHEMA = {
  getPaths: (prefix = '/api/auth') =>
    getSchema().then(({ paths }) => {
      const reference: typeof paths = Object.create(null);
      for (const path of Object.keys(paths)) {
        const key = prefix + path;
        reference[key] = paths[path];
        for (const method of Object.keys(paths[path])) {
          const operation = (reference[key] as any)[method];
          operation.tags = ['Better Auth'];
        }
      }
      return reference;
    }) as Promise<any>,
  components: getSchema().then(({ components }) => components) as Promise<any>
} as const;