import { createMcpServer } from '@henkey/postgres-mcp-server';

// Cấu hình kết nối database
const config = {
  host: 'localhost',
  port: 5432,
  database: 'your_database_name',
  user: 'your_username',
  password: 'your_password'
};

// Khởi tạo MCP server
const server = createMcpServer(config);

// Hàm đọc dữ liệu từ bảng tài khoản
async function readAccounts() {
  try {
    // Thực hiện truy vấn SQL
    const result = await server.query(`
      SELECT * FROM accounts
      LIMIT 10
    `);
    
    // In kết quả
    console.log('Danh sách tài khoản:');
    console.table(result.rows);
  } catch (error) {
    console.error('Lỗi khi đọc dữ liệu:', error);
  } finally {
    // Đóng kết nối
    await server.close();
  }
}

// Chạy function
readAccounts();
