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

async function performanceAnalysis() {
    try {
        // Get depots table statistics
        console.log('\n=== Depots Table Statistics ===');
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

        // Get index statistics
        console.log('\n=== Collecting Index Statistics ===');
        const indexStats = await pool.query(`
            SELECT
                schemaname,
                tablename,
                indexname,
                idx_scan as number_of_scans,
                idx_tup_read as tuples_read,
                idx_tup_fetch as tuples_fetched
            FROM pg_stat_user_indexes
            ORDER BY idx_scan DESC;
        `);

        // Get table and index sizes
        console.log('\n=== Analyzing Table and Index Sizes ===');
        const tableSizes = await pool.query(`
            SELECT
                schemaname,
                tablename,
                ROUND(CAST(table_size AS NUMERIC)/1024/1024,2) as table_size_mb,
                ROUND(CAST(indexes_size AS NUMERIC)/1024/1024,2) as indexes_size_mb
            FROM (
                SELECT
                    schemaname,
                    tablename,
                    pg_total_relation_size(schemaname||'.'||tablename) as table_size,
                    pg_indexes_size(schemaname||'.'||tablename) as indexes_size
                FROM pg_tables
                WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
            ) t
            ORDER BY table_size DESC;
        `);

        // Output results
        console.log('\n=== Table Statistics ===');
        console.table(tableStats.rows);

        console.log('\n=== Index Usage Statistics ===');
        console.table(indexStats.rows);

        console.log('\n=== Table and Index Sizes (MB) ===');
        console.table(tableSizes.rows);

        // Additional performance metrics
        console.log('\n=== Database Size ===');
        const dbSize = await pool.query(`
            SELECT pg_size_pretty(pg_database_size(current_database())) as db_size;
        `);
        console.log('Total Database Size:', dbSize.rows[0].db_size);

        // Check for unused indexes
        console.log('\n=== Unused Indexes ===');
        const unusedIndexes = await pool.query(`
            SELECT
                schemaname || '.' || tablename as table,
                indexname as unused_index,
                pg_size_pretty(pg_relation_size(indexrelid)) as index_size
            FROM pg_stat_user_indexes
            WHERE idx_scan = 0
            ORDER BY pg_relation_size(indexrelid) DESC;
        `);
        console.table(unusedIndexes.rows);

    } catch (error) {
        console.error('Error during performance analysis:', error);
    } finally {
        await pool.end();
    }
}

// Run the analysis
performanceAnalysis();
