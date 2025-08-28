const { Pool } = require('pg');
const monitor = require('pg-monitor');

// Configure and enable query monitoring
monitor.attach({
    query: true,
    error: true
});

// Create a connection pool
const pool = new Pool({
    connectionString: "postgresql://postgres:postgres@45.122.244.223:54322/postgres"
});

async function analyzeDepotsTable() {
    try {
        // 1. Basic table statistics
        console.log('\n=== Depots Table Basic Statistics ===');
        const tableStats = await pool.query(`
            SELECT 
                schemaname,
                relname as table_name,
                n_live_tup as row_count,
                n_dead_tup as dead_tuples,
                last_vacuum,
                last_autovacuum,
                last_analyze,
                last_autoanalyze
            FROM pg_stat_user_tables
            WHERE relname = 'depots';
        `);
        console.table(tableStats.rows);

        // 2. Index information
        console.log('\n=== Depots Table Indexes ===');
        const indexStats = await pool.query(`
            SELECT
                i.relname as index_name,
                a.attname as column_name,
                idx_scan as times_used,
                idx_tup_read as tuples_read,
                idx_tup_fetch as tuples_fetched,
                pg_size_pretty(pg_relation_size(i.oid)) as index_size
            FROM pg_stat_user_indexes ui
            JOIN pg_index ix ON ui.indexrelid = ix.indexrelid
            JOIN pg_class i ON i.oid = ix.indexrelid
            JOIN pg_attribute a ON a.attrelid = ix.indrelid AND a.attnum = ANY(ix.indkey)
            WHERE ui.relname = 'depots'
            ORDER BY idx_scan DESC;
        `);
        console.table(indexStats.rows);

        // 3. Table size information
        console.log('\n=== Depots Table Size ===');
        const tableSize = await pool.query(`
            SELECT
                pg_size_pretty(pg_total_relation_size('depots')) as total_size,
                pg_size_pretty(pg_table_size('depots')) as table_size,
                pg_size_pretty(pg_indexes_size('depots')) as index_size,
                pg_size_pretty(pg_total_relation_size('depots') - pg_table_size('depots')) as external_size
            FROM pg_class
            WHERE relname = 'depots';
        `);
        console.table(tableSize.rows);

        // 4. Column statistics
        console.log('\n=== Depots Table Column Statistics ===');
        const columnStats = await pool.query(`
            SELECT
                a.attname as column,
                pg_stats.n_distinct as unique_values,
                pg_stats.null_frac * 100 as null_percent,
                pg_stats.avg_width as avg_size_bytes
            FROM pg_stats
            JOIN pg_attribute a ON a.attname = pg_stats.attname
            WHERE pg_stats.schemaname = 'public'
            AND tablename = 'depots'
            AND a.attrelid = 'depots'::regclass;
        `);
        console.table(columnStats.rows);

        // 5. Recent operations
        console.log('\n=== Recent Operations on Depots Table ===');
        const recentOps = await pool.query(`
            SELECT 
                schemaname,
                seq_scan,
                seq_tup_read,
                idx_scan,
                idx_tup_fetch,
                n_tup_ins as rows_inserted,
                n_tup_upd as rows_updated,
                n_tup_del as rows_deleted,
                n_live_tup as live_rows,
                n_dead_tup as dead_rows
            FROM pg_stat_user_tables
            WHERE relname = 'depots';
        `);
        console.table(recentOps.rows);

    } catch (error) {
        console.error('Error during depots table analysis:', error);
    } finally {
        await pool.end();
    }
}

// Run the analysis
console.log('Starting depots table analysis...');
analyzeDepotsTable();
