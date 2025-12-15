// ============================================
// BACKEND API - CREPE & CO.
// ============================================
// Instalar: npm install express mysql2 cors body-parser dotenv

const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public')); // Servir archivos estáticos

// Configuración de la base de datos
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'crepe_co',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
};

let pool;

// Inicializar conexión
async function initDB() {
  try {
    pool = mysql.createPool(dbConfig);
    // Probar la conexión
    const connection = await pool.getConnection();
    console.log('✅ Conexión a MySQL exitosa');
    connection.release();
  } catch (error) {
    console.error('❌ Error al conectar con MySQL:', error.message);
    process.exit(1);
  }
}

// ============================================
// RUTAS - PRODUCTOS
// ============================================

// Obtener todos los productos
app.get('/api/productos', async (req, res) => {
  try {
    const [productos] = await pool.query(`
      SELECT p.*, c.nombre as categoria 
      FROM productos p 
      JOIN categorias c ON p.id_categoria = c.id_categoria 
      WHERE p.activo = TRUE
      ORDER BY c.id_categoria, p.nombre
    `);
    res.json(productos);
  } catch (error) {
    console.error('Error al obtener productos:', error);
    res.status(500).json({ error: 'Error al obtener productos', details: error.message });
  }
});

// Obtener productos por categoría
app.get('/api/productos/categoria/:id', async (req, res) => {
  try {
    const [productos] = await pool.query(
      'SELECT * FROM productos WHERE id_categoria = ? AND activo = TRUE',
      [req.params.id]
    );
    res.json(productos);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener productos', details: error.message });
  }
});

