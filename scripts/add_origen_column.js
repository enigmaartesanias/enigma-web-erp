import { neon } from '@neondatabase/serverless';

// La cadena se toma del entorno; nunca se hardcodea una credencial.
const url = process.env.NEON_DATABASE_URL;
if (!url) throw new Error("Falta NEON_DATABASE_URL en el entorno");
const sql = neon(url);

async function addOrigenColumn() {
    try {
        console.log('Adding origen column to productos_externos table...');

        // Add column if it doesn't exist
        await sql`
      ALTER TABLE productos_externos 
      ADD COLUMN IF NOT EXISTS origen TEXT DEFAULT 'COMPRA'
    `;

        console.log('✅ Column origen added successfully.');
    } catch (error) {
        console.error('❌ Error adding column:', error);
    }
}

addOrigenColumn();
