const { Pool } = require('pg');

// Create a connection pool
const pool = new Pool({
    connectionString: "postgresql://postgres:postgres@45.122.244.223:54322/postgres"
});

async function inspectAndListDepots() {
    try {
        // First, check if the table exists and get its schema
        console.log('\n=== Checking Table Structure ===');
        const tableInfo = await pool.query(`
            SELECT 
                table_schema,
                table_name,
                column_name,
                data_type,
                is_nullable
            FROM information_schema.columns
            WHERE table_name LIKE '%depot%'
            ORDER BY table_schema, table_name, ordinal_position;
        `);

        if (tableInfo.rows.length === 0) {
            console.log('No table found with name containing "depot"');
            return;
        }

        console.log('Table structure:');
        console.table(tableInfo.rows);

        // Get the actual table name and schema from the results
        const tableName = tableInfo.rows[0].table_name;
        const schemaName = tableInfo.rows[0].table_schema;

        console.log(`\n=== Listing Records from ${schemaName}.${tableName} ===`);
        
        // Query all records
        const result = await pool.query(`
            SELECT *
            FROM ${schemaName}.${tableName}
            LIMIT 50;  -- Limiting to 50 records for safety
        `);

        // Display results
        console.table(result.rows);
        
        // Display total count
        console.log(`\nShowing ${result.rows.length} records`);
        
        // Get total count
        const countResult = await pool.query(`
            SELECT COUNT(*) as total
            FROM ${schemaName}.${tableName};
        `);
        console.log(`Total records in table: ${countResult.rows[0].total}`);

    } catch (error) {
        console.error('Error:', error);
    } finally {
        await pool.end();
    }
}

// Run the query
console.log('Inspecting and fetching depots data...');
inspectAndListDepots();