// Obtener producto por ID
app.get('/api/productos/:id', async (req, res) => {
  try {
    const [productos] = await pool.query(
      'SELECT * FROM productos WHERE id_producto = ?',
      [req.params.id]
    );
    
    if (productos.length === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }
    
    res.json(productos[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Actualizar stock de producto
app.put('/api/productos/:id/stock', async (req, res) => {
  const { cantidad, motivo } = req.body;
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    // Obtener stock actual
    const [producto] = await connection.query(
      'SELECT stock, nombre FROM productos WHERE id_producto = ?',
      [req.params.id]
    );
    
    if (producto.length === 0) {
      throw new Error('Producto no encontrado');
    }
    
    const stockAnterior = producto[0].stock;
    const nuevoStock = stockAnterior + cantidad;
    
    if (nuevoStock < 0) {
      throw new Error('Stock insuficiente');
    }
    
    // Actualizar stock
    await connection.query(
      'UPDATE productos SET stock = ? WHERE id_producto = ?',
      [nuevoStock, req.params.id]
    );
    
    // Registrar en log
    const tipoMovimiento = cantidad > 0 ? 'Entrada' : 'Salida';
    await connection.query(
      'INSERT INTO inventario_log (id_producto, cantidad_anterior, cantidad_nueva, tipo_movimiento, motivo) VALUES (?, ?, ?, ?, ?)',
      [req.params.id, stockAnterior, nuevoStock, tipoMovimiento, motivo || 'Ajuste manual']
    );
    
    await connection.commit();
    
    res.json({ 
      message: 'Stock actualizado correctamente',
      producto: producto[0].nombre,
      stockAnterior,
      nuevoStock,
      cambio: cantidad
    });
  } catch (error) {
    await connection.rollback();
    res.status(500).json({ error: error.message });
  } finally {
    connection.release();
  }
});

// ============================================
// RUTAS - PEDIDOS
// ============================================

// Crear nuevo pedido
app.post('/api/pedidos', async (req, res) => {
  const { cliente, productos, total, metodoPago } = req.body;
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    // Validar datos
    if (!cliente || !productos || productos.length === 0 || !total || !metodoPago) {
      throw new Error('Datos incompletos del pedido');
    }
    
    // 1. Insertar o buscar cliente
    let idCliente;
    const [clienteExistente] = await connection.query(
      'SELECT id_cliente FROM clientes WHERE telefono = ?',
      [cliente.telefono]
    );
    
    if (clienteExistente.length > 0) {
      idCliente = clienteExistente[0].id_cliente;
      // Actualizar datos del cliente
      await connection.query(
        'UPDATE clientes SET nombre_completo = ?, email = ?, direccion = ? WHERE id_cliente = ?',
        [cliente.nombre, cliente.email || null, cliente.direccion, idCliente]
      );
    } else {
      const [result] = await connection.query(
        'INSERT INTO clientes (nombre_completo, telefono, email, direccion) VALUES (?, ?, ?, ?)',
        [cliente.nombre, cliente.telefono, cliente.email || null, cliente.direccion]
      );
      idCliente = result.insertId;
    }
    
    // 2. Crear pedido
    const [pedidoResult] = await connection.query(
      'INSERT INTO pedidos (id_cliente, total, metodo_pago, estado) VALUES (?, ?, ?, ?)',
      [idCliente, total, metodoPago, 'Pendiente']
    );
    const idPedido = pedidoResult.insertId;
    
    // 3. Insertar detalles y actualizar stock
    for (const item of productos) {
      // Verificar stock disponible
      const [productoData] = await connection.query(
        'SELECT stock, nombre FROM productos WHERE id_producto = ?',
        [item.id_producto]
      );
      
      if (productoData.length === 0) {
        throw new Error(`Producto con ID ${item.id_producto} no encontrado`);
      }
      
      const stockActual = productoData[0].stock;
      const nombreProducto = productoData[0].nombre;
      
      if (stockActual < item.cantidad) {
        throw new Error(`Stock insuficiente para ${nombreProducto}. Disponible: ${stockActual}, Solicitado: ${item.cantidad}`);
      }
      
      // Insertar detalle del pedido
      await connection.query(
        'INSERT INTO detalle_pedido (id_pedido, id_producto, cantidad, precio_unitario, subtotal) VALUES (?, ?, ?, ?, ?)',
        [idPedido, item.id_producto, item.cantidad, item.precio, item.precio * item.cantidad]
      );
      
      // Actualizar stock
      const nuevoStock = stockActual - item.cantidad;
      await connection.query(
        'UPDATE productos SET stock = ? WHERE id_producto = ?',
        [nuevoStock, item.id_producto]
      );
      
      // Registrar movimiento de inventario
      await connection.query(
        'INSERT INTO inventario_log (id_producto, cantidad_anterior, cantidad_nueva, tipo_movimiento, motivo) VALUES (?, ?, ?, ?, ?)',
        [item.id_producto, stockActual, nuevoStock, 'Salida', `Venta - Pedido #${idPedido}`]
      );
    }
    
    await connection.commit();
    
    res.json({ 
      success: true,
      message: 'Pedido creado exitosamente', 
      idPedido,
      numeroTicket: `TICKET-${String(idPedido).padStart(6, '0')}`,
      total,
      cliente: cliente.nombre
    });
    
  } catch (error) {
    await connection.rollback();
    console.error('Error al crear pedido:', error);
    res.status(500).json({ error: error.message });
  } finally {
    connection.release();
  }
});

// Obtener pedido por ID
app.get('/api/pedidos/:id', async (req, res) => {
  try {
    const [pedido] = await pool.query(`
      SELECT p.*, c.nombre_completo, c.telefono, c.direccion, c.email 
      FROM pedidos p 
      JOIN clientes c ON p.id_cliente = c.id_cliente 
      WHERE p.id_pedido = ?
    `, [req.params.id]);
    
    if (pedido.length === 0) {
      return res.status(404).json({ error: 'Pedido no encontrado' });
    }
    
    const [detalles] = await pool.query(`
      SELECT dp.*, pr.nombre as producto_nombre 
      FROM detalle_pedido dp 
      JOIN productos pr ON dp.id_producto = pr.id_producto 
      WHERE dp.id_pedido = ?
    `, [req.params.id]);
    
    res.json({ ...pedido[0], detalles });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Obtener historial de pedidos de un cliente
app.get('/api/clientes/:telefono/pedidos', async (req, res) => {
  try {
    const [pedidos] = await pool.query(`
      SELECT p.* FROM pedidos p 
      JOIN clientes c ON p.id_cliente = c.id_cliente 
      WHERE c.telefono = ? 
      ORDER BY p.fecha_pedido DESC
      LIMIT 50
    `, [req.params.telefono]);
    
    res.json(pedidos);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// RUTAS - INVENTARIO
// ============================================

// Obtener inventario completo
app.get('/api/inventario', async (req, res) => {
  try {
    const [inventario] = await pool.query(`
      SELECT p.id_producto, p.nombre, p.stock, c.nombre as categoria, p.precio 
      FROM productos p 
      JOIN categorias c ON p.id_categoria = c.id_categoria 
      WHERE p.activo = TRUE 
      ORDER BY c.nombre, p.nombre
    `);
    res.json(inventario);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Obtener historial de movimientos
app.get('/api/inventario/log/:id', async (req, res) => {
  try {
    const [logs] = await pool.query(`
      SELECT il.*, p.nombre as producto_nombre 
      FROM inventario_log il 
      JOIN productos p ON il.id_producto = p.id_producto 
      WHERE il.id_producto = ? 
      ORDER BY il.fecha_movimiento DESC 
      LIMIT 100
    `, [req.params.id]);
    
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// RUTAS - ESTADÍSTICAS
// ============================================

// Productos más vendidos
app.get('/api/estadisticas/productos-mas-vendidos', async (req, res) => {
  try {
    const [productos] = await pool.query(`
      SELECT p.nombre, SUM(dp.cantidad) as total_vendido, SUM(dp.subtotal) as ingresos 
      FROM detalle_pedido dp 
      JOIN productos p ON dp.id_producto = p.id_producto 
      GROUP BY p.id_producto, p.nombre 
      ORDER BY total_vendido DESC 
      LIMIT 10
    `);
    res.json(productos);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Ventas del día
app.get('/api/estadisticas/ventas-dia', async (req, res) => {
  try {
    const [ventas] = await pool.query(`
      SELECT 
        COUNT(*) as total_pedidos, 
        COALESCE(SUM(total), 0) as total_ventas 
      FROM pedidos 
      WHERE DATE(fecha_pedido) = CURDATE()
    `);
    res.json(ventas[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// RUTA PRINCIPAL
// ============================================
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'delivery.html'));
});

// ============================================
// MANEJO DE ERRORES
// ============================================
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Algo salió mal!', details: err.message });
});

// ============================================
// INICIAR SERVIDOR
// ============================================
initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`);
    console.log(`📊 Panel admin: http://localhost:${PORT}/admin.html`);
    console.log(`🛒 Tienda: http://localhost:${PORT}/delivery.html`);
  });
}).catch(error => {
  console.error('Error al iniciar servidor:', error);
  process.exit(1);
});